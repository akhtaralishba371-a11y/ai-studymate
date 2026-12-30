"""Server-calculated grades, course averages, weekly hours, and deadlines."""

from datetime import timedelta
from .validation import grade


def workspace_summary(data, today, week_start=None):
    monday = week_start or today - timedelta(days=today.weekday())
    sunday = monday + timedelta(days=6)
    results = data["results"]
    grouped = {}
    for result in results:
        grouped.setdefault(result["courseId"], []).append(result)

    def average(items):
        return sum(item["obtained"] / item["total"] * 100 for item in items) / len(items) if items else None

    overall = average(results)
    courses = [{"id": course["id"], "title": course["title"], "average": average(grouped.get(course["id"], []))} for course in data["courses"]]
    ranked = sorted([course for course in courses if course["average"] is not None], key=lambda course: course["average"], reverse=True)
    pending = sorted([item for item in data["assignments"] if item["status"] == "Pending"], key=lambda item: item["due"])
    sessions = [item for item in data["sessions"] if monday.isoformat() <= item["date"] <= sunday.isoformat()]
    completed = len(data["assignments"]) - len(pending)
    return {
        "activeCourses": len(courses), "pendingAssignments": len(pending), "completedTasks": completed,
        "overallAverage": round(overall, 2) if overall is not None else None, "overallGrade": grade(overall) if overall is not None else None,
        "assignmentProgress": round(completed / len(data["assignments"]) * 100) if data["assignments"] else 0,
        "overdue": [item for item in pending if item["due"] < today.isoformat()],
        "upcoming": [item for item in pending if item["due"] <= (today + timedelta(days=7)).isoformat()],
        "nextDeadline": next((item for item in pending if item["due"] >= today.isoformat()), pending[0] if pending else None),
        "weekStart": monday.isoformat(), "weekEnd": sunday.isoformat(),
        "studyHours": round(sum(item["duration"] for item in sessions) / 60, 2),
        "dailyHours": [{"date": (monday + timedelta(days=index)).isoformat(), "hours": round(sum(item["duration"] for item in sessions if item["date"] == (monday + timedelta(days=index)).isoformat()) / 60, 2)} for index in range(7)],
        "courseAverages": courses, "bestCourse": ranked[0] if ranked else None,
        "weakestCourse": ranked[-1] if ranked else None,
    }
