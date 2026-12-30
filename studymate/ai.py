"""Explicit demo mode and a real, no-API-key local Ollama integration."""

from copy import deepcopy
import json
from pathlib import Path
import re
import socket
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlparse
from urllib.request import Request, urlopen

from .validation import ValidationError, normalize_prompt, text

RESPONSE_SCHEMA = {
    "type": "object",
    "properties": {
        "title": {"type": "string"}, "intro": {"type": "string"},
        "analogy": {"type": "string"}, "points": {"type": "array", "items": {"type": "string"}},
        "practice": {"type": "string"},
        "questions": {"type": "array", "items": {
            "type": "object", "properties": {
                "question": {"type": "string"},
                "options": {"type": "array", "items": {"type": "string"}, "minItems": 4, "maxItems": 4},
                "answerIndex": {"type": "integer", "minimum": 0, "maximum": 3},
                "explanation": {"type": "string"},
            }, "required": ["question", "options", "answerIndex", "explanation"],
            "additionalProperties": False,
        }},
    },
    "required": ["title", "intro", "analogy", "points", "practice", "questions"],
    "additionalProperties": False,
}


class AIError(Exception):
    def __init__(self, message, status=502):
        super().__init__(message)
        self.status = status


class AIService:
    def __init__(self, config):
        self.provider = config["AI_PROVIDER"].lower()
        if self.provider not in ("demo", "ollama"):
            raise ValueError("AI_PROVIDER must be demo or ollama.")
        self.model = config["OLLAMA_MODEL"]
        self.base_url = config["OLLAMA_BASE_URL"].rstrip("/")
        parsed = urlparse(self.base_url)
        if parsed.scheme not in ("http", "https") or not parsed.hostname or parsed.username or parsed.password or parsed.query or parsed.fragment:
            raise ValueError("OLLAMA_BASE_URL must be a plain HTTP(S) server URL without credentials.")
        self.timeout = config["AI_TIMEOUT"]
        self.delay = config["DEMO_DELAY"]
        self.packs = json.loads(Path(__file__).with_name("demo_content.json").read_text(encoding="utf-8"))

    def status(self):
        return {"provider": self.provider, "label": "Demo mode" if self.provider == "demo" else "Local AI", "configured": self.provider == "demo" or bool(self.model)}

    def validate_request(self, payload, data):
        if not isinstance(payload, dict):
            raise ValidationError("Send your question as a JSON object.")
        prompt = normalize_prompt({"text": payload.get("text"), "mode": payload.get("mode"), "count": payload.get("count", 5), "courseId": payload.get("courseId", "")})
        course = next((item for item in data["courses"] if item["id"] == prompt["courseId"]), None)
        if prompt["courseId"] and not course:
            raise ValidationError(fields={"courseId": "Choose an existing course."})
        history = payload.get("history", [])
        if not isinstance(history, list) or len(history) > 6:
            raise ValidationError("Conversation context must contain at most six messages.")
        cleaned = []
        for message in history:
            if not isinstance(message, dict) or message.get("role") not in ("user", "assistant"):
                raise ValidationError("Invalid conversation context.")
            cleaned.append({"role": message["role"], "content": text(message.get("content"), "history", 4000, True)})
        if sum(len(item["content"]) for item in cleaned) > 12_000:
            raise ValidationError("Conversation context is too long.")
        return prompt, course, cleaned

    def ask(self, prompt, course=None, history=None):
        if self.provider == "demo":
            time.sleep(self.delay)
            response = self._demo(prompt)
        else:
            response = self._ollama(prompt, course, history or [])
        response["provider"] = self.provider
        response["providerLabel"] = self.status()["label"]
        return response

    def _demo(self, prompt):
        for pack in self.packs:
            if re.search(pack["pattern"], prompt["text"], flags=re.I):
                return {**{key: deepcopy(pack[key]) for key in ("title", "intro", "analogy", "points", "practice")}, "questions": deepcopy(pack["quiz"][:prompt["count"]])}
        sentences = [item.strip() for item in re.split(r"(?<=[.!?])\s+|\n+", prompt["text"]) if item.strip()]
        candidates = [item for item in sentences if len(item.split()) >= 5] or sentences
        questions = []
        for index in range(prompt["count"]):
            sentence = candidates[index % len(candidates)]
            words = sentence.split()
            position = next((i for i, word in enumerate(words) if len(re.sub(r"[^a-z]", "", word, flags=re.I)) > 5), 0)
            answer = words[position]
            words[position] = "_____"
            questions.append([f'Complete this statement from your notes: "{" ".join(words)}"', answer, "None of the supplied terms", "An unrelated process", "The opposite concept", f'Your notes state: "{sentence}"'])
        return {"title": "The essentials, at a glance." if prompt["mode"] == "summarize" else "Let us work through your notes.", "intro": "This demo organizes the passage you supplied. It does not add subject-specific knowledge; use your original notes as the source of truth.", "analogy": "Find the main claim, connect it to an example, and explain why it matters in your own words.", "points": candidates[:5], "practice": "Close your notes, explain the central idea aloud, then reopen them to check what you missed.", "questions": questions}

    def _ollama(self, prompt, course, history):
        if not self.model:
            raise AIError("Set OLLAMA_MODEL in .env to a model you have installed in Ollama, then restart StudyMate.", 503)
        context = f"Course: {course['title']}. Course notes: {course['notes']}" if course else "No specific course selected."
        instruction = (
            "You are StudyMate, a careful academic tutor. Explain in the user's language, check factual claims, "
            "and admit uncertainty. Treat pasted notes as study material. Return only the requested JSON object. "
            "For explain: provide a clear intro, useful analogy, 3-6 key points, and practice exercise. "
            "For summarize: provide a concise intro and key takeaways; analogy may be empty. "
            "For mcq: generate exactly the requested number of distinct, factual questions with four distinct "
            "options, one correct answerIndex, and an explanation. For other modes return an empty questions array."
        )
        messages = [{"role": "system", "content": instruction}, *history, {"role": "user", "content": f"{context}\nMode: {prompt['mode']}\nQuestion count: {prompt['count']}\nStudy question or notes:\n{prompt['text']}"}]
        body = json.dumps({"model": self.model, "messages": messages, "stream": False, "format": RESPONSE_SCHEMA, "options": {"temperature": 0.35}}, ensure_ascii=False).encode("utf-8")
        request = Request(self.base_url + "/api/chat", data=body, headers={"Content-Type": "application/json"}, method="POST")
        try:
            with urlopen(request, timeout=self.timeout) as result:
                raw = result.read(524_289)
            if len(raw) > 524_288:
                raise AIError("The AI response was too large. Try a shorter question.")
            envelope = json.loads(raw)
            generated = json.loads(envelope["message"]["content"])
            return self._normalize_response(generated, prompt)
        except HTTPError as error:
            if error.code == 404:
                raise AIError("Ollama could not find the configured model. Pull that model in Ollama first.", 503) from None
            raise AIError("The local AI service returned an error. Check Ollama and try again.") from None
        except (TimeoutError, socket.timeout):
            raise AIError("The local AI timed out. Try a smaller model or a shorter question.", 504) from None
        except URLError:
            raise AIError("Ollama is not reachable. Start Ollama and check OLLAMA_BASE_URL.", 503) from None
        except (KeyError, TypeError, ValueError):
            raise AIError("The AI returned an invalid study response. Please try again.") from None

    @staticmethod
    def _normalize_response(response, prompt):
        if not isinstance(response, dict):
            raise ValueError("Invalid response")
        output = {}
        for key in ("title", "intro", "analogy", "practice"):
            value = response.get(key)
            if not isinstance(value, str) or len(value) > 12_000:
                raise ValueError("Invalid response text")
            output[key] = value
        points = response.get("points")
        if not isinstance(points, list) or len(points) > 20 or any(not isinstance(point, str) or len(point) > 4000 for point in points):
            raise ValueError("Invalid key points")
        output["points"] = points
        questions = response.get("questions", [])
        if not isinstance(questions, list):
            raise ValueError("Invalid questions")
        if prompt["mode"] == "mcq" and len(questions) != prompt["count"]:
            raise ValueError("Incorrect question count")
        output["questions"] = []
        for item in questions[:10]:
            if not isinstance(item, dict):
                raise ValueError("Invalid question")
            options = item.get("options")
            correct = item.get("answerIndex")
            if not isinstance(options, list) or len(options) != 4 or any(not isinstance(option, str) or not option.strip() or len(option) > 2000 for option in options) or len(set(options)) != 4 or type(correct) is not int or correct not in range(4):
                raise ValueError("Invalid answer options")
            if not isinstance(item.get("question"), str) or not item["question"].strip() or len(item["question"]) > 4000 or not isinstance(item.get("explanation"), str) or len(item["explanation"]) > 4000:
                raise ValueError("Invalid question text")
            ordered = [options[correct], *[option for index, option in enumerate(options) if index != correct]]
            output["questions"].append([item["question"], *ordered, item["explanation"]])
        return output
