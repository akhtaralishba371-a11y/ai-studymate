"""Small, realistic demo workspace with dates relative to the current week."""

from datetime import timedelta
from .validation import COLORS


def seed_workspace(today):
    def day(offset):
        return (today + timedelta(days=offset)).isoformat()

    courses = [
        {"id": "c1", "title": "Computer Science", "code": "CS 201", "instructor": "Dr. Sarah Mitchell", "color": COLORS[0], "notes": "Data structures, algorithms, and the art of problem solving."},
        {"id": "c2", "title": "Mathematics", "code": "MATH 204", "instructor": "Prof. Daniel Chen", "color": COLORS[1], "notes": "Linear algebra and multivariable calculus."},
        {"id": "c3", "title": "Interaction Design", "code": "DES 102", "instructor": "Prof. Maya Evans", "color": COLORS[2], "notes": "Designing thoughtful experiences for real people."},
        {"id": "c4", "title": "Physics", "code": "PHY 101", "instructor": "Dr. James Wilson", "color": COLORS[3], "notes": "Classical mechanics, energy, and motion."},
    ]
    titles = ["Binary trees & traversal", "Problem set 04: Integration", "Usability study report", "Lab report: Momentum", "Sorting algorithms analysis", "Matrix transformations", "Design principles reflection", "Kinematics problem set"]
    offsets = [1, 2, 4, 6, -1, 3, -3, -5]
    assignments = [{"id": f"a{i}", "title": title, "courseId": courses[i % 4]["id"], "due": day(offsets[i]), "priority": ["High", "Medium", "High", "Low"][i % 4], "status": "Completed" if i > 4 else "Pending", "notes": ""} for i, title in enumerate(titles)]
    monday = today - timedelta(days=today.weekday())
    sessions = [{"id": f"s{i}", "courseId": courses[i % 4]["id"], "date": (monday + timedelta(days=i % 7)).isoformat(), "start": ["09:00", "10:00", "09:30", "11:00", "10:00", "14:00", "10:00"][i] if i < 7 else "15:00", "duration": [90, 60, 120, 90, 60][i % 5], "topic": ["Data structures", "Calculus practice", "Research & sketching", "Mechanics review"][i % 4]} for i in range(10)]
    names = ["Foundations quiz", "Problem set 02", "Research presentation", "Mechanics quiz", "Algorithms midterm", "Calculus midterm", "Prototype review", "Energy lab"]
    types = ["Quiz", "Assignment", "Assignment", "Quiz", "Midterm", "Midterm", "Other", "Assignment"]
    results = [{"id": f"r{i}", "courseId": courses[i % 4]["id"], "assessment": names[i], "type": types[i], "obtained": marks, "total": 100, "date": day(-28 + i * 3)} for i, marks in enumerate([88, 92, 84, 78, 94, 86, 90, 82])]
    return {"courses": courses, "assignments": assignments, "sessions": sessions, "results": results, "settings": [{"id": "preferences", "name": "Alex", "theme": "system", "prompts": []}]}
