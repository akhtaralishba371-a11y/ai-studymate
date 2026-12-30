"""AI StudyMate: a single-student Flask application backed by atomic JSON files."""

from collections import defaultdict, deque
from datetime import date, datetime, timedelta
import hmac
import json
import logging
import os
from pathlib import Path
import secrets
from threading import BoundedSemaphore, Lock
import time
from uuid import uuid4
from zoneinfo import ZoneInfo

from dotenv import load_dotenv
from flask import Flask, jsonify, redirect, render_template, request, session, url_for
from werkzeug.exceptions import HTTPException

from studymate.ai import AIError, AIService
from studymate.seed import seed_workspace
from studymate.storage import ConflictError, JsonStore, StorageError
from studymate.summary import workspace_summary
from studymate.validation import COLLECTIONS, COLORS, GRADES, ValidationError, calendar_date

ROOT = Path(__file__).resolve().parent


class APIError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def persistent_secret(directory):
    path = directory / ".secret"
    try:
        descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(descriptor, "w", encoding="utf-8") as handle:
            handle.write(secrets.token_hex(32))
    except FileExistsError:
        pass
    secret = path.read_text(encoding="utf-8").strip()
    if len(secret) < 32:
        raise RuntimeError("The saved session secret is invalid. Set SECRET_KEY in .env.")
    return secret


def create_app(test_config=None):
    load_dotenv(ROOT / ".env", override=False)
    app = Flask(__name__)
    app.config.from_mapping(
        DATA_DIR=os.environ.get("STUDYMATE_DATA_DIR", str(ROOT / "data")),
        TIMEZONE=os.environ.get("STUDYMATE_TIMEZONE", "Asia/Karachi"),
        SECRET_KEY=os.environ.get("SECRET_KEY"),
        AI_PROVIDER=os.environ.get("AI_PROVIDER", "demo"),
        OLLAMA_BASE_URL=os.environ.get("OLLAMA_BASE_URL", "http://127.0.0.1:11434"),
        OLLAMA_MODEL=os.environ.get("OLLAMA_MODEL", ""),
        AI_TIMEOUT=float(os.environ.get("AI_TIMEOUT", "90")),
        DEMO_DELAY=float(os.environ.get("AI_DEMO_DELAY", "1.2")),
        AI_REQUESTS_PER_MINUTE=20,
        MAX_CONTENT_LENGTH=5 * 1024 * 1024,
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Strict",
        SESSION_COOKIE_SECURE=os.environ.get("COOKIE_SECURE", "false").lower() == "true",
        PERMANENT_SESSION_LIFETIME=timedelta(days=14),
        TRUSTED_HOSTS=[value.strip() for value in os.environ.get("TRUSTED_HOSTS", "localhost,127.0.0.1,[::1]").split(",") if value.strip()],
    )
    if test_config:
        app.config.update(test_config)
    data_dir = Path(app.config["DATA_DIR"])
    data_dir.mkdir(parents=True, exist_ok=True)
    if not app.config["SECRET_KEY"]:
        app.config["SECRET_KEY"] = persistent_secret(data_dir)
    timezone = ZoneInfo(app.config["TIMEZONE"])
    today = lambda: datetime.now(timezone).date()
    store = JsonStore(data_dir, lambda: seed_workspace(today()))
    ai = AIService(app.config)
    app.extensions["studymate_store"] = store
    app.extensions["studymate_ai"] = ai
    ai_slots = BoundedSemaphore(2)
    rate_lock = Lock()
    attempts = defaultdict(deque)

    def csrf_token():
        if "csrf" not in session:
            session["csrf"] = secrets.token_urlsafe(32)
            session.permanent = True
        return session["csrf"]

    def snapshot_payload(snapshot=None):
        snapshot = snapshot or store.read()
        return {"data": snapshot["data"], "revision": snapshot["revision"], "summary": workspace_summary(snapshot["data"], today()), "csrf": csrf_token(), "colors": COLORS, "grades": GRADES, "ai": ai.status()}

    def expected_revision():
        value = request.headers.get("If-Match", "").strip('"')
        if not value.isdigit() or int(value) < 1:
            raise APIError("Reload the workspace before saving this change.", 428)
        return int(value)

    def body():
        payload = request.get_json()
        if not isinstance(payload, dict):
            raise ValidationError("Send a JSON object.")
        return payload

    @app.before_request
    def protect_mutations():
        if request.path.startswith("/api/") and request.method in ("POST", "PUT", "PATCH", "DELETE"):
            token = request.headers.get("X-CSRF-Token", "")
            if not token or not session.get("csrf") or not hmac.compare_digest(token, session["csrf"]):
                raise APIError("Your session has expired. Reload this page before saving.", 403)
            origin = request.headers.get("Origin")
            if origin and origin != request.host_url.rstrip("/"):
                raise APIError("This request came from another website.", 403)
            if not request.is_json:
                raise APIError("Send this request as application/json.", 415)

    @app.after_request
    def response_headers(response):
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "same-origin"
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
            "font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; "
            "frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
        )
        if not request.path.startswith("/static/"):
            response.headers["Cache-Control"] = "no-store"
        return response

    pages = {"dashboard": ("/", "index.html", "Home", "dashboard"), "courses": ("/courses", "courses.html", "Courses", "courses"), "assignments": ("/assignments", "assignments.html", "Assignments", "assignments"), "planner": ("/planner", "planner.html", "Study planner", "planner"), "performance": ("/performance", "performance.html", "Performance", "performance"), "ai_assistant": ("/ai-assistant", "ai-assistant.html", "AI assistant", "ai")}

    def page_view(template, label, page_id):
        return render_template(template, page_label=label, page_id=page_id, page_script="ai-assistant" if page_id == "ai" else page_id, bootstrap=snapshot_payload())

    for endpoint, (route, template, label, page_id) in pages.items():
        app.add_url_rule(route, endpoint, lambda template=template, label=label, page_id=page_id: page_view(template, label, page_id))

    @app.get("/<page>.html")
    def legacy_page(page):
        target = next((key for key, value in pages.items() if value[1] == page + ".html"), None)
        if not target:
            raise APIError("Page not found.", 404)
        return redirect(url_for(target), code=302)

    @app.get("/api/state")
    def state():
        return jsonify(snapshot_payload())

    @app.get("/api/summary")
    def summary():
        start = request.args.get("week")
        week = date.fromisoformat(calendar_date(start, "week")) if start else None
        if week:
            week -= timedelta(days=week.weekday())
        return jsonify(workspace_summary(store.read()["data"], today(), week))

    @app.get("/api/health")
    def health():
        return jsonify({"status": "ok", "storage": "json", "ai": ai.status()})

    @app.route("/api/<collection>", methods=["GET", "POST"])
    @app.route("/api/<collection>/<record_id>", methods=["GET", "PATCH", "DELETE"])
    def records(collection, record_id=None):
        if collection not in COLLECTIONS:
            raise APIError("Collection not found.", 404)
        if request.method == "GET":
            items = store.read()["data"][collection]
            if record_id:
                item = next((item for item in items if item["id"] == record_id), None)
                if not item:
                    raise APIError("Record not found.", 404)
                return jsonify(item)
            return jsonify(items)
        if collection == "settings" and request.method != "PATCH":
            raise APIError("Update the existing settings record instead.", 405)
        values = body()
        if "id" in values and values["id"] != record_id:
            raise ValidationError("Record identifiers cannot be changed.")
        created_id = uuid4().hex if request.method == "POST" else record_id

        def operation(data):
            if request.method == "POST":
                data[collection].append({**values, "id": created_id})
            else:
                index = next((i for i, item in enumerate(data[collection]) if item["id"] == record_id), None)
                if index is None:
                    raise APIError("This record no longer exists. Reload the workspace.", 404)
                if request.method == "PATCH":
                    data[collection][index].update(values)
                else:
                    data[collection].pop(index)
                    if collection == "courses":
                        for linked in ("assignments", "sessions", "results"):
                            data[linked] = [item for item in data[linked] if item["courseId"] != record_id]
                        preferences = data["settings"][0]
                        for prompt in preferences["prompts"]:
                            if prompt["courseId"] == record_id:
                                prompt["courseId"] = ""
                        if preferences.get("draftCourseId") == record_id:
                            preferences["draftCourseId"] = ""

        snapshot, _ = store.mutate(operation, expected_revision())
        response = snapshot_payload(snapshot)
        response["record"] = next((item for item in snapshot["data"][collection] if item["id"] == created_id), None)
        return jsonify(response), 201 if request.method == "POST" else 200

    @app.get("/api/export")
    def export():
        content = json.dumps(store.read()["data"], ensure_ascii=False, indent=2)
        response = app.response_class(content + "\n", mimetype="application/json")
        response.headers["Content-Disposition"] = f'attachment; filename="studymate-{today().isoformat()}.json"'
        return response

    @app.post("/api/import")
    def import_workspace():
        payload = body()
        if payload.get("confirm") is not True:
            raise ValidationError("Confirm replacing the current workspace first.")
        candidate = payload.get("data")
        from studymate.validation import normalize_workspace
        candidate = normalize_workspace(candidate)

        def operation(data):
            data.clear()
            data.update(candidate)

        snapshot, _ = store.mutate(operation, expected_revision())
        return jsonify(snapshot_payload(snapshot))

    @app.post("/api/reset")
    def reset():
        if body().get("confirm") is not True:
            raise ValidationError("Confirm resetting the workspace first.")

        def operation(data):
            data.clear()
            data.update(seed_workspace(today()))

        snapshot, _ = store.mutate(operation, expected_revision())
        return jsonify(snapshot_payload(snapshot))

    @app.post("/api/ai")
    def ask_ai():
        prompt, course, history = ai.validate_request(body(), store.read()["data"])
        key = session["csrf"]
        with rate_lock:
            now = time.monotonic()
            for expired in [item for item, queue in attempts.items() if not queue or queue[-1] < now - 60]:
                del attempts[expired]
            queue = attempts[key]
            while queue and queue[0] < now - 60:
                queue.popleft()
            if len(queue) >= app.config["AI_REQUESTS_PER_MINUTE"]:
                raise APIError("Too many study requests. Please wait a minute.", 429)
            queue.append(now)
        if not ai_slots.acquire(blocking=False):
            raise APIError("The assistant is busy. Try again in a moment.", 429)
        try:
            answer = ai.ask(prompt, course, history)
        finally:
            ai_slots.release()

        def remember(data):
            preferences = data["settings"][0]
            previous = [item for item in preferences["prompts"] if item["text"] != prompt["text"] or item["mode"] != prompt["mode"]]
            preferences["prompts"] = [prompt, *previous][:5]

        snapshot, _ = store.mutate(remember)
        return jsonify({"answer": answer, "state": snapshot_payload(snapshot)})

    @app.errorhandler(Exception)
    def handle_error(error):
        fields = getattr(error, "fields", {})
        status = 400
        if isinstance(error, ConflictError):
            return jsonify({"message": "This workspace changed in another tab. The latest data is loaded; review it and save again.", "fields": {}, "state": snapshot_payload(error.snapshot)}), 409
        if isinstance(error, (AIError, APIError)):
            status = error.status
        elif isinstance(error, StorageError):
            status = 503
        elif isinstance(error, HTTPException):
            status = error.code
        elif not isinstance(error, ValidationError):
            logging.exception("Unexpected StudyMate error")
            status = 500
        message = str(error) if status != 500 else "Something went wrong. Your saved workspace has not been reset."
        if request.path.startswith("/api/"):
            return jsonify({"message": message, "fields": fields}), status
        return render_template("error.html", message=message, status=status), status

    return app


if __name__ == "__main__":
    from waitress import serve
    application = create_app()
    port = int(os.environ.get("PORT", "5000"))
    print(f"StudyMate is running at http://127.0.0.1:{port}", flush=True)
    print("Press Ctrl+C to stop. Data is saved in the data folder.", flush=True)
    if os.environ.get("STUDYMATE_OPEN_BROWSER") == "1":
        from threading import Timer
        import webbrowser
        Timer(1.0, lambda: webbrowser.open(f"http://127.0.0.1:{port}")).start()
    serve(application, host="127.0.0.1", port=port, threads=6, max_request_body_size=5 * 1024 * 1024)
