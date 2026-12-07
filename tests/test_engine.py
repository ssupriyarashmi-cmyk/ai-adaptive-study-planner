"""Unit tests for the AI Performance Analysis, Weakness Detection, and Adaptive Timetable Engine."""

import os
import tempfile
import unittest
from datetime import datetime, timedelta

from app.auth import hash_password
from app.db import get_connection, init_db
from app.engine import analyze_student_performance, evaluate_reminders, generate_timetable


class TestAdaptiveEngine(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.NamedTemporaryFile(delete=False, suffix=".db")
        self.tmp.close()
        init_db(self.tmp.name)
        self.conn = get_connection(self.tmp.name)

    def tearDown(self):
        self.conn.close()
        os.unlink(self.tmp.name)

    def test_multi_quiz_trend_and_adaptive_allocation(self):
        now = datetime.now()
        now_iso = now.isoformat(timespec="seconds")
        sid = self.conn.execute(
            """
            INSERT INTO students (
                name, email, password_hash, daily_study_minutes,
                preferred_start_time, preferred_end_time, onboarded, created_at
            ) VALUES ('Student One', 's1@edu.ai', ?, 180, '18:00', '22:00', 1, ?)
            """,
            (hash_password("Secret123"), now_iso),
        ).lastrowid
        chem_id = self.conn.execute(
            "INSERT INTO courses (student_id, name, importance, created_at) VALUES (?, 'Chemistry', 'High', ?)",
            (sid, now_iso),
        ).lastrowid
        t_bond = self.conn.execute(
            "INSERT INTO topics (course_id, student_id, name, created_at) VALUES (?, ?, 'Chemical Bonding', ?)",
            (chem_id, sid, now_iso),
        ).lastrowid
        t_thermo = self.conn.execute(
            "INSERT INTO topics (course_id, student_id, name, created_at) VALUES (?, ?, 'Thermodynamics', ?)",
            (chem_id, sid, now_iso),
        ).lastrowid
        for idx, (b_pct, th_pct) in enumerate([(45.0, 48.0), (58.0, 52.0), (72.0, 55.0)]):
            q_iso = (now - timedelta(days=9 - idx * 3)).isoformat(timespec="seconds")
            qid = self.conn.execute(
                "INSERT INTO quizzes (student_id, course_id, title, total_questions, score, percentage, completed_at) VALUES (?, ?, ?, 10, 6, ?, ?)",
                (sid, chem_id, f"Chem Q{idx+1}", (b_pct + th_pct) / 2, q_iso),
            ).lastrowid
            self.conn.execute(
                "INSERT INTO topic_scores (student_id, course_id, topic_id, quiz_id, score_pct, correct_count, total_count, recorded_at) VALUES (?, ?, ?, ?, ?, 3, 5, ?)",
                (sid, chem_id, t_bond, qid, b_pct, q_iso),
            )
            self.conn.execute(
                "INSERT INTO topic_scores (student_id, course_id, topic_id, quiz_id, score_pct, correct_count, total_count, recorded_at) VALUES (?, ?, ?, ?, ?, 2, 5, ?)",
                (sid, chem_id, t_thermo, qid, th_pct, q_iso),
            )
        self.conn.commit()
        generate_timetable(self.conn, sid, force_type="adaptive")

        analysis = analyze_student_performance(self.conn, sid)

        # Chemical Bonding should show 45 -> 58 -> 72 Improving trend
        bonding = next(t for t in analysis["topics"] if t["topic_name"] == "Chemical Bonding")
        self.assertEqual(bonding["scores"], [45.0, 58.0, 72.0])
        self.assertEqual(bonding["trend"], "Improving")

        # Thermodynamics should be flagged Weak (48 -> 52 -> 55)
        thermo = next(t for t in analysis["topics"] if t["topic_name"] == "Thermodynamics")
        self.assertEqual(thermo["status"], "Weak")

        # Study-only daily sum must strictly equal daily_study_minutes (180), excluding breaks
        sessions = self.conn.execute(
            """
            SELECT day_index, SUM(duration_minutes) AS total_min
            FROM study_sessions
            WHERE plan_id = (SELECT MAX(id) FROM timetable_plans WHERE student_id = ?)
              AND session_type = 'study'
            GROUP BY day_index
            """,
            (sid,),
        ).fetchall()
        self.assertEqual(len(sessions), 7)
        for row in sessions:
            self.assertEqual(row["total_min"], 180)

        # Automatic breaks must also be scheduled
        breaks = self.conn.execute(
            """
            SELECT COUNT(*) AS cnt FROM study_sessions
            WHERE plan_id = (SELECT MAX(id) FROM timetable_plans WHERE student_id = ?)
              AND session_type IN ('short_break', 'long_break')
            """,
            (sid,),
        ).fetchone()
        self.assertGreater(breaks["cnt"], 0)

    def test_weak_topic_gets_more_time_after_poor_quiz(self):
        now = datetime.now().isoformat(timespec="seconds")
        cur = self.conn.execute(
            "INSERT INTO students (name, email, password_hash, daily_study_minutes, onboarded, created_at) VALUES (?, ?, ?, 180, 1, ?)",
            ("Test Student", "test@edu.ai", hash_password("pass123"), now),
        )
        sid = cur.lastrowid

        math_id = self.conn.execute(
            "INSERT INTO courses (student_id, name, importance, created_at) VALUES (?, 'Mathematics', 'Medium', ?)",
            (sid, now),
        ).lastrowid
        chem_id = self.conn.execute(
            "INSERT INTO courses (student_id, name, importance, created_at) VALUES (?, 'Chemistry', 'Medium', ?)",
            (sid, now),
        ).lastrowid
        math_t = self.conn.execute(
            "INSERT INTO topics (course_id, student_id, name, created_at) VALUES (?, ?, 'Trigonometry', ?)",
            (math_id, sid, now),
        ).lastrowid
        chem_t = self.conn.execute(
            "INSERT INTO topics (course_id, student_id, name, created_at) VALUES (?, ?, 'Chemical Bonding', ?)",
            (chem_id, sid, now),
        ).lastrowid
        self.conn.commit()

        init_plan = generate_timetable(self.conn, sid, force_type="initial")
        self.assertEqual(init_plan["plan_type"], "initial")

        # Record high Math score (95%) and low Chemistry score (35%) + upcoming Chem exam
        q1 = self.conn.execute(
            "INSERT INTO quizzes (student_id, course_id, title, total_questions, score, percentage, completed_at) VALUES (?, ?, 'Math Q', 10, 10, 95, ?)",
            (sid, math_id, now),
        ).lastrowid
        self.conn.execute(
            "INSERT INTO topic_scores (student_id, course_id, topic_id, quiz_id, score_pct, correct_count, total_count, recorded_at) VALUES (?, ?, ?, ?, 95, 10, 10, ?)",
            (sid, math_id, math_t, q1, now),
        )
        q2 = self.conn.execute(
            "INSERT INTO quizzes (student_id, course_id, title, total_questions, score, percentage, completed_at) VALUES (?, ?, 'Chem Q', 10, 3, 35, ?)",
            (sid, chem_id, now),
        ).lastrowid
        self.conn.execute(
            "INSERT INTO topic_scores (student_id, course_id, topic_id, quiz_id, score_pct, correct_count, total_count, recorded_at) VALUES (?, ?, ?, ?, 35, 3, 10, ?)",
            (sid, chem_id, chem_t, q2, now),
        )
        self.conn.execute(
            "INSERT INTO exams_tests (student_id, course_id, title, kind, exam_date, importance, topic_ids, created_at) VALUES (?, ?, 'Chem Exam', 'exam', ?, 'Critical', ?, ?)",
            (sid, chem_id, (datetime.now() + timedelta(days=4)).strftime("%Y-%m-%d"), f"[{chem_t}]", now),
        )
        self.conn.commit()

        adapted = generate_timetable(self.conn, sid, force_type="adaptive")
        totals = adapted["diff"]["day0_course_totals"]
        self.assertGreater(totals["Chemistry"], totals["Mathematics"])
        self.assertLessEqual(sum(totals.values()), 180)
        self.assertGreaterEqual(sum(totals.values()), 150)

        # With a wider window (18:00-22:00), full 180m study + all breaks fit cleanly
        self.conn.execute("UPDATE students SET preferred_end_time = '22:00' WHERE id = ?", (sid,))
        self.conn.commit()
        adapted_wide = generate_timetable(self.conn, sid, force_type="adaptive")
        self.assertEqual(sum(adapted_wide["diff"]["day0_course_totals"].values()), 180)

    def test_assignment_reminder_triggers_notification(self):
        now = datetime.now()
        sid = self.conn.execute(
            "INSERT INTO students (name, email, password_hash, onboarded, created_at) VALUES ('Rem', 'rem@edu.ai', 'x$y', 1, ?)",
            (now.isoformat(timespec="seconds"),),
        ).lastrowid
        cid = self.conn.execute(
            "INSERT INTO courses (student_id, name, created_at) VALUES (?, 'Physics', ?)",
            (sid, now.isoformat(timespec="seconds")),
        ).lastrowid
        # Reminder already due (2 minutes ago)
        dl = (now + timedelta(hours=23)).isoformat(timespec="minutes")
        rem = (now - timedelta(minutes=2)).isoformat(timespec="minutes")
        self.conn.execute(
            """
            INSERT INTO assignments (student_id, course_id, title, deadline, priority, status, reminder_minutes_before, reminder_time, reminder_sent, created_at)
            VALUES (?, ?, 'Unit 2 Record', ?, 'High', 'Pending', 1440, ?, 0, ?)
            """,
            (sid, cid, dl, rem, now.isoformat(timespec="seconds")),
        )
        self.conn.commit()

        triggered = evaluate_reminders(self.conn, sid)
        self.assertEqual(len(triggered), 1)
        self.assertEqual(triggered[0]["kind"], "assignment")

    def test_pomodoro_cycles_and_window_cap_with_breaks(self):
        now = datetime.now().isoformat(timespec="seconds")
        # 2 hours daily study, Pomodoro, Student Controlled, narrow 90-min window (18:00-19:30)
        sid = self.conn.execute(
            """
            INSERT INTO students (
                name, email, password_hash, daily_study_minutes,
                preferred_start_time, preferred_end_time,
                study_technique, study_control_mode, onboarded, created_at
            ) VALUES ('Pomo', 'pomo@edu.ai', 'x$y', 120, '18:00', '19:30', 'pomodoro', 'student_controlled', 1, ?)
            """,
            (now,),
        ).lastrowid
        cid = self.conn.execute(
            "INSERT INTO courses (student_id, name, created_at) VALUES (?, 'Physics', ?)",
            (sid, now),
        ).lastrowid
        self.conn.execute(
            "INSERT INTO topics (course_id, student_id, name, created_at) VALUES (?, ?, 'Mechanics', ?)",
            (cid, sid, now),
        )
        self.conn.execute(
            "INSERT INTO topics (course_id, student_id, name, created_at) VALUES (?, ?, 'Optics', ?)",
            (cid, sid, now),
        )
        self.conn.commit()

        plan = generate_timetable(self.conn, sid, force_type="initial")
        day0 = self.conn.execute(
            "SELECT * FROM study_sessions WHERE plan_id = ? AND day_index = 0 ORDER BY start_time, id",
            (plan["plan_id"],),
        ).fetchall()

        # Total wall-clock elapsed (study + breaks) must NEVER exceed 90m window (end_time <= 19:30)
        total_elapsed = sum(r["duration_minutes"] for r in day0)
        self.assertLessEqual(total_elapsed, 90)
        self.assertLessEqual(day0[-1]["end_time"], "19:30")
        study_rows = [r for r in day0 if r["session_type"] == "study"]
        break_rows = [r for r in day0 if r["session_type"] != "study"]
        self.assertGreater(len(break_rows), 0)
        for sr in study_rows:
            self.assertEqual(sr["study_technique"], "Pomodoro")

    def test_ai_recommends_distinct_techniques_per_topic(self):
        now = datetime.now().isoformat(timespec="seconds")
        sid = self.conn.execute(
            """
            INSERT INTO students (
                name, email, password_hash, daily_study_minutes,
                preferred_start_time, preferred_end_time,
                study_technique, study_control_mode, onboarded, created_at
            ) VALUES ('AI', 'ai@edu.ai', 'x$y', 180, '18:00', '22:00', 'ai_recommended', 'fully_adaptive', 1, ?)
            """,
            (now,),
        ).lastrowid
        cid = self.conn.execute(
            "INSERT INTO courses (student_id, name, created_at) VALUES (?, 'Chemistry', ?)",
            (sid, now),
        ).lastrowid
        t_mastered = self.conn.execute(
            "INSERT INTO topics (course_id, student_id, name, created_at) VALUES (?, ?, 'Atomic Structure', ?)",
            (cid, sid, now),
        ).lastrowid
        t_weak = self.conn.execute(
            "INSERT INTO topics (course_id, student_id, name, created_at) VALUES (?, ?, 'Chemical Bonding', ?)",
            (cid, sid, now),
        ).lastrowid
        qid = self.conn.execute(
            "INSERT INTO quizzes (student_id, course_id, title, total_questions, score, percentage, completed_at) VALUES (?, ?, 'Q1', 10, 7, 70, ?)",
            (sid, cid, now),
        ).lastrowid
        self.conn.execute(
            "INSERT INTO topic_scores (student_id, course_id, topic_id, quiz_id, score_pct, correct_count, total_count, recorded_at) VALUES (?, ?, ?, ?, 90, 5, 5, ?)",
            (sid, cid, t_mastered, qid, now),
        )
        self.conn.execute(
            "INSERT INTO topic_scores (student_id, course_id, topic_id, quiz_id, score_pct, correct_count, total_count, recorded_at) VALUES (?, ?, ?, ?, 45, 2, 5, ?)",
            (sid, cid, t_weak, qid, now),
        )
        self.conn.commit()

        analysis = analyze_student_performance(self.conn, sid)
        a_mastered = next(t for t in analysis["topics"] if t["topic_id"] == t_mastered)
        a_weak = next(t for t in analysis["topics"] if t["topic_id"] == t_weak)
        self.assertEqual(a_mastered["recommended_technique"], "Spaced Revision")
        self.assertEqual(a_weak["recommended_technique"], "Concept Learning + Active Recall")


if __name__ == "__main__":
    unittest.main()
