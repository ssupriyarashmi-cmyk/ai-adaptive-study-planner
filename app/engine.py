"""AI Performance Analysis, Weakness Detection, and Adaptive Timetable Engine."""

import json
import math
import sqlite3
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Tuple


IMPORTANCE_WEIGHT = {
    "Critical": 1.45,
    "High": 1.25,
    "Medium": 1.0,
    "Low": 0.85,
}

TECHNIQUE_SPECS = {
    "pomodoro": {
        "label": "Pomodoro",
        "study_min": 25,
        "short_break": 5,
        "long_break": 15,
        "long_after": 4,
    },
    "extended_pomodoro": {
        "label": "Extended Pomodoro",
        "study_min": 50,
        "short_break": 10,
        "long_break": 20,
        "long_after": 3,
    },
    "deep_work": {
        "label": "Deep Work",
        "study_min": 50,
        "short_break": 10,
        "long_break": 15,
        "long_after": 2,
    },
    "active_recall": {
        "label": "Active Recall",
        "study_min": 30,
        "short_break": 5,
        "long_break": 15,
        "long_after": 4,
    },
    "spaced_repetition": {
        "label": "Spaced Repetition",
        "study_min": 25,
        "short_break": 5,
        "long_break": 15,
        "long_after": 4,
    },
}


def recommend_technique_for_topic(topic_analysis: dict, daily_minutes: int = 180) -> dict:
    """Select an appropriate study technique and block sizing for a specific topic."""
    score = topic_analysis.get("latest_score")
    weighted = topic_analysis.get("weighted_score")
    clarity = topic_analysis.get("latest_clarity") or ""
    trend = topic_analysis.get("trend") or "Untested"
    ex = topic_analysis.get("upcoming_exam")

    eff = weighted if weighted is not None else score
    short_budget = daily_minutes < 90

    if clarity == "still_confused" or (eff is not None and eff < 55.0):
        return {
            "label": "Concept Learning + Active Recall",
            "study_min": 25 if short_budget else 35,
            "short_break": 5,
            "long_break": 15,
            "long_after": 3,
            "reason": "Low quiz performance or unresolved confusion; combine conceptual review with self-testing.",
        }

    if clarity == "partially_understood" or (eff is not None and eff < 75.0) or trend in ("Needs Attention", "Consistently Weak", "Declining"):
        return {
            "label": "Focused Study + Practice",
            "study_min": 30 if short_budget else 45,
            "short_break": 5 if short_budget else 10,
            "long_break": 15,
            "long_after": 3,
            "reason": "Developing mastery; sustained problem-solving blocks build confidence and accuracy.",
        }

    if eff is not None and eff >= 85.0 and clarity != "still_confused":
        return {
            "label": "Spaced Revision",
            "study_min": 25,
            "short_break": 5,
            "long_break": 15,
            "long_after": 4,
            "reason": "High topic mastery; periodic spaced revision maintains long-term retention efficiently.",
        }

    if eff is not None and eff >= 75.0:
        return {
            "label": "Active Recall",
            "study_min": 30,
            "short_break": 5,
            "long_break": 15,
            "long_after": 4,
            "reason": "Strong foundation; retrieval practice sharpens exam recall speed.",
        }

    if ex and ex.get("days_left", 99) <= 7:
        return {
            "label": "Concept Learning + Active Recall",
            "study_min": 35,
            "short_break": 5,
            "long_break": 15,
            "long_after": 3,
            "reason": f"Upcoming {ex.get('exam_title', 'test')} in {ex['days_left']} days; build concepts and self-test.",
        }

    return {
        "label": "Deep Work",
        "study_min": 45,
        "short_break": 10,
        "long_break": 15,
        "long_after": 2,
        "reason": "Baseline topic exploration with focused uninterrupted study blocks.",
    }


def _parse_dt(val: str) -> Optional[datetime]:
    """Parse an ISO date or datetime string safely."""
    if not val:
        return None
    for fmt in ("%Y-%m-%dT%H:%M:%S", "%Y-%m-%dT%H:%M", "%Y-%m-%d %H:%M:%S", "%Y-%m-%d"):
        try:
            return datetime.strptime(val[:19], fmt)
        except ValueError:
            continue
    try:
        return datetime.fromisoformat(val)
    except ValueError:
        return None


def _minutes_to_hhmm(total_minutes: int) -> str:
    """Convert minutes from midnight to 24h HH:MM string (wrapping at 24h)."""
    total_minutes = total_minutes % (24 * 60)
    return f"{total_minutes // 60:02d}:{total_minutes % 60:02d}"


def _hhmm_to_minutes(hhmm: str) -> int:
    """Parse HH:MM into minutes from midnight."""
    try:
        parts = hhmm.strip().split(":")
        return int(parts[0]) * 60 + int(parts[1])
    except (ValueError, IndexError):
        return 18 * 60


def analyze_student_performance(conn: sqlite3.Connection, student_id: int) -> dict:
    """Analyze multi-quiz topic scores, trends, weak/strong topics, and AI insights."""
    now = datetime.now()

    courses = [
        dict(r)
        for r in conn.execute("SELECT * FROM courses WHERE student_id = ? ORDER BY id", (student_id,)).fetchall()
    ]
    topics = [
        dict(r)
        for r in conn.execute("SELECT * FROM topics WHERE student_id = ? ORDER BY id", (student_id,)).fetchall()
    ]
    exams = [
        dict(r)
        for r in conn.execute("SELECT * FROM exams_tests WHERE student_id = ? ORDER BY exam_date", (student_id,)).fetchall()
    ]
    assignments = [
        dict(r)
        for r in conn.execute("SELECT * FROM assignments WHERE student_id = ? ORDER BY deadline", (student_id,)).fetchall()
    ]
    quizzes = [
        dict(r)
        for r in conn.execute("SELECT * FROM quizzes WHERE student_id = ? ORDER BY completed_at ASC", (student_id,)).fetchall()
    ]
    score_rows = [
        dict(r)
        for r in conn.execute(
            """
            SELECT ts.*, q.title AS quiz_title
            FROM topic_scores ts
            JOIN quizzes q ON q.id = ts.quiz_id
            WHERE ts.student_id = ?
            ORDER BY ts.recorded_at ASC, ts.id ASC
            """,
            (student_id,),
        ).fetchall()
    ]

    scores_by_topic: Dict[int, List[dict]] = {}
    for row in score_rows:
        scores_by_topic.setdefault(row["topic_id"], []).append(row)

    clarity_rows = [
        dict(r)
        for r in conn.execute(
            "SELECT * FROM topic_clarity_logs WHERE student_id = ? ORDER BY recorded_at ASC, id ASC",
            (student_id,),
        ).fetchall()
    ]
    clarity_by_topic: Dict[int, List[dict]] = {}
    for cr in clarity_rows:
        if cr.get("topic_id") is not None:
            clarity_by_topic.setdefault(cr["topic_id"], []).append(cr)

    course_by_id = {c["id"]: c for c in courses}

    # Build upcoming exam & assignment lookup per course and topic
    topic_exam_info: Dict[int, dict] = {}
    course_upcoming_tests: Dict[int, int] = {c["id"]: 0 for c in courses}
    for ex in exams:
        ex_dt = _parse_dt(ex["exam_date"])
        if not ex_dt:
            continue
        days_left = (ex_dt.date() - now.date()).days
        if days_left < 0:
            continue
        course_upcoming_tests[ex["course_id"]] = course_upcoming_tests.get(ex["course_id"], 0) + 1
        try:
            tids = json.loads(ex["topic_ids"] or "[]")
        except json.JSONDecodeError:
            tids = []
        # If no specific topics tagged, apply to all topics of that course
        if not tids:
            tids = [t["id"] for t in topics if t["course_id"] == ex["course_id"]]
        for tid in tids:
            prev = topic_exam_info.get(tid)
            if prev is None or days_left < prev["days_left"]:
                topic_exam_info[tid] = {
                    "exam_title": ex["title"],
                    "days_left": days_left,
                    "importance": ex["importance"],
                    "kind": ex["kind"],
                }

    course_assignment_urgency: Dict[int, float] = {c["id"]: 0.0 for c in courses}
    for asg in assignments:
        if asg["status"] == "Completed":
            continue
        dl_dt = _parse_dt(asg["deadline"])
        if not dl_dt:
            continue
        days_left = (dl_dt.date() - now.date()).days
        if days_left <= 2:
            course_assignment_urgency[asg["course_id"]] = course_assignment_urgency.get(asg["course_id"], 0) + 18.0
        elif days_left <= 5:
            course_assignment_urgency[asg["course_id"]] = course_assignment_urgency.get(asg["course_id"], 0) + 10.0
        elif days_left <= 10:
            course_assignment_urgency[asg["course_id"]] = course_assignment_urgency.get(asg["course_id"], 0) + 4.0

    topic_analyses: List[dict] = []
    for t in topics:
        tid = t["id"]
        cid = t["course_id"]
        course = course_by_id.get(cid, {"name": "Course", "color": "#6366F1", "importance": "Medium"})
        hist = scores_by_topic.get(tid, [])
        pcts = [round(h["score_pct"], 1) for h in hist]

        if pcts:
            latest = pcts[-1]
            avg = round(sum(pcts) / len(pcts), 1)
            # Recency-weighted score (newest quiz weighs most)
            weights = [1.0 + 0.45 * idx for idx in range(len(pcts))]
            weighted = round(sum(p * w for p, w in zip(pcts, weights)) / sum(weights), 1)
        else:
            latest = None
            avg = None
            weighted = None

        # Multi-quiz trend detection
        if len(pcts) >= 2:
            delta_last = round(pcts[-1] - pcts[-2], 1)
            delta_total = round(pcts[-1] - pcts[0], 1)
            if delta_last >= 5.0 and delta_total >= 5.0:
                if pcts[-1] >= 85.0:
                    trend = "Mastered"
                else:
                    trend = "Improving"
            elif delta_last <= -5.0 or delta_total <= -8.0:
                trend = "Declining"
            elif weighted is not None and weighted < 65.0:
                trend = "Consistently Weak"
            elif pcts[-1] >= 80.0 and avg >= 75.0:
                trend = "Mastered"
            else:
                trend = "Stable"
        elif len(pcts) == 1:
            delta_last = 0.0
            delta_total = 0.0
            if pcts[0] >= 80.0:
                trend = "Mastered"
            elif pcts[0] < 65.0:
                trend = "Needs Attention"
            else:
                trend = "Stable"
        else:
            delta_last = 0.0
            delta_total = 0.0
            trend = "Untested"

        status = "Untested"
        if latest is not None:
            if latest >= 80.0 and trend != "Declining":
                status = "Strong"
            elif weighted < 65.0 or trend in ("Consistently Weak", "Declining", "Needs Attention"):
                status = "Weak"
            elif latest < 75.0:
                status = "Developing"
            else:
                status = "Strong"

        # 7-Factor Priority Calculation
        base_score = weighted if weighted is not None else 68.0
        weakness_factor = max(8.0, 105.0 - base_score)

        trend_multiplier = 1.0
        if trend == "Consistently Weak":
            trend_multiplier = 1.32
        elif trend == "Declining":
            trend_multiplier = 1.35
        elif trend == "Needs Attention":
            trend_multiplier = 1.22
        elif trend == "Improving":
            # Slightly moderate priority as student improves, especially once >= 70%
            trend_multiplier = 0.90 if (latest or 0) >= 70.0 else 1.08
        elif trend == "Mastered":
            trend_multiplier = 0.45
        elif trend == "Untested":
            trend_multiplier = 0.95

        ex_info = topic_exam_info.get(tid)
        exam_urgency = 0.0
        test_importance_mult = 1.0
        if ex_info:
            d = ex_info["days_left"]
            test_importance_mult = IMPORTANCE_WEIGHT.get(ex_info["importance"], 1.0)
            if d <= 2:
                exam_urgency = 42.0
            elif d <= 5:
                exam_urgency = 30.0
            elif d <= 8:
                exam_urgency = 22.0
            elif d <= 14:
                exam_urgency = 12.0
            else:
                exam_urgency = 5.0

        asg_urgency = course_assignment_urgency.get(cid, 0.0) * 0.45
        course_imp_mult = IMPORTANCE_WEIGHT.get(course.get("importance", "Medium"), 1.0)

        clarity_hist = clarity_by_topic.get(tid, [])
        latest_clarity = clarity_hist[-1]["clarity"] if clarity_hist else ""
        clarity_mult = 1.0
        if latest_clarity == "still_confused":
            clarity_mult = 1.25
        elif latest_clarity == "partially_understood":
            clarity_mult = 1.10
        elif latest_clarity == "completely_understood":
            clarity_mult = 0.92

        priority_score = round(
            (weakness_factor * trend_multiplier * clarity_mult + exam_urgency * test_importance_mult + asg_urgency) * course_imp_mult,
            2,
        )

        ta_item = {
            "topic_id": tid,
            "course_id": cid,
            "course_name": course["name"],
            "course_color": course.get("color", "#6366F1"),
            "topic_name": t["name"],
            "history": [
                {"quiz_id": h["quiz_id"], "quiz_title": h["quiz_title"], "score_pct": round(h["score_pct"], 1), "recorded_at": h["recorded_at"]}
                for h in hist
            ],
            "scores": pcts,
            "latest_score": latest,
            "average_score": avg,
            "weighted_score": weighted,
            "delta_last": delta_last,
            "delta_total": delta_total,
            "trend": trend,
            "status": status,
            "latest_clarity": latest_clarity,
            "clarity_count": len(clarity_hist),
            "priority_score": priority_score,
            "upcoming_exam": ex_info,
        }
        rec_tech = recommend_technique_for_topic(ta_item)
        ta_item["recommended_technique"] = rec_tech["label"]
        ta_item["technique_reason"] = rec_tech["reason"]
        topic_analyses.append(ta_item)

    # Course summaries
    course_summaries: List[dict] = []
    for c in courses:
        cid = c["id"]
        ctopics = [ta for ta in topic_analyses if ta["course_id"] == cid]
        tested = [ta["latest_score"] for ta in ctopics if ta["latest_score"] is not None]
        avg_perf = round(sum(tested) / len(tested), 1) if tested else None
        weak_cnt = sum(1 for ta in ctopics if ta["status"] == "Weak")
        mastered_cnt = sum(1 for ta in ctopics if ta["trend"] == "Mastered" or (ta["latest_score"] or 0) >= 80)
        progress_pct = round((mastered_cnt / len(ctopics)) * 100) if ctopics else 0

        course_summaries.append(
            {
                "id": cid,
                "name": c["name"],
                "color": c.get("color", "#6366F1"),
                "icon": c.get("icon", "book"),
                "importance": c.get("importance", "Medium"),
                "average_performance": avg_perf,
                "upcoming_tests": course_upcoming_tests.get(cid, 0),
                "weak_topics_count": weak_cnt,
                "topics_count": len(ctopics),
                "mastered_count": mastered_cnt,
                "progress_pct": progress_pct,
                "topics": ctopics,
            }
        )

    # Overall summary stats
    all_quiz_pcts = [q["percentage"] for q in quizzes]
    avg_quiz_score = round(sum(all_quiz_pcts) / len(all_quiz_pcts), 1) if all_quiz_pcts else 0.0
    topics_mastered = sum(1 for ta in topic_analyses if ta["trend"] == "Mastered" or (ta["latest_score"] or 0) >= 80)
    weak_topics = [ta for ta in topic_analyses if ta["status"] == "Weak"]
    improving_topics = [ta for ta in topic_analyses if ta["trend"] == "Improving"]
    stable_topics = [ta for ta in topic_analyses if ta["trend"] in ("Stable", "Mastered")]
    needs_attention_topics = [
        ta for ta in topic_analyses if ta["trend"] in ("Consistently Weak", "Declining", "Needs Attention") or ta["status"] == "Weak"
    ]

    # Build AI Insights
    insights: List[dict] = []
    # Highlight improving weak/recovering topics
    for ta in sorted(improving_topics, key=lambda x: x["delta_total"], reverse=True)[:2]:
        chain = " -> ".join(f"{int(round(s))}%" for s in ta["scores"][-4:])
        if (ta["latest_score"] or 0) < 78.0:
            rec = (
                f"Continue practicing {ta['topic_name']}, but reduce its study priority slightly "
                f"as your performance is steadily improving."
            )
        else:
            rec = f"Great momentum in {ta['topic_name']}! Shift focus toward remaining weak topics while keeping brief revision."
        insights.append(
            {
                "severity": "improving",
                "course_name": ta["course_name"],
                "topic_name": ta["topic_name"],
                "headline": f"{ta['topic_name']} is improving ({chain})",
                "scores_chain": chain,
                "recommendation": rec,
            }
        )

    # Highlight consistently weak / declining / urgent exam topics
    urgent_weak = sorted(
        [ta for ta in topic_analyses if ta["status"] == "Weak" and ta["trend"] != "Improving"],
        key=lambda x: x["priority_score"],
        reverse=True,
    )
    for ta in urgent_weak[:3]:
        chain = " -> ".join(f"{int(round(s))}%" for s in ta["scores"][-4:]) if ta["scores"] else "No quiz yet"
        ex_note = ""
        if ta["upcoming_exam"]:
            ex_note = f" Your {ta['upcoming_exam']['exam_title']} is in {ta['upcoming_exam']['days_left']} days."
        insights.append(
            {
                "severity": "warning",
                "course_name": ta["course_name"],
                "topic_name": ta["topic_name"],
                "headline": f"{ta['topic_name']} needs more attention ({chain})",
                "scores_chain": chain,
                "recommendation": (
                    f"Spend more dedicated study time on {ta['topic_name']} ({ta['course_name']}).{ex_note} "
                    f"The adaptive timetable has boosted this topic's daily allocation."
                ),
            }
        )

    # Highlight strong courses
    strong_courses = [cs for cs in course_summaries if (cs["average_performance"] or 0) >= 82.0]
    if strong_courses:
        top_c = max(strong_courses, key=lambda x: x["average_performance"])
        insights.append(
            {
                "severity": "positive",
                "course_name": top_c["name"],
                "topic_name": "Overall",
                "headline": f"Strong performance in {top_c['name']} ({top_c['average_performance']}% avg)",
                "scores_chain": f"{top_c['average_performance']}%",
                "recommendation": (
                    f"You performed consistently well in {top_c['name']}. Time from {top_c['name']} "
                    f"can safely be rebalanced to support weaker topics."
                ),
            }
        )

    return {
        "overall": {
            "average_quiz_score": avg_quiz_score,
            "quizzes_completed": len(quizzes),
            "topics_mastered": topics_mastered,
            "weak_topics_remaining": len(weak_topics),
            "total_topics": len(topic_analyses),
        },
        "courses": course_summaries,
        "topics": topic_analyses,
        "groups": {
            "improving": improving_topics,
            "stable": stable_topics,
            "needs_attention": needs_attention_topics,
        },
        "weak_courses": [cs for cs in course_summaries if cs["average_performance"] is not None and cs["average_performance"] < 68.0],
        "insights": insights,
    }


def _allocate_minutes(weights: List[float], total_minutes: int, min_block: int = 20) -> List[int]:
    """Allocate integer minutes (in 5-min increments) summing strictly to total_minutes."""
    if not weights or total_minutes <= 0:
        return [0] * len(weights)
    step = 5
    units = total_minutes // step
    remainder_single = total_minutes % step

    w_sum = sum(max(0.01, w) for w in weights)
    raw_units = [(max(0.01, w) / w_sum) * units for w in weights]
    floored = [int(math.floor(u)) for u in raw_units]
    leftover = units - sum(floored)

    remainders = sorted(range(len(weights)), key=lambda i: raw_units[i] - floored[i], reverse=True)
    for idx in remainders[:leftover]:
        floored[idx] += 1

    # Ensure each selected slot gets at least min_block if total allows
    min_units = max(1, min_block // step)
    if units >= len(weights) * min_units:
        for i in range(len(floored)):
            while floored[i] < min_units:
                donor = max(range(len(floored)), key=lambda j: floored[j])
                if floored[donor] <= min_units:
                    break
                floored[donor] -= 1
                floored[i] += 1

    mins = [u * step for u in floored]
    if remainder_single and mins:
        mins[0] += remainder_single
    return mins


def _resolve_topic_technique(
    ta: dict,
    pref_key: str,
    control_mode: str,
    daily_minutes: int,
) -> dict:
    """Resolve effective study technique + break cadence under the 3 control modes."""
    ai_rec = recommend_technique_for_topic(ta, daily_minutes=daily_minutes)
    pref_key = (pref_key or "ai_recommended").lower()
    control_mode = (control_mode or "ai_assisted").lower()

    if control_mode == "fully_adaptive" or pref_key == "ai_recommended":
        return {
            "study_technique": ai_rec["label"],
            "recommended_technique": ai_rec["label"],
            "technique_reason": ai_rec["reason"],
            "study_min": ai_rec["study_min"],
            "short_break": ai_rec["short_break"],
            "long_break": ai_rec["long_break"],
            "long_after": ai_rec["long_after"],
        }

    spec = TECHNIQUE_SPECS.get(pref_key, TECHNIQUE_SPECS["pomodoro"])
    if control_mode == "student_controlled":
        return {
            "study_technique": spec["label"],
            "recommended_technique": ai_rec["label"],
            "technique_reason": f"Student-controlled {spec['label']}. (AI note: {ai_rec['reason']})",
            "study_min": spec["study_min"],
            "short_break": spec["short_break"],
            "long_break": spec["long_break"],
            "long_after": spec["long_after"],
        }

    # ai_assisted (default): respect student's chosen technique, surface AI suggestion per topic
    return {
        "study_technique": spec["label"],
        "recommended_technique": ai_rec["label"],
        "technique_reason": (
            f"Using {spec['label']}. AI recommends {ai_rec['label']}: {ai_rec['reason']}"
            if ai_rec["label"].lower() != spec["label"].lower()
            else f"{spec['label']} matches AI recommendation: {ai_rec['reason']}"
        ),
        "study_min": spec["study_min"],
        "short_break": spec["short_break"],
        "long_break": spec["long_break"],
        "long_after": spec["long_after"],
    }


def generate_timetable(
    conn: sqlite3.Connection,
    student_id: int,
    force_type: Optional[str] = None,
    trigger_reason: str = "Automatic schedule update",
) -> dict:
    """Generate a 7-day initial or adaptive study timetable with study techniques & breaks."""
    student = conn.execute("SELECT * FROM students WHERE id = ?", (student_id,)).fetchone()
    if not student:
        raise ValueError("Student not found")

    daily_minutes = max(20, min(720, int(student["daily_study_minutes"] or 180)))
    start_mins = _hhmm_to_minutes(student["preferred_start_time"] or "18:00")
    end_str = (student["preferred_end_time"] or "").strip()
    if end_str:
        end_mins = _hhmm_to_minutes(end_str)
        raw_win = (end_mins - start_mins) % (24 * 60)
        window_minutes = raw_win if raw_win >= 20 else daily_minutes + 60
    else:
        window_minutes = daily_minutes + 60

    pref_tech = student["study_technique"] if "study_technique" in student.keys() else "ai_recommended"
    control_mode = student["study_control_mode"] if "study_control_mode" in student.keys() else "ai_assisted"

    analysis = analyze_student_performance(conn, student_id)
    topics = analysis["topics"]
    courses = analysis["courses"]
    quiz_count = analysis["overall"]["quizzes_completed"]

    plan_type = force_type if force_type in ("initial", "adaptive") else ("adaptive" if quiz_count > 0 else "initial")

    # Fetch previous plan's Day 0 study totals (excluding breaks) and completed Day 0 sessions
    prev_plan = conn.execute(
        "SELECT * FROM timetable_plans WHERE student_id = ? ORDER BY id DESC LIMIT 1", (student_id,)
    ).fetchone()
    prev_course_mins: Dict[str, int] = {}
    prev_topic_mins: Dict[str, int] = {}
    preserved_day0: List[dict] = []
    today_str = datetime.now().strftime("%Y-%m-%d")

    if prev_plan:
        prev_day0 = conn.execute(
            """
            SELECT ss.*, c.name AS course_name, t.name AS topic_name
            FROM study_sessions ss
            LEFT JOIN courses c ON c.id = ss.course_id
            LEFT JOIN topics t ON t.id = ss.topic_id
            WHERE ss.plan_id = ? AND ss.day_index = 0
            ORDER BY ss.start_time ASC, ss.id ASC
            """,
            (prev_plan["id"],),
        ).fetchall()
        for row in prev_day0:
            stype = row["session_type"] if "session_type" in row.keys() else "study"
            if stype == "study" and row["course_name"]:
                prev_course_mins[row["course_name"]] = prev_course_mins.get(row["course_name"], 0) + row["duration_minutes"]
                if row["topic_name"]:
                    prev_topic_mins[row["topic_name"]] = prev_topic_mins.get(row["topic_name"], 0) + row["duration_minutes"]
            if row["session_date"] == today_str and row["is_completed"]:
                preserved_day0.append(dict(row))

    now = datetime.now()
    today = now.date()

    if not topics and not courses:
        cur = conn.execute(
            """
            INSERT INTO timetable_plans (student_id, plan_type, generated_at, summary_explanation, diff_json, trigger_reason)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                student_id,
                plan_type,
                now.isoformat(timespec="seconds"),
                "Add subjects and topics on the Courses page to generate your study sessions.",
                json.dumps({"course_diffs": [], "topic_diffs": []}),
                trigger_reason,
            ),
        )
        conn.commit()
        return {"plan_id": cur.lastrowid, "plan_type": plan_type, "sessions": [], "diff": {"course_diffs": [], "topic_diffs": []}}

    if not topics:
        topics = [
            {
                "topic_id": None,
                "course_id": c["id"],
                "course_name": c["name"],
                "topic_name": f"{c['name']} Core Study",
                "priority_score": 60.0 * IMPORTANCE_WEIGHT.get(c["importance"], 1.0),
                "latest_score": None,
                "trend": "Untested",
                "status": "Untested",
                "latest_clarity": "",
                "upcoming_exam": None,
            }
            for c in courses
        ]

    def slot_weight(ta: dict) -> float:
        if plan_type == "initial":
            ex = ta.get("upcoming_exam")
            ex_boost = 1.35 if (ex and ex["days_left"] <= 7) else (1.15 if ex else 1.0)
            return 50.0 * ex_boost
        base = ta["priority_score"]
        if ta["status"] == "Weak":
            return base * 1.15
        return base

    max_topics_per_day = min(4, max(2, daily_minutes // 45), len(topics))
    if daily_minutes < 60:
        max_topics_per_day = 1

    ranked_topics = sorted(topics, key=slot_weight, reverse=True)

    sessions_to_insert: List[dict] = []
    day0_course_mins: Dict[str, int] = {}
    day0_topic_mins: Dict[str, int] = {}

    for day_idx in range(7):
        session_date = (today + timedelta(days=day_idx)).strftime("%Y-%m-%d")

        if plan_type == "initial":
            by_course: Dict[int, List[dict]] = {}
            for t in ranked_topics:
                by_course.setdefault(t["course_id"], []).append(t)
            course_keys = list(by_course.keys())
            picked: List[dict] = []
            for s_i in range(max_topics_per_day):
                ck = course_keys[(day_idx + s_i) % len(course_keys)]
                ctopics = by_course[ck]
                picked.append(ctopics[(day_idx // max(1, len(course_keys))) % len(ctopics)])
        else:
            top_anchor_count = min(2, len(ranked_topics))
            anchors = ranked_topics[:top_anchor_count]
            rest = ranked_topics[top_anchor_count:]
            picked = list(anchors)
            needed = max_topics_per_day - len(picked)
            if needed > 0 and rest:
                offset = (day_idx * needed) % len(rest)
                for k in range(needed):
                    picked.append(rest[(offset + k) % len(rest)])

        # Preserve completed Day 0 sessions if any exist today
        day_preserved = preserved_day0 if day_idx == 0 else []
        completed_study_mins = sum(
            p["duration_minutes"] for p in day_preserved if (p.get("session_type") or "study") == "study"
        )
        completed_elapsed_mins = sum(p["duration_minutes"] for p in day_preserved)

        cursor_min = start_mins
        for p in day_preserved:
            sessions_to_insert.append(
                {
                    "course_id": p["course_id"],
                    "topic_id": p["topic_id"],
                    "course_name": p.get("course_name"),
                    "topic_name": p.get("topic_name"),
                    "session_type": p.get("session_type") or "study",
                    "study_technique": p.get("study_technique") or "Pomodoro",
                    "recommended_technique": p.get("recommended_technique") or "",
                    "technique_reason": p.get("technique_reason") or "",
                    "session_date": session_date,
                    "day_index": day_idx,
                    "start_time": p["start_time"],
                    "end_time": p["end_time"],
                    "duration_minutes": p["duration_minutes"],
                    "priority_score": p.get("priority_score") or 0,
                    "is_completed": 1,
                    "actual_seconds_spent": p.get("actual_seconds_spent") or (p["duration_minutes"] * 60),
                    "clarity_feedback": p.get("clarity_feedback") or "",
                    "reason": p.get("reason") or "",
                }
            )
            cursor_min = max(cursor_min, _hhmm_to_minutes(p["end_time"]))
            if day_idx == 0 and (p.get("session_type") or "study") == "study" and p.get("course_name"):
                day0_course_mins[p["course_name"]] = day0_course_mins.get(p["course_name"], 0) + p["duration_minutes"]
                if p.get("topic_name"):
                    day0_topic_mins[p["topic_name"]] = day0_topic_mins.get(p["topic_name"], 0) + p["duration_minutes"]

        rem_study_budget = max(0, daily_minutes - completed_study_mins)
        rem_window_clock = max(0, window_minutes - completed_elapsed_mins)
        if rem_study_budget < 10 or rem_window_clock < 10:
            continue

        weights = [slot_weight(p) for p in picked]
        topic_allocs = _allocate_minutes(weights, rem_study_budget, min_block=20 if rem_study_budget >= 60 else 10)

        # Slice each topic's allocation into technique-appropriate study sessions + breaks
        study_cycle_count = sum(1 for p in day_preserved if (p.get("session_type") or "study") == "study")
        topic_queues = []
        for item, alloc_min in zip(picked, topic_allocs):
            if alloc_min > 0:
                tech = _resolve_topic_technique(item, pref_tech, control_mode, daily_minutes)
                topic_queues.append({"item": item, "rem": alloc_min, "tech": tech})

        # Interleave or walk through topic queues until study budget or window clock is exhausted
        while topic_queues and rem_study_budget >= 10 and rem_window_clock >= 10:
            entry = topic_queues[0]
            item = entry["item"]
            tech = entry["tech"]

            ideal_block = tech["study_min"]
            # Allow slightly larger final slice if remaining topic budget is just above ideal (avoid tiny 5m stub)
            if entry["rem"] <= ideal_block + 10:
                target_block = entry["rem"]
            else:
                target_block = ideal_block

            block_dur = min(target_block, entry["rem"], rem_study_budget, rem_window_clock)
            if block_dur < 10:
                break

            s_time = _minutes_to_hhmm(cursor_min)
            e_time = _minutes_to_hhmm(cursor_min + block_dur)
            cursor_min += block_dur
            entry["rem"] -= block_dur
            rem_study_budget -= block_dur
            rem_window_clock -= block_dur
            study_cycle_count += 1

            if plan_type == "initial":
                reason = f"Baseline schedule ({tech['study_technique']}) for {item['course_name']}."
                if item.get("upcoming_exam"):
                    reason += f" {item['upcoming_exam']['exam_title']} in {item['upcoming_exam']['days_left']}d."
            else:
                parts = []
                if item["latest_score"] is not None:
                    parts.append(f"Score {int(round(item['latest_score']))}% ({item['trend']})")
                if item.get("latest_clarity"):
                    parts.append(item["latest_clarity"].replace("_", " ").title())
                if item.get("upcoming_exam"):
                    parts.append(f"{item['upcoming_exam']['exam_title']} in {item['upcoming_exam']['days_left']}d")
                if not parts:
                    parts.append("Baseline priority")
                reason = " • ".join(parts)

            sessions_to_insert.append(
                {
                    "course_id": item["course_id"],
                    "topic_id": item["topic_id"],
                    "course_name": item["course_name"],
                    "topic_name": item["topic_name"],
                    "session_type": "study",
                    "study_technique": tech["study_technique"],
                    "recommended_technique": tech["recommended_technique"],
                    "technique_reason": tech["technique_reason"],
                    "session_date": session_date,
                    "day_index": day_idx,
                    "start_time": s_time,
                    "end_time": e_time,
                    "duration_minutes": block_dur,
                    "priority_score": item["priority_score"],
                    "is_completed": 0,
                    "actual_seconds_spent": 0,
                    "clarity_feedback": "",
                    "reason": reason,
                }
            )

            if day_idx == 0:
                day0_course_mins[item["course_name"]] = day0_course_mins.get(item["course_name"], 0) + block_dur
                if item["topic_name"]:
                    day0_topic_mins[item["topic_name"]] = day0_topic_mins.get(item["topic_name"], 0) + block_dur

            if entry["rem"] <= 0:
                topic_queues.pop(0)
            else:
                # Rotate to keep multi-topic flow balanced if another topic remains
                topic_queues.append(topic_queues.pop(0))

            # Insert short or long break if another study block can still fit in both budget & window
            if topic_queues and rem_study_budget >= 10:
                is_long = (study_cycle_count % max(2, tech["long_after"])) == 0
                desired_break = tech["long_break"] if is_long else tech["short_break"]
                # Only insert break if at least 10 study min fit after it within the window
                if rem_window_clock >= desired_break + 10:
                    b_start = _minutes_to_hhmm(cursor_min)
                    b_end = _minutes_to_hhmm(cursor_min + desired_break)
                    cursor_min += desired_break
                    rem_window_clock -= desired_break
                    sessions_to_insert.append(
                        {
                            "course_id": None,
                            "topic_id": None,
                            "course_name": "Scheduled Break",
                            "topic_name": "Long Break — Recharge & Hydrate" if is_long else "Short Break — Rest Eyes & Stretch",
                            "session_type": "long_break" if is_long else "short_break",
                            "study_technique": tech["study_technique"],
                            "recommended_technique": "",
                            "technique_reason": f"Automatic break after {study_cycle_count} study session(s).",
                            "session_date": session_date,
                            "day_index": day_idx,
                            "start_time": b_start,
                            "end_time": b_end,
                            "duration_minutes": desired_break,
                            "priority_score": 0,
                            "is_completed": 0,
                            "actual_seconds_spent": 0,
                            "clarity_feedback": "",
                            "reason": "Breaks are excluded from study time and prevent burnout.",
                        }
                    )

    # Compute transparent diff against previous Day 0 plan (study sessions only)
    course_diffs: List[dict] = []
    all_c_names = sorted(set(prev_course_mins.keys()) | set(day0_course_mins.keys()))
    for cname in all_c_names:
        before = prev_course_mins.get(cname, 0)
        after = day0_course_mins.get(cname, 0)
        delta = after - before
        if delta != 0 or not prev_plan:
            course_diffs.append({"name": cname, "before_min": before, "after_min": after, "delta_min": delta})
    course_diffs.sort(key=lambda x: abs(x["delta_min"]), reverse=True)

    topic_diffs: List[dict] = []
    all_t_names = sorted(set(prev_topic_mins.keys()) | set(day0_topic_mins.keys()))
    for tname in all_t_names:
        before = prev_topic_mins.get(tname, 0)
        after = day0_topic_mins.get(tname, 0)
        delta = after - before
        if delta != 0:
            topic_diffs.append({"name": tname, "before_min": before, "after_min": after, "delta_min": delta})
    topic_diffs.sort(key=lambda x: abs(x["delta_min"]), reverse=True)

    if plan_type == "initial":
        explanation = (
            f"Initial baseline timetable created using {pref_tech.replace('_', ' ').title()} ({control_mode.replace('_', ' ').title()} mode) "
            f"with automatic breaks inside your study window."
        )
    else:
        weak_names = [t["topic_name"] for t in ranked_topics if t["status"] == "Weak"][:2]
        strong_courses = [c["name"] for c in courses if (c["average_performance"] or 0) >= 80.0]
        expl_parts = []
        if weak_names:
            top_weak = next((t for t in ranked_topics if t["topic_name"] == weak_names[0]), None)
            ex_clause = ""
            if top_weak and top_weak.get("upcoming_exam"):
                ex_clause = f" and your {top_weak['upcoming_exam']['exam_title']} is in {top_weak['upcoming_exam']['days_left']} days"
            expl_parts.append(
                f"Prioritized {', '.join(weak_names)} with targeted techniques due to lower quiz scores/clarity{ex_clause}."
            )
        if strong_courses:
            expl_parts.append(
                f"Shifted {', '.join(strong_courses[:2])} to lighter revision blocks."
            )
        if not expl_parts:
            expl_parts.append("Schedule balanced across your active topics, study techniques, breaks, and upcoming exams.")
        explanation = " ".join(expl_parts)

    diff_payload = {
        "course_diffs": course_diffs,
        "topic_diffs": topic_diffs,
        "day0_course_totals": day0_course_mins,
        "day0_topic_totals": day0_topic_mins,
    }

    p_cur = conn.execute(
        """
        INSERT INTO timetable_plans (student_id, plan_type, generated_at, summary_explanation, diff_json, trigger_reason)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (
            student_id,
            plan_type,
            now.isoformat(timespec="seconds"),
            explanation,
            json.dumps(diff_payload),
            trigger_reason,
        ),
    )
    plan_id = p_cur.lastrowid

    for s in sessions_to_insert:
        conn.execute(
            """
            INSERT INTO study_sessions (
                plan_id, student_id, course_id, topic_id, session_type, study_technique,
                recommended_technique, technique_reason, session_date, day_index,
                start_time, end_time, duration_minutes, priority_score, is_completed,
                actual_seconds_spent, clarity_feedback, reason
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                plan_id,
                student_id,
                s["course_id"],
                s["topic_id"],
                s["session_type"],
                s["study_technique"],
                s["recommended_technique"],
                s["technique_reason"],
                s["session_date"],
                s["day_index"],
                s["start_time"],
                s["end_time"],
                s["duration_minutes"],
                s["priority_score"],
                s["is_completed"],
                s["actual_seconds_spent"],
                s["clarity_feedback"],
                s["reason"],
            ),
        )

    if prev_plan and plan_type == "adaptive":
        conn.execute(
            """
            INSERT INTO notifications (student_id, kind, title, message, link_page, is_read, created_at, dedup_key)
            VALUES (?, 'timetable', ?, ?, 'planner', 0, ?, ?)
            """,
            (
                student_id,
                "Timetable Adapted by AI",
                f"Your study timetable has been updated: {explanation}",
                now.isoformat(timespec="seconds"),
                f"timetable-{plan_id}",
            ),
        )

    conn.commit()
    return {
        "plan_id": plan_id,
        "plan_type": plan_type,
        "summary_explanation": explanation,
        "diff": diff_payload,
        "sessions_count": len(sessions_to_insert),
    }


def evaluate_reminders(conn: sqlite3.Connection, student_id: int) -> List[dict]:
    """Check due assignment reminders and upcoming exams, creating notifications once."""
    now = datetime.now()
    now_iso = now.isoformat(timespec="seconds")
    created: List[dict] = []

    # Assignment reminders
    due_asgs = conn.execute(
        """
        SELECT a.*, c.name AS course_name
        FROM assignments a
        JOIN courses c ON c.id = a.course_id
        WHERE a.student_id = ? AND a.status != 'Completed' AND a.reminder_sent = 0
        """,
        (student_id,),
    ).fetchall()

    for a in due_asgs:
        rem_dt = _parse_dt(a["reminder_time"])
        dl_dt = _parse_dt(a["deadline"])
        if rem_dt and rem_dt <= now:
            dl_label = dl_dt.strftime("%b %d at %I:%M %p") if dl_dt else a["deadline"]
            msg = f"{a['course_name']} assignment \"{a['title']}\" is due on {dl_label}."
            cur = conn.execute(
                """
                INSERT INTO notifications (student_id, kind, title, message, link_page, is_read, created_at, dedup_key)
                VALUES (?, 'assignment', ?, ?, 'assignments', 0, ?, ?)
                """,
                (student_id, "Assignment Reminder", msg, now_iso, f"asg-rem-{a['id']}"),
            )
            conn.execute("UPDATE assignments SET reminder_sent = 1 WHERE id = ?", (a["id"],))
            created.append({"id": cur.lastrowid, "kind": "assignment", "title": "Assignment Reminder", "message": msg})

    # Exam proximity reminders (within 7 days)
    exams = conn.execute(
        """
        SELECT e.*, c.name AS course_name
        FROM exams_tests e
        JOIN courses c ON c.id = e.course_id
        WHERE e.student_id = ?
        """,
        (student_id,),
    ).fetchall()
    for ex in exams:
        ex_dt = _parse_dt(ex["exam_date"])
        if not ex_dt:
            continue
        days_left = (ex_dt.date() - now.date()).days
        if 0 <= days_left <= 7:
            dedup = f"exam-prox-{ex['id']}-{now.strftime('%Y-%m-%d')}"
            exists = conn.execute(
                "SELECT id FROM notifications WHERE student_id = ? AND dedup_key = ?",
                (student_id, dedup),
            ).fetchone()
            if not exists:
                day_phrase = "today" if days_left == 0 else ("tomorrow" if days_left == 1 else f"in {days_left} days")
                msg = f"{ex['title']} ({ex['course_name']}) is {day_phrase}."
                cur = conn.execute(
                    """
                    INSERT INTO notifications (student_id, kind, title, message, link_page, is_read, created_at, dedup_key)
                    VALUES (?, 'exam', ?, ?, 'tests', 0, ?, ?)
                    """,
                    (student_id, "Upcoming Exam Reminder", msg, now_iso, dedup),
                )
                created.append({"id": cur.lastrowid, "kind": "exam", "title": "Upcoming Exam Reminder", "message": msg})

    if created:
        conn.commit()
    return created
