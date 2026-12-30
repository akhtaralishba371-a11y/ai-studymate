"""Run with: python -m unittest discover -s tests -v"""

from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from datetime import date
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from urllib.error import URLError

from app import create_app
from studymate.seed import seed_workspace
from studymate.storage import JsonStore
from studymate.summary import workspace_summary
from studymate.validation import COLORS, grade


class BackendTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.config = {"TESTING": True, "DATA_DIR": self.directory.name, "SECRET_KEY": "test-only-secret-key-with-enough-characters", "DEMO_DELAY": 0, "AI_REQUESTS_PER_MINUTE": 100}
        self.app = create_app(self.config)
        self.client = self.app.test_client()

    def tearDown(self):
        self.directory.cleanup()

    def state(self):
        response = self.client.get("/api/state")
        self.assertEqual(response.status_code, 200)
        return response.get_json()

    def write(self, method, url, payload, revision=None, **kwargs):
        state = self.state()
        headers = {"X-CSRF-Token": state["csrf"], "If-Match": str(revision if revision is not None else state["revision"]), "Origin": "http://localhost"}
        headers.update(kwargs.pop("headers", {}))
        return self.client.open(url, method=method, json=payload, headers=headers, **kwargs)

    def create_course(self):
        response = self.write("POST", "/api/courses", {"title": "Astronomy", "code": "AST 101", "color": COLORS[0]})
        self.assertEqual(response.status_code, 201, response.get_data(as_text=True))
        return response.get_json()["record"]["id"]

    def test_pages_assets_seed_and_summary(self):
        for page in ("/", "/courses", "/assignments", "/planner", "/performance", "/ai-assistant"):
            with self.subTest(page=page):
                response = self.client.get(page)
                self.assertEqual(response.status_code, 200)
                self.assertIn(b'id="sm-bootstrap"', response.data)
                self.assertNotIn(b"{{", response.data)
                self.assertIn("script-src 'self'", response.headers["Content-Security-Policy"])
        for asset in ("css/style.css", "js/store.js", "assets/images/logo.svg", "assets/images/empty-ai.svg"):
            with self.client.get("/static/" + asset) as response:
                self.assertEqual(response.status_code, 200)
        state = self.state()
        self.assertEqual([len(state["data"][name]) for name in ("courses", "assignments", "sessions", "results")], [4, 8, 10, 8])
        self.assertEqual(state["summary"]["overallAverage"], 86.75)
        self.assertEqual(self.client.get("/courses.html").status_code, 302)
        self.assertEqual(self.client.get("/api/summary?week=2026-12-09").get_json()["weekStart"], "2026-12-07")

    def test_crud_persists_across_app_restart(self):
        course = self.create_course()
        response = self.write("PATCH", "/api/courses/" + course, {"title": "Stellar Astronomy"})
        self.assertEqual(response.status_code, 200)
        second = create_app(self.config).test_client()
        self.assertEqual(second.get("/api/courses/" + course).get_json()["title"], "Stellar Astronomy")
        self.assertTrue((Path(self.directory.name) / "workspace.backup.json").exists())

    def test_course_delete_cascades_all_linked_records(self):
        course = self.create_course()
        for collection, payload in (
            ("assignments", {"title": "Sky map", "due": "2026-12-01"}),
            ("sessions", {"date": "2026-12-09", "start": "09:00", "duration": 60}),
            ("results", {"assessment": "Quiz", "date": "2026-12-09", "obtained": 18, "total": 20}),
        ):
            self.assertEqual(self.write("POST", "/api/" + collection, {**payload, "courseId": course}).status_code, 201)
        self.assertEqual(self.write("DELETE", "/api/courses/" + course, {}).status_code, 200)
        data = self.state()["data"]
        self.assertFalse(any(item.get("courseId") == course for name in ("assignments", "sessions", "results") for item in data[name]))

    def test_server_validation_and_past_date_warning_not_blocking(self):
        cases = [
            ("courses", {"title": "  "}, "title"),
            ("assignments", {"title": "Task", "courseId": "missing", "due": "2026-12-09"}, "courseId"),
            ("assignments", {"title": "Task", "courseId": "c1", "due": "2026-02-30"}, "due"),
            ("sessions", {"courseId": "c1", "date": "2026-12-09", "start": "23:30", "duration": 60}, "duration"),
            ("sessions", {"courseId": "c1", "date": "2026-12-09", "start": "09:00", "duration": 14}, "duration"),
            ("results", {"courseId": "c1", "assessment": "Quiz", "date": "2026-12-09", "obtained": 101, "total": 100}, "obtained"),
            ("results", {"courseId": "c1", "assessment": "Quiz", "date": "2026-12-09", "obtained": 0, "total": 0}, "total"),
        ]
        before = self.state()["revision"]
        for collection, payload, field in cases:
            with self.subTest(collection=collection, field=field):
                response = self.write("POST", "/api/" + collection, payload)
                self.assertEqual(response.status_code, 400)
                self.assertIn(field, response.get_json()["fields"])
        self.assertEqual(self.state()["revision"], before)
        response = self.write("POST", "/api/assignments", {"title": "Past task", "courseId": "c1", "due": "2020-01-01"})
        self.assertEqual(response.status_code, 201)

    def test_grade_boundaries_and_empty_summary(self):
        for score, expected in ((0, "F"), (44.99, "F"), (45, "D"), (55, "C"), (70, "B"), (84.999, "B"), (85, "A"), (100, "A")):
            self.assertEqual(grade(score), expected)
        data = seed_workspace(date(2026, 12, 9))
        data["results"] = []
        data["assignments"] = []
        self.assertIsNone(workspace_summary(data, date(2026, 12, 9))["overallAverage"])
        self.assertEqual(workspace_summary(data, date(2026, 12, 9))["assignmentProgress"], 0)

    def test_csrf_origin_and_revision_protection(self):
        self.assertEqual(self.client.post("/api/courses", json={"title": "Bad"}).status_code, 403)
        self.assertEqual(self.write("POST", "/api/courses", {"title": "Bad"}, headers={"Origin": "https://another-site.example"}).status_code, 403)
        stale = self.state()["revision"]
        self.create_course()
        response = self.write("POST", "/api/courses", {"title": "Stale"}, revision=stale)
        self.assertEqual(response.status_code, 409)
        self.assertIn("state", response.get_json())
        self.assertFalse(any(course["title"] == "Stale" for course in self.state()["data"]["courses"]))

    def test_export_import_round_trip_and_rollback(self):
        exported = self.client.get("/api/export")
        self.assertIn("attachment", exported.headers["Content-Disposition"])
        data = exported.get_json()
        data["settings"][0]["name"] = "Imported student"
        self.assertEqual(self.write("POST", "/api/import", {"data": data, "confirm": True}).status_code, 200)
        self.assertEqual(self.state()["data"]["settings"][0]["name"], "Imported student")
        before = self.state()
        invalid = deepcopy(data)
        invalid["results"][0]["obtained"] = 1000
        self.assertEqual(self.write("POST", "/api/import", {"data": invalid, "confirm": True}).status_code, 400)
        self.assertEqual(self.state()["data"], before["data"])
        invalid = deepcopy(data)
        invalid["courses"][0]["id"] = '\" onmouseover=\"bad'
        self.assertEqual(self.write("POST", "/api/import", {"data": invalid, "confirm": True}).status_code, 400)
        self.assertEqual(self.write("POST", "/api/import", {"data": data}).status_code, 400)

    def test_settings_and_reset(self):
        self.assertEqual(self.write("PATCH", "/api/settings/preferences", {"name": "Sam", "theme": "dark"}).status_code, 200)
        self.assertEqual(self.state()["data"]["settings"][0]["theme"], "dark")
        self.assertEqual(self.write("DELETE", "/api/settings/preferences", {}).status_code, 405)
        self.assertEqual(self.write("POST", "/api/reset", {}).status_code, 400)
        self.assertEqual(self.write("POST", "/api/reset", {"confirm": True}).status_code, 200)
        self.assertEqual(self.state()["data"]["settings"][0]["name"], "Alex")

    def test_ai_modes_context_counts_and_server_history(self):
        for mode in ("explain", "summarize", "mcq"):
            response = self.write("POST", "/api/ai", {"text": "Explain binary trees", "mode": mode, "courseId": "c1", "count": 7})
            self.assertEqual(response.status_code, 200)
            answer = response.get_json()["answer"]
            self.assertEqual(answer["provider"], "demo")
            self.assertEqual(len(answer["questions"]), 7)
        for index in range(6):
            self.write("POST", "/api/ai", {"text": f"Review calculus {index}", "mode": "explain"})
        self.assertEqual(len(self.state()["data"]["settings"][0]["prompts"]), 5)
        for payload in ({"text": "", "mode": "explain"}, {"text": "x" * 4001, "mode": "explain"}, {"text": "Hi", "mode": "unknown"}, {"text": "Hi", "mode": "mcq", "count": 11}, {"text": "Hi", "mode": "explain", "courseId": "missing"}):
            self.assertEqual(self.write("POST", "/api/ai", payload).status_code, 400)

    def test_real_ollama_request_contract_and_answer_validation(self):
        app = create_app({**self.config, "AI_PROVIDER": "ollama", "OLLAMA_MODEL": "test-model"})
        service = app.extensions["studymate_ai"]
        generated = {"title": "Trees", "intro": "A hierarchy.", "analogy": "Branches.", "points": ["Root and leaves"], "practice": "Draw a tree.", "questions": [{"question": f"Question {i}", "options": ["Wrong", "Right", "Other", "Neither"], "answerIndex": 1, "explanation": "Because of the definition."} for i in range(3)]}
        with patch("studymate.ai.urlopen", return_value=io.BytesIO(json.dumps({"message": {"content": json.dumps(generated)}}).encode())) as provider:
            answer = service.ask({"text": "Trees", "mode": "mcq", "count": 3})
        request = provider.call_args.args[0]
        self.assertTrue(request.full_url.endswith("/api/chat"))
        sent = json.loads(request.data)
        self.assertFalse(sent["stream"])
        self.assertEqual(sent["model"], "test-model")
        self.assertEqual(answer["questions"][0][1], "Right")
        with patch("studymate.ai.urlopen", side_effect=URLError("offline")):
            from studymate.ai import AIError
            with self.assertRaises(AIError):
                service.ask({"text": "Trees", "mode": "explain", "count": 3})

    def test_rate_limit_and_unconfigured_provider_errors(self):
        self.app.config["AI_REQUESTS_PER_MINUTE"] = 1
        self.assertEqual(self.write("POST", "/api/ai", {"text": "Trees", "mode": "explain"}).status_code, 200)
        self.assertEqual(self.write("POST", "/api/ai", {"text": "Trees", "mode": "explain"}).status_code, 429)
        self.app.extensions["studymate_ai"].provider = "ollama"
        self.app.config["AI_REQUESTS_PER_MINUTE"] = 100
        self.assertEqual(self.write("POST", "/api/ai", {"text": "Trees", "mode": "explain"}).status_code, 503)

    def test_corrupt_data_is_not_silently_reset(self):
        path = Path(self.directory.name) / "workspace.json"
        path.write_text("not json", encoding="utf-8")
        response = self.client.get("/api/state")
        self.assertEqual(response.status_code, 503)
        self.assertEqual(path.read_text(encoding="utf-8"), "not json")

    def test_simultaneous_writes_do_not_lose_records(self):
        first = self.app.extensions["studymate_store"]
        second = JsonStore(self.directory.name, lambda: seed_workspace(date.today()))

        def add(index):
            target = first if index % 2 else second
            target.mutate(lambda data: data["courses"].append({"id": f"parallel{index}", "title": f"Parallel {index}", "color": COLORS[0]}))

        with ThreadPoolExecutor(max_workers=4) as pool:
            list(pool.map(add, range(12)))
        self.assertEqual(len(first.read()["data"]["courses"]), 16)


if __name__ == "__main__":
    unittest.main()
