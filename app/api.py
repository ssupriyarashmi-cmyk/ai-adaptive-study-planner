"""JSON REST API router for Study Planner."""

import json
import re
import sqlite3
from datetime import datetime, timedelta
from typing import Any, Dict, Optional, Tuple

from app.auth import (
    consume_reset_token,
    create_password_reset_token,
    create_session,
    get_student_by_token,
    get_valid_reset_token,
    hash_password,
    verify_password,
)
from app.engine import (
    _parse_dt,
    analyze_student_performance,
    evaluate_reminders,
    generate_timetable,
)
from app.quiz_bank import generate_ai_quiz_questions, parse_custom_quiz_text


def _student_public(row: sqlite3.Row) -> dict:
    """Serialize a student row without exposing password_hash."""
    d = dict(row)
    d.pop("password_hash", None)
    try:
        d["notification_prefs"] = json.loads(d.get("notification_prefs") or "{}")
    except json.JSONDecodeError:
        d["notification_prefs"] = {}
    d["onboarded"] = bool(d.get("onboarded"))
    return d


def _latest_plan_payload(conn: sqlite3.Connection, student_id: int) -> dict:
    """Fetch the latest timetable plan and its 7-day sessions."""
    plan = conn.execute(
        "SELECT * FROM timetable_plans WHERE student_id = ? ORDER BY id DESC LIMIT 1",
        (student_id,),
    ).fetchone()
    if not plan:
        generate_timetable(conn, student_id, trigger_reason="Initial timetable setup")
        plan = conn.execute(
            "SELECT * FROM timetable_plans WHERE student_id = ? ORDER BY id DESC LIMIT 1",
            (student_id,),
        ).fetchone()

    plan_dict = dict(plan)
    try:
        plan_dict["diff"] = json.loads(plan_dict.get("diff_json") or "{}")
    except json.JSONDecodeError:
        plan_dict["diff"] = {}

    sessions = [
        dict(r)
        for r in conn.execute(
            """
            SELECT ss.*, c.name AS course_name, c.color AS course_color, t.name AS topic_name
            FROM study_sessions ss
            LEFT JOIN courses c ON c.id = ss.course_id
            LEFT JOIN topics t ON t.id = ss.topic_id
            WHERE ss.plan_id = ?
            ORDER BY ss.day_index ASC, ss.start_time ASC, ss.id ASC
            """,
            (plan_dict["id"],),
        ).fetchall()
    ]
    for s in sessions:
        s["is_completed"] = bool(s["is_completed"])
        stype = s.get("session_type") or "study"
        s["session_type"] = stype
        if stype != "study":
            s["course_name"] = "Scheduled Break"
            s["topic_name"] = "Long Break — Recharge & Hydrate" if stype == "long_break" else "Short Break — Rest & Stretch"
            s["course_color"] = "#10B981" if stype == "short_break" else "#8B5CF6"

    return {"plan": plan_dict, "sessions": sessions}


def _notifications_payload(conn: sqlite3.Connection, student_id: int) -> dict:
    """Evaluate due reminders and return notifications + unread count."""
    newly_triggered = evaluate_reminders(conn, student_id)
    rows = [
        dict(r)
        for r in conn.execute(
            "SELECT * FROM notifications WHERE student_id = ? ORDER BY id DESC LIMIT 40",
            (student_id,),
        ).fetchall()
    ]
    for r in rows:
        r["is_read"] = bool(r["is_read"])
    unread_count = sum(1 for r in rows if not r["is_read"])
    return {"notifications": rows, "unread_count": unread_count, "newly_triggered": newly_triggered}


def handle_api_request(
    conn: sqlite3.Connection,
    method: str,
    path: str,
    body: Optional[Dict[str, Any]],
    token: Optional[str],
) -> Tuple[int, dict]:
    """Route an API request and return (status_code, json_dict)."""
    data = body or {}
    now_iso = datetime.now().isoformat(timespec="seconds")

    # ---- Public Auth Endpoints ----
    if method == "POST" and path == "/api/auth/register":
        name = (data.get("name") or "").strip()
        email = (data.get("email") or "").strip().lower()
        password = data.get("password") or ""
        confirm = data.get("confirm_password") or ""
        terms = bool(data.get("terms_accepted", True))
        if len(name) < 2:
            return 400, {"error": "Please enter your full name (at least 2 characters)."}
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
            return 400, {"error": "Please enter a valid email address."}
        if len(password) < 6:
            return 400, {"error": "Password must be at least 6 characters."}
        if password != confirm:
            return 400, {"error": "Passwords do not match."}
        if not terms:
            return 400, {"error": "You must accept the Terms and Conditions to create an account."}
        existing = conn.execute("SELECT id FROM students WHERE email = ?", (email,)).fetchone()
        if existing:
            return 409, {"error": "An account with this email already exists."}

        cur = conn.execute(
            """
            INSERT INTO students (name, email, password_hash, avatar_url, onboarded, created_at)
            VALUES (?, ?, ?, 'avatar-1', 0, ?)
            """,
            (name, email, hash_password(password), now_iso),
        )
        sid = cur.lastrowid
        conn.commit()
        sess_token = create_session(conn, sid, remember_me=True)
        student = conn.execute("SELECT * FROM students WHERE id = ?", (sid,)).fetchone()
        return 201, {
            "token": sess_token,
            "student": _student_public(student),
            "_set_cookie": {"token": sess_token, "max_age": 30 * 86400},
        }

    if method == "POST" and path == "/api/auth/login":
        email = (data.get("email") or "").strip().lower()
        password = data.get("password") or ""
        remember_me = bool(data.get("remember_me", True))
        if not email or not password:
            return 400, {"error": "Email and password are required."}
        student = conn.execute("SELECT * FROM students WHERE email = ?", (email,)).fetchone()
        if not student or not verify_password(password, student["password_hash"]):
            return 401, {"error": "Invalid email or password."}
        sess_token = create_session(conn, student["id"], remember_me=remember_me)
        return 200, {
            "token": sess_token,
            "student": _student_public(student),
            "_set_cookie": {"token": sess_token, "max_age": (30 * 86400) if remember_me else None},
        }

    if method == "POST" and path == "/api/auth/logout":
        if token:
            conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
            conn.commit()
        return 200, {"message": "Signed out.", "_clear_cookie": True}

    if method == "POST" and path == "/api/auth/forgot-password":
        email = (data.get("email") or "").strip().lower()
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
            return 400, {"error": "Please enter a valid registered email address."}
        student = conn.execute("SELECT * FROM students WHERE email = ?", (email,)).fetchone()
        if not student:
            return 404, {"error": "No student account found with that email address."}
        reset_token = create_password_reset_token(conn, student["id"], email)
        reset_url = f"/reset-password?token={reset_token}"
        return 200, {
            "message": f"Password reset link sent to {email}. Open the reset link below to choose a new password.",
            "reset_url": reset_url,
            "reset_token": reset_token,
            "expires_minutes": 30,
        }

    if method == "POST" and path == "/api/auth/verify-reset-token":
        rtoken = (data.get("token") or "").strip()
        row = get_valid_reset_token(conn, rtoken)
        if not row:
            return 400, {"valid": False, "error": "This password reset link is invalid or has expired."}
        return 200, {"valid": True, "email": row["email"]}

    if method == "POST" and path == "/api/auth/reset-password":
        rtoken = (data.get("token") or "").strip()
        new_pw = data.get("new_password") or ""
        confirm_pw = data.get("confirm_password") or ""
        if len(new_pw) < 6:
            return 400, {"error": "New password must be at least 6 characters."}
        if new_pw != confirm_pw:
            return 400, {"error": "Passwords do not match."}
        ok = consume_reset_token(conn, rtoken, hash_password(new_pw))
        if not ok:
            return 400, {"error": "This password reset link is invalid or has expired."}
        return 200, {"message": "Your password has been updated! Please sign in with your new password."}

    # ---- Authenticated Endpoints ----
    student = get_student_by_token(conn, token or "")
    if not student:
        return 401, {"error": "Authentication required."}
    sid = student["id"]

    if method == "GET" and path == "/api/me":
        return 200, {"student": _student_public(student)}

    if method == "PUT" and path == "/api/profile":
        fields = [
            "name",
            "avatar_url",
            "academic_year",
            "course_program",
            "college",
            "daily_study_minutes",
            "preferred_start_time",
            "preferred_end_time",
            "study_technique",
            "study_control_mode",
            "default_reminder_minutes",
        ]
        updates = []
        params = []
        for f in fields:
            if f in data:
                updates.append(f"{f} = ?")
                params.append(data[f])
        if "onboarded" in data:
            updates.append("onboarded = ?")
            params.append(1 if data["onboarded"] else 0)
        if "notification_prefs" in data:
            updates.append("notification_prefs = ?")
            params.append(json.dumps(data["notification_prefs"]))

        if updates:
            params.append(sid)
            conn.execute(f"UPDATE students SET {', '.join(updates)} WHERE id = ?", params)

        # Optional initial subjects array during onboarding
        initial_subjects = data.get("subjects")
        if isinstance(initial_subjects, list) and initial_subjects:
            palette = ["#6366F1", "#8B5CF6", "#3B82F6", "#10B981", "#0EA5E9", "#F59E0B"]
            existing_names = {
                r["name"].strip().lower()
                for r in conn.execute("SELECT name FROM courses WHERE student_id = ?", (sid,)).fetchall()
            }
            for idx, subj in enumerate(initial_subjects):
                if isinstance(subj, str):
                    cname = subj.strip()
                    topic_list = ["Core Fundamentals", "Problem Solving"]
                    importance = "Medium"
                else:
                    cname = (subj.get("name") or "").strip()
                    topic_list = subj.get("topics") or ["Core Fundamentals", "Problem Solving"]
                    importance = subj.get("importance") or "Medium"
                if not cname or cname.lower() in existing_names:
                    continue
                existing_names.add(cname.lower())
                c_cur = conn.execute(
                    "INSERT INTO courses (student_id, name, color, icon, importance, created_at) VALUES (?, ?, ?, 'book', ?, ?)",
                    (sid, cname, palette[idx % len(palette)], importance, now_iso),
                )
                cid = c_cur.lastrowid
                for tname in topic_list:
                    tn = str(tname).strip()
                    if tn:
                        conn.execute(
                            "INSERT INTO topics (course_id, student_id, name, created_at) VALUES (?, ?, ?, ?)",
                            (cid, sid, tn, now_iso),
                        )

        conn.commit()
        if data.get("regenerate_timetable", True):
            generate_timetable(conn, sid, trigger_reason="Study profile preferences updated")

        updated_student = conn.execute("SELECT * FROM students WHERE id = ?", (sid,)).fetchone()
        return 200, {"student": _student_public(updated_student)}

    if method == "PUT" and path == "/api/settings/password":
        curr_pw = data.get("current_password") or ""
        new_pw = data.get("new_password") or ""
        if not verify_password(curr_pw, student["password_hash"]):
            return 400, {"error": "Current password is incorrect."}
        if len(new_pw) < 6:
            return 400, {"error": "New password must be at least 6 characters."}
        conn.execute("UPDATE students SET password_hash = ? WHERE id = ?", (hash_password(new_pw), sid))
        conn.commit()
        return 200, {"message": "Password changed successfully."}

    # ---- Dashboard ----
    if method == "GET" and path == "/api/dashboard":
        notif_data = _notifications_payload(conn, sid)
        analysis = analyze_student_performance(conn, sid)
        tt = _latest_plan_payload(conn, sid)
        today_str = datetime.now().strftime("%Y-%m-%d")
        today_sessions = [s for s in tt["sessions"] if s["day_index"] == 0 or s["session_date"] == today_str]

        # Upcoming events (exams + assignments sorted by days remaining)
        now_date = datetime.now().date()
        events = []
        for ex in conn.execute(
            "SELECT e.*, c.name AS course_name, c.color AS course_color FROM exams_tests e JOIN courses c ON c.id = e.course_id WHERE e.student_id = ?",
            (sid,),
        ).fetchall():
            dt = _parse_dt(ex["exam_date"])
            if dt:
                days = (dt.date() - now_date).days
                if days >= 0:
                    events.append(
                        {
                            "id": ex["id"],
                            "kind": ex["kind"],
                            "title": ex["title"],
                            "course_name": ex["course_name"],
                            "course_color": ex["course_color"],
                            "date": ex["exam_date"],
                            "days_remaining": days,
                            "importance": ex["importance"],
                        }
                    )
        for asg in conn.execute(
            "SELECT a.*, c.name AS course_name, c.color AS course_color FROM assignments a JOIN courses c ON c.id = a.course_id WHERE a.student_id = ? AND a.status != 'Completed'",
            (sid,),
        ).fetchall():
            dt = _parse_dt(asg["deadline"])
            if dt:
                days = (dt.date() - now_date).days
                if days >= 0:
                    events.append(
                        {
                            "id": asg["id"],
                            "kind": "assignment",
                            "title": asg["title"],
                            "course_name": asg["course_name"],
                            "course_color": asg["course_color"],
                            "date": asg["deadline"],
                            "days_remaining": days,
                            "importance": asg["priority"],
                        }
                    )
        events.sort(key=lambda x: x["days_remaining"])

        return 200, {
            "student": _student_public(student),
            "analysis": analysis,
            "plan": tt["plan"],
            "today_sessions": today_sessions,
            "upcoming_events": events[:8],
            "notifications": notif_data["notifications"][:10],
            "unread_count": notif_data["unread_count"],
            "newly_triggered": notif_data["newly_triggered"],
        }

    # ---- Courses & Topics ----
    if method == "GET" and path == "/api/courses":
        analysis = analyze_student_performance(conn, sid)
        return 200, {"courses": analysis["courses"]}

    if method == "POST" and path == "/api/courses":
        name = (data.get("name") or "").strip()
        if not name:
            return 400, {"error": "Subject name is required."}
        color = data.get("color") or "#6366F1"
        icon = data.get("icon") or "book"
        importance = data.get("importance") or "Medium"
        cur = conn.execute(
            "INSERT INTO courses (student_id, name, color, icon, importance, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (sid, name, color, icon, importance, now_iso),
        )
        cid = cur.lastrowid
        for tname in data.get("topics") or []:
            tn = str(tname).strip()
            if tn:
                conn.execute(
                    "INSERT INTO topics (course_id, student_id, name, created_at) VALUES (?, ?, ?, ?)",
                    (cid, sid, tn, now_iso),
                )
        conn.commit()
        generate_timetable(conn, sid, trigger_reason=f"Added subject {name}")
        return 201, {"id": cid, "message": "Subject created."}

    m_course = re.match(r"^/api/courses/(\d+)$", path)
    if m_course:
        cid = int(m_course.group(1))
        if method == "PUT":
            conn.execute(
                "UPDATE courses SET name = COALESCE(?, name), color = COALESCE(?, color), importance = COALESCE(?, importance) WHERE id = ? AND student_id = ?",
                (data.get("name"), data.get("color"), data.get("importance"), cid, sid),
            )
            conn.commit()
            return 200, {"message": "Subject updated."}
        if method == "DELETE":
            conn.execute("DELETE FROM courses WHERE id = ? AND student_id = ?", (cid, sid))
            conn.commit()
            generate_timetable(conn, sid, trigger_reason="Subject removed")
            return 200, {"message": "Subject deleted."}

    m_course_topic = re.match(r"^/api/courses/(\d+)/topics$", path)
    if m_course_topic and method == "POST":
        cid = int(m_course_topic.group(1))
        tname = (data.get("name") or "").strip()
        if not tname:
            return 400, {"error": "Topic name is required."}
        course_row = conn.execute("SELECT id FROM courses WHERE id = ? AND student_id = ?", (cid, sid)).fetchone()
        if not course_row:
            return 404, {"error": "Course not found."}
        cur = conn.execute(
            "INSERT INTO topics (course_id, student_id, name, created_at) VALUES (?, ?, ?, ?)",
            (cid, sid, tname, now_iso),
        )
        conn.commit()
        return 201, {"id": cur.lastrowid, "name": tname}

    m_topic = re.match(r"^/api/topics/(\d+)$", path)
    if m_topic and method == "DELETE":
        tid = int(m_topic.group(1))
        conn.execute("DELETE FROM topics WHERE id = ? AND student_id = ?", (tid, sid))
        conn.commit()
        return 200, {"message": "Topic removed."}

    # ---- Assignments & Reminders ----
    if method == "GET" and path == "/api/assignments":
        rows = [
            dict(r)
            for r in conn.execute(
                """
                SELECT a.*, c.name AS course_name, c.color AS course_color
                FROM assignments a
                JOIN courses c ON c.id = a.course_id
                WHERE a.student_id = ?
                ORDER BY a.deadline ASC
                """,
                (sid,),
            ).fetchall()
        ]
        return 200, {"assignments": rows}

    if method == "POST" and path == "/api/assignments":
        title = (data.get("title") or "").strip()
        course_id = data.get("course_id")
        deadline = (data.get("deadline") or "").strip()
        if not title or not course_id or not deadline:
            return 400, {"error": "Title, subject, and submission deadline are required."}
        dl_dt = _parse_dt(deadline)
        if not dl_dt:
            return 400, {"error": "Invalid deadline date/time format."}
        rem_mins = int(data.get("reminder_minutes_before") or 1440)
        custom_rem = (data.get("custom_reminder_time") or "").strip()
        if custom_rem:
            rem_dt = _parse_dt(custom_rem) or (dl_dt - timedelta(minutes=rem_mins))
        else:
            rem_dt = dl_dt - timedelta(minutes=rem_mins)

        cur = conn.execute(
            """
            INSERT INTO assignments (
                student_id, course_id, title, description, deadline, priority,
                status, reminder_minutes_before, reminder_time, reminder_sent, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
            """,
            (
                sid,
                int(course_id),
                title,
                data.get("description") or "",
                dl_dt.isoformat(timespec="minutes"),
                data.get("priority") or "Medium",
                data.get("status") or "Pending",
                rem_mins,
                rem_dt.isoformat(timespec="minutes"),
                now_iso,
            ),
        )
        conn.commit()
        evaluate_reminders(conn, sid)
        generate_timetable(conn, sid, trigger_reason=f"Added assignment {title}")
        return 201, {"id": cur.lastrowid, "reminder_time": rem_dt.isoformat(timespec="minutes")}

    m_asg = re.match(r"^/api/assignments/(\d+)$", path)
    if m_asg:
        aid = int(m_asg.group(1))
        if method == "PUT":
            existing = conn.execute("SELECT * FROM assignments WHERE id = ? AND student_id = ?", (aid, sid)).fetchone()
            if not existing:
                return 404, {"error": "Assignment not found."}
            deadline = data.get("deadline") or existing["deadline"]
            dl_dt = _parse_dt(deadline) or datetime.now()
            rem_mins = int(data.get("reminder_minutes_before", existing["reminder_minutes_before"]))
            rem_dt = dl_dt - timedelta(minutes=rem_mins)
            conn.execute(
                """
                UPDATE assignments
                SET title = ?, course_id = ?, description = ?, deadline = ?, priority = ?,
                    status = ?, reminder_minutes_before = ?, reminder_time = ?
                WHERE id = ? AND student_id = ?
                """,
                (
                    data.get("title", existing["title"]),
                    int(data.get("course_id", existing["course_id"])),
                    data.get("description", existing["description"]),
                    dl_dt.isoformat(timespec="minutes"),
                    data.get("priority", existing["priority"]),
                    data.get("status", existing["status"]),
                    rem_mins,
                    rem_dt.isoformat(timespec="minutes"),
                    aid,
                    sid,
                ),
            )
            conn.commit()
            evaluate_reminders(conn, sid)
            return 200, {"message": "Assignment updated."}
        if method == "DELETE":
            conn.execute("DELETE FROM assignments WHERE id = ? AND student_id = ?", (aid, sid))
            conn.commit()
            return 200, {"message": "Assignment deleted."}

    # ---- Tests & Exams ----
    if method == "GET" and path == "/api/exams":
        rows = [
            dict(r)
            for r in conn.execute(
                """
                SELECT e.*, c.name AS course_name, c.color AS course_color
                FROM exams_tests e
                JOIN courses c ON c.id = e.course_id
                WHERE e.student_id = ?
                ORDER BY e.exam_date ASC
                """,
                (sid,),
            ).fetchall()
        ]
        topics_lookup = {
            r["id"]: r["name"] for r in conn.execute("SELECT id, name FROM topics WHERE student_id = ?", (sid,)).fetchall()
        }
        now_date = datetime.now().date()
        for r in rows:
            try:
                tids = json.loads(r.get("topic_ids") or "[]")
            except json.JSONDecodeError:
                tids = []
            r["topic_ids"] = tids
            r["topic_names"] = [topics_lookup[t] for t in tids if t in topics_lookup]
            dt = _parse_dt(r["exam_date"])
            r["days_remaining"] = (dt.date() - now_date).days if dt else None
        return 200, {"exams": rows}

    if method == "POST" and path == "/api/exams":
        title = (data.get("title") or "").strip()
        course_id = data.get("course_id")
        exam_date = (data.get("exam_date") or "").strip()
        if not title or not course_id or not exam_date:
            return 400, {"error": "Exam/test name, subject, and date are required."}
        topic_ids = [int(x) for x in (data.get("topic_ids") or [])]
        cur = conn.execute(
            """
            INSERT INTO exams_tests (student_id, course_id, title, kind, exam_date, importance, topic_ids, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                sid,
                int(course_id),
                title,
                data.get("kind") or "exam",
                exam_date,
                data.get("importance") or "High",
                json.dumps(topic_ids),
                now_iso,
            ),
        )
        conn.commit()
        evaluate_reminders(conn, sid)
        generate_timetable(conn, sid, trigger_reason=f"Added {title}")
        return 201, {"id": cur.lastrowid}

    m_exam = re.match(r"^/api/exams/(\d+)$", path)
    if m_exam and method == "DELETE":
        eid = int(m_exam.group(1))
        conn.execute("DELETE FROM exams_tests WHERE id = ? AND student_id = ?", (eid, sid))
        conn.commit()
        generate_timetable(conn, sid, trigger_reason="Removed exam/test")
        return 200, {"message": "Exam/test deleted."}

    # ---- Timetable & Sessions ----
    if method == "GET" and path == "/api/timetable":
        tt = _latest_plan_payload(conn, sid)
        history = [
            dict(r)
            for r in conn.execute(
                "SELECT id, plan_type, generated_at, summary_explanation, trigger_reason FROM timetable_plans WHERE student_id = ? ORDER BY id DESC LIMIT 8",
                (sid,),
            ).fetchall()
        ]
        assignments = [
            dict(r)
            for r in conn.execute(
                "SELECT a.*, c.name AS course_name, c.color AS course_color FROM assignments a JOIN courses c ON c.id = a.course_id WHERE a.student_id = ? AND a.status != 'Completed'",
                (sid,),
            ).fetchall()
        ]
        exams = [
            dict(r)
            for r in conn.execute(
                "SELECT e.*, c.name AS course_name, c.color AS course_color FROM exams_tests e JOIN courses c ON c.id = e.course_id WHERE e.student_id = ?",
                (sid,),
            ).fetchall()
        ]
        return 200, {
            "plan": tt["plan"],
            "sessions": tt["sessions"],
            "history": history,
            "assignments": assignments,
            "exams": exams,
            "daily_study_minutes": student["daily_study_minutes"],
            "preferred_start_time": student["preferred_start_time"],
            "preferred_end_time": student["preferred_end_time"],
            "study_technique": student["study_technique"] if "study_technique" in student.keys() else "ai_recommended",
            "study_control_mode": student["study_control_mode"] if "study_control_mode" in student.keys() else "ai_assisted",
        }

    if method == "POST" and path == "/api/timetable/generate":
        force_type = data.get("plan_type")
        reason = data.get("reason") or "Manual timetable regeneration"
        result = generate_timetable(conn, sid, force_type=force_type, trigger_reason=reason)
        tt = _latest_plan_payload(conn, sid)
        return 200, {"generated": result, "plan": tt["plan"], "sessions": tt["sessions"]}

    m_sess = re.match(r"^/api/sessions/(\d+)/toggle$", path)
    if m_sess and method == "PUT":
        sess_id = int(m_sess.group(1))
        row = conn.execute("SELECT is_completed FROM study_sessions WHERE id = ? AND student_id = ?", (sess_id, sid)).fetchone()
        if not row:
            return 404, {"error": "Study session not found."}
        new_val = 0 if row["is_completed"] else 1
        conn.execute("UPDATE study_sessions SET is_completed = ? WHERE id = ?", (new_val, sess_id))
        conn.commit()
        return 200, {"is_completed": bool(new_val)}

    m_sess_prog = re.match(r"^/api/sessions/(\d+)/progress$", path)
    if m_sess_prog and method == "PUT":
        sess_id = int(m_sess_prog.group(1))
        secs = max(0, int(data.get("actual_seconds_spent") or 0))
        row = conn.execute("SELECT id FROM study_sessions WHERE id = ? AND student_id = ?", (sess_id, sid)).fetchone()
        if not row:
            return 404, {"error": "Study session not found."}
        conn.execute("UPDATE study_sessions SET actual_seconds_spent = ? WHERE id = ?", (secs, sess_id))
        conn.commit()
        return 200, {"actual_seconds_spent": secs}

    m_sess_accept = re.match(r"^/api/sessions/(\d+)/accept-technique$", path)
    if m_sess_accept and method == "PUT":
        sess_id = int(m_sess_accept.group(1))
        row = conn.execute(
            "SELECT id, recommended_technique FROM study_sessions WHERE id = ? AND student_id = ?",
            (sess_id, sid),
        ).fetchone()
        if not row:
            return 404, {"error": "Study session not found."}
        rec = (data.get("technique") or row["recommended_technique"] or "").strip()
        if not rec:
            return 400, {"error": "No recommended technique available for this session."}
        conn.execute("UPDATE study_sessions SET study_technique = ? WHERE id = ?", (rec, sess_id))
        conn.commit()
        return 200, {"study_technique": rec}

    m_sess_complete = re.match(r"^/api/sessions/(\d+)/complete$", path)
    if m_sess_complete and method == "POST":
        sess_id = int(m_sess_complete.group(1))
        row = conn.execute(
            """
            SELECT ss.*, t.name AS topic_name, c.name AS course_name
            FROM study_sessions ss
            LEFT JOIN topics t ON t.id = ss.topic_id
            LEFT JOIN courses c ON c.id = ss.course_id
            WHERE ss.id = ? AND ss.student_id = ?
            """,
            (sess_id, sid),
        ).fetchone()
        if not row:
            return 404, {"error": "Study session not found."}

        clarity = (data.get("clarity_feedback") or "completely_understood").strip()
        if clarity not in ("completely_understood", "partially_understood", "still_confused"):
            return 400, {"error": "Invalid concept clarity option."}
        secs = int(data.get("actual_seconds_spent") or (row["duration_minutes"] * 60))

        conn.execute(
            """
            UPDATE study_sessions
            SET is_completed = 1, clarity_feedback = ?, actual_seconds_spent = ?
            WHERE id = ?
            """,
            (clarity, secs, sess_id),
        )

        if (row["session_type"] or "study") == "study" and row["course_id"] is not None:
            conn.execute(
                """
                INSERT INTO topic_clarity_logs (
                    student_id, course_id, topic_id, session_id, study_technique,
                    clarity, duration_minutes, recorded_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    sid,
                    row["course_id"],
                    row["topic_id"],
                    sess_id,
                    row["study_technique"] or "",
                    clarity,
                    row["duration_minutes"],
                    now_iso,
                ),
            )
        conn.commit()

        adapted = None
        if (row["session_type"] or "study") == "study" and clarity in ("still_confused", "partially_understood"):
            tname = row["topic_name"] or row["course_name"] or "topic"
            adapted = generate_timetable(
                conn,
                sid,
                trigger_reason=f"Concept clarity feedback ({clarity.replace('_', ' ')}) for {tname}",
            )

        return 200, {
            "is_completed": True,
            "clarity_feedback": clarity,
            "timetable_updated": adapted is not None,
            "adapted": adapted,
        }

    # ---- Mock Quizzes (Option A & Option B) ----
    if method == "POST" and path == "/api/quizzes/generate":
        course_id = int(data.get("course_id") or 0)
        topic_ids = [int(x) for x in (data.get("topic_ids") or [])]
        difficulty = data.get("difficulty") or "Medium"
        num_q = int(data.get("num_questions") or 10)

        course = conn.execute("SELECT * FROM courses WHERE id = ? AND student_id = ?", (course_id, sid)).fetchone()
        if not course:
            return 404, {"error": "Subject not found."}
        if topic_ids:
            placeholders = ",".join("?" for _ in topic_ids)
            topics = [
                dict(r)
                for r in conn.execute(
                    f"SELECT * FROM topics WHERE course_id = ? AND student_id = ? AND id IN ({placeholders})",
                    [course_id, sid, *topic_ids],
                ).fetchall()
            ]
        else:
            topics = [dict(r) for r in conn.execute("SELECT * FROM topics WHERE course_id = ? AND student_id = ?", (course_id, sid)).fetchall()]
        if not topics:
            return 400, {"error": "Please add at least one topic to this subject before creating a quiz."}

        questions = generate_ai_quiz_questions(course["name"], topics, difficulty, num_q)
        return 200, {
            "course": dict(course),
            "difficulty": difficulty,
            "source": "ai",
            "title": f"{course['name']} AI Mock Quiz ({difficulty})",
            "questions": questions,
        }

    if method == "POST" and path == "/api/quizzes/parse-custom":
        course_id = int(data.get("course_id") or 0)
        raw_text = data.get("raw_text") or ""
        default_topic_id = data.get("default_topic_id")
        course = conn.execute("SELECT * FROM courses WHERE id = ? AND student_id = ?", (course_id, sid)).fetchone()
        if not course:
            return 404, {"error": "Subject not found."}
        topics = [dict(r) for r in conn.execute("SELECT * FROM topics WHERE course_id = ? AND student_id = ?", (course_id, sid)).fetchall()]
        questions = parse_custom_quiz_text(raw_text, topics, int(default_topic_id) if default_topic_id else None)
        if not questions:
            return 400, {"error": "Could not parse any questions. Check the format or add questions manually."}
        return 200, {
            "course": dict(course),
            "difficulty": data.get("difficulty") or "Custom",
            "source": "custom",
            "title": data.get("title") or f"{course['name']} Custom Quiz",
            "questions": questions,
        }

    if method == "POST" and path == "/api/quizzes/submit":
        course_id = int(data.get("course_id") or 0)
        title = (data.get("title") or "Mock Quiz").strip()
        source = data.get("source") or "ai"
        difficulty = data.get("difficulty") or "Medium"
        questions = data.get("questions") or []
        answers = data.get("answers") or []

        if not questions:
            return 400, {"error": "Quiz has no questions."}
        course = conn.execute("SELECT * FROM courses WHERE id = ? AND student_id = ?", (course_id, sid)).fetchone()
        if not course:
            return 404, {"error": "Subject not found."}

        # Snapshot prior topic scores to detect improvements
        prior_latest: Dict[int, float] = {}
        for r in conn.execute(
            "SELECT topic_id, score_pct FROM topic_scores WHERE student_id = ? ORDER BY recorded_at ASC, id ASC",
            (sid,),
        ).fetchall():
            prior_latest[r["topic_id"]] = r["score_pct"]

        total_q = len(questions)
        correct_total = 0
        per_topic: Dict[Optional[int], dict] = {}
        evaluated_questions = []

        for idx, q in enumerate(questions):
            s_ans = answers[idx] if idx < len(answers) else None
            c_idx = int(q.get("correct_index", 0))
            is_right = s_ans is not None and int(s_ans) == c_idx
            if is_right:
                correct_total += 1
            tid = q.get("topic_id")
            tname = q.get("topic_name") or "General"
            bucket = per_topic.setdefault(tid, {"topic_id": tid, "topic_name": tname, "correct": 0, "total": 0})
            bucket["total"] += 1
            if is_right:
                bucket["correct"] += 1
            evaluated_questions.append(
                {
                    "topic_id": tid,
                    "topic_name": tname,
                    "question_text": q["question_text"],
                    "options": q["options"],
                    "correct_index": c_idx,
                    "student_index": int(s_ans) if s_ans is not None else None,
                    "is_correct": is_right,
                    "explanation": q.get("explanation") or "",
                }
            )

        pct = round((correct_total / total_q) * 100.0, 1)
        q_cur = conn.execute(
            """
            INSERT INTO quizzes (student_id, course_id, title, source, difficulty, total_questions, score, percentage, completed_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (sid, course_id, title, source, difficulty, total_q, correct_total, pct, now_iso),
        )
        quiz_id = q_cur.lastrowid

        for eq in evaluated_questions:
            conn.execute(
                """
                INSERT INTO quiz_questions (quiz_id, topic_id, question_text, options, correct_index, student_index, is_correct, explanation)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    quiz_id,
                    eq["topic_id"],
                    eq["question_text"],
                    json.dumps(eq["options"]),
                    eq["correct_index"],
                    eq["student_index"],
                    1 if eq["is_correct"] else 0,
                    eq["explanation"],
                ),
            )

        topic_breakdown = []
        strong_areas = []
        weak_areas = []
        for tid, stats in per_topic.items():
            tpct = round((stats["correct"] / stats["total"]) * 100.0, 1)
            if tid is not None:
                conn.execute(
                    """
                    INSERT INTO topic_scores (student_id, course_id, topic_id, quiz_id, score_pct, correct_count, total_count, recorded_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (sid, course_id, tid, quiz_id, tpct, stats["correct"], stats["total"], now_iso),
                )
                prev = prior_latest.get(tid)
                if prev is not None and (tpct - prev) >= 10.0:
                    delta = int(round(tpct - prev))
                    conn.execute(
                        """
                        INSERT INTO notifications (student_id, kind, title, message, link_page, is_read, created_at, dedup_key)
                        VALUES (?, 'insight', 'Topic Improvement Detected', ?, 'progress', 0, ?, ?)
                        """,
                        (
                            sid,
                            f"You have improved by {delta}% in {stats['topic_name']} ({int(round(prev))}% -> {int(round(tpct))}%).",
                            now_iso,
                            f"improve-{quiz_id}-{tid}",
                        ),
                    )
            entry = {
                "topic_id": tid,
                "topic_name": stats["topic_name"],
                "correct": stats["correct"],
                "total": stats["total"],
                "percentage": tpct,
            }
            topic_breakdown.append(entry)
            if tpct >= 75.0:
                strong_areas.append(entry)
            elif tpct < 65.0:
                weak_areas.append(entry)

        conn.commit()
        # Automatically adapt timetable after every quiz!
        adapted = generate_timetable(conn, sid, force_type="adaptive", trigger_reason=f"Completed {title} ({pct}%)")
        analysis = analyze_student_performance(conn, sid)

        return 201, {
            "quiz_id": quiz_id,
            "title": title,
            "course_name": course["name"],
            "score": correct_total,
            "total_questions": total_q,
            "percentage": pct,
            "topic_breakdown": topic_breakdown,
            "strong_areas": strong_areas,
            "weak_areas": weak_areas,
            "questions": evaluated_questions,
            "timetable_update": adapted,
            "analysis": analysis,
        }

    if method == "GET" and path == "/api/quizzes":
        rows = [
            dict(r)
            for r in conn.execute(
                """
                SELECT q.*, c.name AS course_name, c.color AS course_color
                FROM quizzes q
                JOIN courses c ON c.id = q.course_id
                WHERE q.student_id = ?
                ORDER BY q.completed_at DESC, q.id DESC
                """,
                (sid,),
            ).fetchall()
        ]
        return 200, {"quizzes": rows}

    m_quiz = re.match(r"^/api/quizzes/(\d+)$", path)
    if m_quiz and method == "GET":
        qid = int(m_quiz.group(1))
        quiz = conn.execute(
            "SELECT q.*, c.name AS course_name FROM quizzes q JOIN courses c ON c.id = q.course_id WHERE q.id = ? AND q.student_id = ?",
            (qid, sid),
        ).fetchone()
        if not quiz:
            return 404, {"error": "Quiz not found."}
        questions = [
            dict(r)
            for r in conn.execute(
                """
                SELECT qq.*, t.name AS topic_name
                FROM quiz_questions qq
                LEFT JOIN topics t ON t.id = qq.topic_id
                WHERE qq.quiz_id = ?
                ORDER BY qq.id
                """,
                (qid,),
            ).fetchall()
        ]
        for q in questions:
            q["options"] = json.loads(q["options"])
            q["is_correct"] = bool(q["is_correct"])
        tscores = [
            dict(r)
            for r in conn.execute(
                "SELECT ts.*, t.name AS topic_name FROM topic_scores ts JOIN topics t ON t.id = ts.topic_id WHERE ts.quiz_id = ?",
                (qid,),
            ).fetchall()
        ]
        return 200, {"quiz": dict(quiz), "questions": questions, "topic_scores": tscores}

    # ---- Progress & Analytics ----
    if method == "GET" and path == "/api/progress":
        analysis = analyze_student_performance(conn, sid)
        quizzes = [
            dict(r)
            for r in conn.execute(
                "SELECT q.*, c.name AS course_name FROM quizzes q JOIN courses c ON c.id = q.course_id WHERE q.student_id = ? ORDER BY q.completed_at DESC",
                (sid,),
            ).fetchall()
        ]
        return 200, {"analysis": analysis, "quizzes": quizzes}

    # ---- Notifications ----
    if method == "GET" and path == "/api/notifications":
        return 200, _notifications_payload(conn, sid)

    if method == "POST" and path == "/api/notifications/read":
        nid = data.get("id")
        if nid:
            conn.execute("UPDATE notifications SET is_read = 1 WHERE id = ? AND student_id = ?", (int(nid), sid))
        else:
            conn.execute("UPDATE notifications SET is_read = 1 WHERE student_id = ?", (sid,))
        conn.commit()
        return 200, {"message": "Notifications marked as read."}

    return 404, {"error": f"Unknown API route: {method} {path}"}
