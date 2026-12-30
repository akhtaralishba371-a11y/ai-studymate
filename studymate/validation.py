"""Validate every write, including complete workspace imports."""

from copy import deepcopy
from datetime import date, time
import math
import re

COLLECTIONS = ("courses", "assignments", "sessions", "results", "settings")
COLORS = ("#6B7F62", "#8B78A7", "#C27B55", "#597D9C", "#B38B3E", "#A55F72")
GRADES = (
    {"grade": "A", "min": 85}, {"grade": "B", "min": 70},
    {"grade": "C", "min": 55}, {"grade": "D", "min": 45},
    {"grade": "F", "min": 0},
)
MODES = ("explain", "summarize", "mcq")
IDENTIFIER = re.compile(r"^[A-Za-z0-9_-]{1,100}$")


class ValidationError(Exception):
    def __init__(self, message="Please check the highlighted fields.", fields=None):
        super().__init__(message)
        self.fields = fields or {}


def grade(percentage):
    return next(item["grade"] for item in GRADES if percentage >= item["min"])


def text(value, name, limit, required=False):
    if not isinstance(value, str):
        raise ValidationError(fields={name: "Enter text for this field."})
    value = value.strip()
    if required and not value:
        raise ValidationError(fields={name: "This field is required."})
    if len(value) > limit:
        raise ValidationError(fields={name: f"Use no more than {limit} characters."})
    return value


def choice(value, name, values):
    if value not in values:
        raise ValidationError(fields={name: "Choose a valid option."})
    return value


def calendar_date(value, name):
    try:
        if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
            raise ValueError
        date.fromisoformat(value)
    except ValueError:
        raise ValidationError(fields={name: "Choose a valid date."}) from None
    return value


def number(value, name, minimum=0, maximum=1_000_000):
    if isinstance(value, bool) or value is None or value == "":
        raise ValidationError(fields={name: "Enter a valid number."})
    try:
        value = float(value)
    except (ValueError, TypeError, OverflowError):
        raise ValidationError(fields={name: "Enter a valid number."}) from None
    if not math.isfinite(value) or value < minimum or value > maximum:
        raise ValidationError(fields={name: f"Enter a value between {minimum:g} and {maximum:g}."})
    return int(value) if value.is_integer() else value


def normalize_prompt(prompt):
    if not isinstance(prompt, dict):
        raise ValidationError("Invalid prompt history.")
    course_id = prompt.get("courseId", "")
    if course_id and (not isinstance(course_id, str) or not IDENTIFIER.fullmatch(course_id)):
        raise ValidationError("Invalid prompt course.")
    count = number(prompt.get("count", 5), "count", 3, 10)
    if not isinstance(count, int):
        raise ValidationError(fields={"count": "Choose a whole number."})
    return {
        "text": text(prompt.get("text"), "text", 4000, True),
        "mode": choice(prompt.get("mode"), "mode", MODES),
        "courseId": course_id, "count": count,
    }


def normalize_record(collection, record, course_ids):
    if not isinstance(record, dict):
        raise ValidationError("A record must be a JSON object.")
    record = deepcopy(record)
    record_id = record.get("id")
    if not isinstance(record_id, str) or not IDENTIFIER.fullmatch(record_id):
        raise ValidationError("Invalid record identifier.")
    output = {"id": record_id}
    if collection == "courses":
        output.update(
            title=text(record.get("title", ""), "title", 100, True),
            code=text(record.get("code", ""), "code", 24),
            instructor=text(record.get("instructor", ""), "instructor", 100),
            color=choice(record.get("color", COLORS[0]), "color", COLORS),
            notes=text(record.get("notes", ""), "notes", 2000),
        )
    elif collection == "settings":
        prompts = record.get("prompts", [])
        if not isinstance(prompts, list) or len(prompts) > 5:
            raise ValidationError("History must contain at most five prompts.")
        collapsed = record.get("sidebarCollapsed", False)
        if not isinstance(collapsed, bool):
            raise ValidationError("Invalid sidebar preference.")
        output.update(
            name=text(record.get("name", ""), "name", 40, True),
            theme=choice(record.get("theme", "system"), "theme", ("light", "dark", "system")),
            prompts=[normalize_prompt(prompt) for prompt in prompts],
            sidebarCollapsed=collapsed,
            draftPrompt=text(record.get("draftPrompt", ""), "draftPrompt", 4000),
            draftMode=choice(record.get("draftMode", ""), "draftMode", (*MODES, "")),
            draftCourseId=text(record.get("draftCourseId", ""), "draftCourseId", 100),
            draftCount=number(record.get("draftCount", 5), "draftCount", 3, 10),
        )
    else:
        course_id = record.get("courseId")
        if not isinstance(course_id, str) or course_id not in course_ids:
            raise ValidationError(fields={"courseId": "Choose an existing course."})
        output["courseId"] = course_id
        if collection == "assignments":
            output.update(
                title=text(record.get("title", ""), "title", 160, True),
                due=calendar_date(record.get("due"), "due"),
                priority=choice(record.get("priority", "Medium"), "priority", ("Low", "Medium", "High")),
                status=choice(record.get("status", "Pending"), "status", ("Pending", "Completed")),
                notes=text(record.get("notes", ""), "notes", 2000),
            )
        elif collection == "sessions":
            start = record.get("start", "")
            try:
                if not isinstance(start, str) or not re.fullmatch(r"\d{2}:\d{2}", start):
                    raise ValueError
                parsed = time.fromisoformat(start)
            except ValueError:
                raise ValidationError(fields={"start": "Choose a valid start time."}) from None
            duration = number(record.get("duration"), "duration", 15, 480)
            if not isinstance(duration, int):
                raise ValidationError(fields={"duration": "Use a whole number of minutes."})
            if parsed.hour * 60 + parsed.minute + duration > 1440:
                raise ValidationError(fields={"duration": "The session must finish before midnight."})
            output.update(date=calendar_date(record.get("date"), "date"), start=start,
                          duration=duration, topic=text(record.get("topic", ""), "topic", 160))
        elif collection == "results":
            total = number(record.get("total"), "total", 0.000001)
            obtained = number(record.get("obtained"), "obtained", 0, total)
            output.update(
                assessment=text(record.get("assessment", ""), "assessment", 160, True),
                type=choice(record.get("type", "Quiz"), "type", ("Quiz", "Assignment", "Midterm", "Final", "Other")),
                date=calendar_date(record.get("date"), "date"), obtained=obtained, total=total,
            )
        else:
            raise ValidationError("Unknown collection.")
    return output


def normalize_workspace(payload):
    if not isinstance(payload, dict) or set(payload) != set(COLLECTIONS):
        raise ValidationError("Choose a complete StudyMate JSON export.")
    for name in COLLECTIONS:
        if not isinstance(payload[name], list) or len(payload[name]) > 10_000:
            raise ValidationError(f"Invalid {name} collection.")
        if any(not isinstance(item, dict) for item in payload[name]):
            raise ValidationError(f"Invalid {name} record.")
        ids = [item.get("id") for item in payload[name]]
        if any(not isinstance(item, str) or not IDENTIFIER.fullmatch(item) for item in ids):
            raise ValidationError(f"Invalid {name} identifier.")
        if len(ids) != len(set(ids)):
            raise ValidationError(f"Duplicate identifiers in {name}.")
    if len(payload["settings"]) != 1:
        raise ValidationError("Exactly one student settings record is required.")
    ids = {course["id"] for course in payload["courses"]}
    return {name: [normalize_record(name, item, ids) for item in payload[name]] for name in COLLECTIONS}
