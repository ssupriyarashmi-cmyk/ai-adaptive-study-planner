"""End-to-end REST API integration tests covering the complete adaptive study loop."""

import os
import tempfile
import unittest
from datetime import datetime, timedelta

from app.api import handle_api_request
from app.db import get_connection, init_db


class TestApiLoop(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.NamedTemporaryFile(delete=False, suffix=".db")
        self.tmp.close()
        init_db(self.tmp.name)
        self.conn = get_connection(self.tmp.name)

    def tearDown(self):
        self.conn.close()
        os.unlink(self.tmp.name)

    def test_full_student_journey(self):
        # 1. Register
        st, reg = handle_api_request(
            self.conn,
            "POST",
            "/api/auth/register",
            {
                "name": "Priya Nair",
                "email": "priya@college.edu",
                "password": "Password123",
                "confirm_password": "Password123",
            },
            None,
        )
        self.assertEqual(st, 201)
        token = reg["token"]
        self.assertFalse(reg["student"]["onboarded"])

        # 2. Onboarding profile setup + 3 hours/day + subjects
        st, prof = handle_api_request(
            self.conn,
            "PUT",
            "/api/profile",
            {
                "academic_year": "3rd Year",
                "course_program": "B.Tech",
                "college": "Tech University",
                "daily_study_minutes": 180,
                "preferred_start_time": "18:00",
                "preferred_end_time": "21:00",
                "subjects": [
                    {"name": "Chemistry", "topics": ["Chemical Bonding", "Thermodynamics"], "importance": "High"},
                    {"name": "Mathematics", "topics": ["Trigonometry", "Linear Algebra"], "importance": "Medium"},
                ],
                "onboarded": True,
            },
            token,
        )
        self.assertEqual(st, 200)
        self.assertTrue(prof["student"]["onboarded"])

        # 3. Initial timetable should exist with plan_type == 'initial'
        st, tt = handle_api_request(self.conn, "GET", "/api/timetable", None, token)
        self.assertEqual(st, 200)
        self.assertEqual(tt["plan"]["plan_type"], "initial")
        self.assertTrue(len(tt["sessions"]) >= 7)

        # 4. Courses lookup
        st, c_res = handle_api_request(self.conn, "GET", "/api/courses", None, token)
        self.assertEqual(st, 200)
        chem = next(c for c in c_res["courses"] if c["name"] == "Chemistry")
        bonding = next(t for t in chem["topics"] if t["topic_name"] == "Chemical Bonding")

        # 5. Add Assignment with 24h reminder
        dl = (datetime.now() + timedelta(days=3)).replace(hour=17, minute=0).isoformat(timespec="minutes")
        st, asg = handle_api_request(
            self.conn,
            "POST",
            "/api/assignments",
            {
                "title": "Lab Record",
                "course_id": chem["id"],
                "deadline": dl,
                "priority": "High",
                "reminder_minutes_before": 1440,
            },
            token,
        )
        self.assertEqual(st, 201)
        self.assertIn("reminder_time", asg)

        # 6. Add Upcoming Exam
        st, ex = handle_api_request(
            self.conn,
            "POST",
            "/api/exams",
            {
                "title": "Chemistry Internal Assessment",
                "course_id": chem["id"],
                "kind": "exam",
                "exam_date": (datetime.now() + timedelta(days=5)).strftime("%Y-%m-%d"),
                "importance": "Critical",
                "topic_ids": [bonding["topic_id"]],
            },
            token,
        )
        self.assertEqual(st, 201)

        # 7. Generate AI Quiz & Submit with wrong answers to simulate weakness
        st, quiz_gen = handle_api_request(
            self.conn,
            "POST",
            "/api/quizzes/generate",
            {"course_id": chem["id"], "topic_ids": [bonding["topic_id"]], "difficulty": "Medium", "num_questions": 6},
            token,
        )
        self.assertEqual(st, 200)
        self.assertEqual(len(quiz_gen["questions"]), 6)

        # Deliberately answer wrong on all questions
        wrong_answers = [(q["correct_index"] + 1) % 4 for q in quiz_gen["questions"]]
        st, sub = handle_api_request(
            self.conn,
            "POST",
            "/api/quizzes/submit",
            {
                "course_id": chem["id"],
                "title": quiz_gen["title"],
                "source": "ai",
                "difficulty": "Medium",
                "questions": quiz_gen["questions"],
                "answers": wrong_answers,
            },
            token,
        )
        self.assertEqual(st, 201)
        self.assertEqual(sub["percentage"], 0.0)
        self.assertEqual(sub["timetable_update"]["plan_type"], "adaptive")
        self.assertTrue(len(sub["weak_areas"]) >= 1)

        # 8. Custom quiz parsing (Option B)
        st, parsed = handle_api_request(
            self.conn,
            "POST",
            "/api/quizzes/parse-custom",
            {
                "course_id": chem["id"],
                "title": "Custom Bonding Quiz",
                "raw_text": "Q: Bond order of O2? | A: 1 | B: 2 | C: 3 | D: 0 | Ans: B | Topic: Chemical Bonding",
            },
            token,
        )
        self.assertEqual(st, 200)
        self.assertEqual(parsed["questions"][0]["topic_name"], "Chemical Bonding")
        self.assertEqual(parsed["questions"][0]["correct_index"], 1)

    def _register_and_onboard(self, name: str, email: str, password: str) -> tuple[str, int]:
        st, reg = handle_api_request(
            self.conn,
            "POST",
            "/api/auth/register",
            {
                "name": name,
                "email": email,
                "password": password,
                "confirm_password": password,
                "terms_accepted": True,
            },
            None,
        )
        self.assertEqual(st, 201)
        token = reg["_set_cookie"]["token"]
        st, prof = handle_api_request(
            self.conn,
            "PUT",
            "/api/profile",
            {
                "academic_year": "2nd Year",
                "course_program": "B.S. Science",
                "college": "State University",
                "daily_study_minutes": 180,
                "preferred_start_time": "18:00",
                "preferred_end_time": "21:45",
                "subjects": [
                    {"name": "Physics", "topics": ["Mechanics", "Optics"], "importance": "High"},
                    {"name": "Mathematics", "topics": ["Calculus", "Linear Algebra"], "importance": "Medium"},
                ],
                "onboarded": True,
            },
            token,
        )
        self.assertEqual(st, 200)
        return token, prof["student"]["id"]

    def test_auth_protection_user_isolation_and_password_recovery(self):
        # 1. Protected routes reject unauthenticated access
        for ep in ["/api/me", "/api/dashboard", "/api/courses", "/api/timetable", "/api/assignments", "/api/exams", "/api/progress", "/api/notifications", "/api/quizzes"]:
            code, _ = handle_api_request(self.conn, "GET", ep, None, None)
            self.assertEqual(code, 401)

        # 2. Legacy demo/mock endpoints are rejected (401)
        code, _ = handle_api_request(self.conn, "POST", "/api/auth/demo", {}, None)
        self.assertEqual(code, 401)

        # 3. Registration validation (terms required)
        code, _ = handle_api_request(
            self.conn,
            "POST",
            "/api/auth/register",
            {
                "name": "Student A",
                "email": "a@university.edu",
                "password": "OldPassword1",
                "confirm_password": "OldPassword1",
                "terms_accepted": False,
            },
            None,
        )
        self.assertEqual(code, 400)

        # 4. Register & onboard two distinct students -> verify strict data isolation
        tok_a, _ = self._register_and_onboard("Student Alpha", "alpha@university.edu", "AlphaPass1")
        tok_b, _ = self._register_and_onboard("Student Beta", "beta@university.edu", "BetaPass1")

        # Student A adds an exclusive course
        code, c_add = handle_api_request(
            self.conn,
            "POST",
            "/api/courses",
            {"name": "Alpha Quantum Lab", "topics": ["Wave Functions"], "importance": "High"},
            tok_a,
        )
        self.assertEqual(code, 201)

        # Student B must NOT see Student A's course
        _, b_courses = handle_api_request(self.conn, "GET", "/api/courses", None, tok_b)
        b_names = [c["name"] for c in b_courses["courses"]]
        self.assertNotIn("Alpha Quantum Lab", b_names)

        # Student A's /api/me & /api/dashboard show Student Alpha's real name
        code, dash_a = handle_api_request(self.conn, "GET", "/api/dashboard", None, tok_a)
        self.assertEqual(code, 200)
        self.assertEqual(dash_a["student"]["name"], "Student Alpha")

        # 5. Token-based password recovery flow
        code, fp = handle_api_request(
            self.conn,
            "POST",
            "/api/auth/forgot-password",
            {"email": "alpha@university.edu"},
            None,
        )
        self.assertEqual(code, 200)
        rtoken = fp["reset_token"]
        self.assertIn(rtoken, fp["reset_url"])

        code, ver = handle_api_request(
            self.conn, "POST", "/api/auth/verify-reset-token", {"token": rtoken}, None
        )
        self.assertEqual(code, 200)
        self.assertTrue(ver["valid"])

        code, _ = handle_api_request(
            self.conn,
            "POST",
            "/api/auth/reset-password",
            {"token": rtoken, "new_password": "NewPass123", "confirm_password": "NewPass123"},
            None,
        )
        self.assertEqual(code, 200)

        # Token cannot be reused
        code, _ = handle_api_request(
            self.conn, "POST", "/api/auth/verify-reset-token", {"token": rtoken}, None
        )
        self.assertEqual(code, 400)

        # Sign in with new password works & sets cookie metadata; logout clears cookie & revokes session
        code, login_res = handle_api_request(
            self.conn,
            "POST",
            "/api/auth/login",
            {"email": "alpha@university.edu", "password": "NewPass123", "remember_me": False},
            None,
        )
        self.assertEqual(code, 200)
        self.assertIn("_set_cookie", login_res)
        alpha_tok = login_res["_set_cookie"]["token"]

        code, out_res = handle_api_request(self.conn, "POST", "/api/auth/logout", {}, alpha_tok)
        self.assertEqual(code, 200)
        self.assertTrue(out_res.get("_clear_cookie"))
        code, _ = handle_api_request(self.conn, "GET", "/api/me", None, alpha_tok)
        self.assertEqual(code, 401)

    def test_study_techniques_timer_and_clarity_feedback_loop(self):
        token, _ = self._register_and_onboard("Study Tester", "study@university.edu", "StudyPass1")

        # Switch to Pomodoro + AI Assisted
        code, prof = handle_api_request(
            self.conn,
            "PUT",
            "/api/profile",
            {"study_technique": "pomodoro", "study_control_mode": "ai_assisted", "regenerate_timetable": True},
            token,
        )
        self.assertEqual(code, 200)
        self.assertEqual(prof["student"]["study_technique"], "pomodoro")

        _, tt = handle_api_request(self.conn, "GET", "/api/timetable", None, token)
        study_sessions = [s for s in tt["sessions"] if s["day_index"] == 0 and s["session_type"] == "study"]
        break_sessions = [s for s in tt["sessions"] if s["day_index"] == 0 and s["session_type"] != "study"]
        self.assertGreater(len(study_sessions), 0)
        self.assertGreater(len(break_sessions), 0)
        first_s = study_sessions[0]
        self.assertEqual(first_s["study_technique"], "Pomodoro")

        # Save timer progress
        code, prog = handle_api_request(
            self.conn, "PUT", f"/api/sessions/{first_s['id']}/progress", {"actual_seconds_spent": 420}, token
        )
        self.assertEqual(code, 200)
        self.assertEqual(prog["actual_seconds_spent"], 420)

        # Complete session with "still_confused" clarity feedback -> triggers timetable adaptation
        code, comp = handle_api_request(
            self.conn,
            "POST",
            f"/api/sessions/{first_s['id']}/complete",
            {"clarity_feedback": "still_confused", "actual_seconds_spent": 1500},
            token,
        )
        self.assertEqual(code, 200)
        self.assertTrue(comp["is_completed"])
        self.assertTrue(comp["timetable_updated"])

        # Completed session remains preserved in updated today's plan
        _, tt_after = handle_api_request(self.conn, "GET", "/api/timetable", None, token)
        day0_completed = [s for s in tt_after["sessions"] if s["day_index"] == 0 and s["is_completed"]]
        self.assertGreaterEqual(len(day0_completed), 1)

    def test_http_handler_sets_and_clears_httponly_cookie(self):
        import io
        import json
        from server import StudyPlannerHandler

        class DummyHandler(StudyPlannerHandler):
            def __init__(self, headers_dict):
                self.headers = headers_dict
                self.rfile = io.BytesIO()
                self.wfile = io.BytesIO()
                self.status_sent = None
                self.sent_headers = []

            def send_response(self, code, message=None):
                self.status_sent = code

            def send_header(self, keyword, value):
                self.sent_headers.append((keyword, value))

            def end_headers(self):
                pass

        h = DummyHandler({})
        h._send_json(200, {"student": {"name": "Test"}, "_set_cookie": {"token": "abc123", "max_age": 3600}})
        cookie_headers = [v for k, v in h.sent_headers if k == "Set-Cookie"]
        self.assertEqual(len(cookie_headers), 1)
        self.assertIn("sp_session=abc123", cookie_headers[0])
        self.assertIn("HttpOnly", cookie_headers[0])
        self.assertIn("SameSite=Lax", cookie_headers[0])
        # Secret token should also be extracted cleanly from incoming Cookie header
        h2 = DummyHandler({"Cookie": "sp_session=abc123; other=xyz"})
        self.assertEqual(h2._extract_session_token(), "abc123")
        # Clear cookie on logout
        h3 = DummyHandler({})
        h3._send_json(200, {"message": "Signed out.", "_clear_cookie": True})
        clear_hdrs = [v for k, v in h3.sent_headers if k == "Set-Cookie"]
        self.assertIn("Max-Age=0", clear_hdrs[0])


if __name__ == "__main__":
    unittest.main()
