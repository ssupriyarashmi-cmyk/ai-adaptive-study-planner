"""SQLite database layer for Study Planner."""

import os
import sqlite3

def _resolve_db_path() -> str:
    """Resolve SQLite path: explicit STUDY_PLANNER_DB, Render disk mount, or local project file."""
    explicit = (os.environ.get("STUDY_PLANNER_DB") or "").strip()
    if explicit:
        return explicit
    render_disk = (os.environ.get("RENDER_DISK_PATH") or "").strip()
    if render_disk:
        return os.path.join(render_disk, "study_planner.db")
    return os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "study_planner.db")


DB_PATH = _resolve_db_path()


def get_connection(db_path: str = DB_PATH) -> sqlite3.Connection:
    """Open a SQLite connection with WAL mode, timeout, and foreign keys enabled."""
    parent = os.path.dirname(os.path.abspath(db_path))
    if parent:
        os.makedirs(parent, exist_ok=True)
    conn = sqlite3.connect(db_path, timeout=30.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA journal_mode = WAL")
    return conn


def init_db(db_path: str = DB_PATH) -> None:
    """Create all relational tables if they do not already exist."""
    conn = get_connection(db_path)
    try:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS students (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                avatar_url TEXT DEFAULT '',
                academic_year TEXT DEFAULT '',
                course_program TEXT DEFAULT '',
                college TEXT DEFAULT '',
                daily_study_minutes INTEGER DEFAULT 180,
                preferred_start_time TEXT DEFAULT '18:00',
                preferred_end_time TEXT DEFAULT '21:45',
                study_technique TEXT DEFAULT 'ai_recommended',
                study_control_mode TEXT DEFAULT 'ai_assisted',
                onboarded INTEGER DEFAULT 0,
                notification_prefs TEXT DEFAULT '{"assignments":true,"exams":true,"timetable":true,"insights":true,"browser":false}',
                default_reminder_minutes INTEGER DEFAULT 1440,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY,
                student_id INTEGER NOT NULL,
                created_at TEXT NOT NULL,
                expires_at TEXT NOT NULL,
                FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS password_reset_tokens (
                token TEXT PRIMARY KEY,
                student_id INTEGER NOT NULL,
                email TEXT NOT NULL,
                expires_at TEXT NOT NULL,
                used INTEGER DEFAULT 0,
                created_at TEXT NOT NULL,
                FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS courses (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                student_id INTEGER NOT NULL,
                name TEXT NOT NULL,
                color TEXT DEFAULT '#6366F1',
                icon TEXT DEFAULT 'book',
                importance TEXT DEFAULT 'Medium',
                created_at TEXT NOT NULL,
                FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS topics (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                course_id INTEGER NOT NULL,
                student_id INTEGER NOT NULL,
                name TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
                FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS assignments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                student_id INTEGER NOT NULL,
                course_id INTEGER NOT NULL,
                title TEXT NOT NULL,
                description TEXT DEFAULT '',
                deadline TEXT NOT NULL,
                priority TEXT DEFAULT 'Medium',
                status TEXT DEFAULT 'Pending',
                reminder_minutes_before INTEGER DEFAULT 1440,
                reminder_time TEXT NOT NULL,
                reminder_sent INTEGER DEFAULT 0,
                created_at TEXT NOT NULL,
                FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
                FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS exams_tests (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                student_id INTEGER NOT NULL,
                course_id INTEGER NOT NULL,
                title TEXT NOT NULL,
                kind TEXT DEFAULT 'exam',
                exam_date TEXT NOT NULL,
                importance TEXT DEFAULT 'High',
                topic_ids TEXT DEFAULT '[]',
                created_at TEXT NOT NULL,
                FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
                FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS quizzes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                student_id INTEGER NOT NULL,
                course_id INTEGER NOT NULL,
                title TEXT NOT NULL,
                source TEXT DEFAULT 'ai',
                difficulty TEXT DEFAULT 'Medium',
                total_questions INTEGER NOT NULL,
                score INTEGER NOT NULL,
                percentage REAL NOT NULL,
                completed_at TEXT NOT NULL,
                FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
                FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS quiz_questions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                quiz_id INTEGER NOT NULL,
                topic_id INTEGER,
                question_text TEXT NOT NULL,
                options TEXT NOT NULL,
                correct_index INTEGER NOT NULL,
                student_index INTEGER,
                is_correct INTEGER DEFAULT 0,
                explanation TEXT DEFAULT '',
                FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE,
                FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE SET NULL
            );

            CREATE TABLE IF NOT EXISTS topic_scores (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                student_id INTEGER NOT NULL,
                course_id INTEGER NOT NULL,
                topic_id INTEGER NOT NULL,
                quiz_id INTEGER NOT NULL,
                score_pct REAL NOT NULL,
                correct_count INTEGER NOT NULL,
                total_count INTEGER NOT NULL,
                recorded_at TEXT NOT NULL,
                FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
                FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
                FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE CASCADE,
                FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS timetable_plans (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                student_id INTEGER NOT NULL,
                plan_type TEXT NOT NULL,
                generated_at TEXT NOT NULL,
                summary_explanation TEXT DEFAULT '',
                diff_json TEXT DEFAULT '{}',
                trigger_reason TEXT DEFAULT '',
                FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS study_sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                plan_id INTEGER NOT NULL,
                student_id INTEGER NOT NULL,
                course_id INTEGER,
                topic_id INTEGER,
                session_type TEXT DEFAULT 'study',
                study_technique TEXT DEFAULT 'Pomodoro',
                recommended_technique TEXT DEFAULT '',
                technique_reason TEXT DEFAULT '',
                session_date TEXT NOT NULL,
                day_index INTEGER NOT NULL,
                start_time TEXT NOT NULL,
                end_time TEXT NOT NULL,
                duration_minutes INTEGER NOT NULL,
                priority_score REAL DEFAULT 0,
                is_completed INTEGER DEFAULT 0,
                actual_seconds_spent INTEGER DEFAULT 0,
                clarity_feedback TEXT DEFAULT '',
                reason TEXT DEFAULT '',
                FOREIGN KEY (plan_id) REFERENCES timetable_plans(id) ON DELETE CASCADE,
                FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
                FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
                FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE SET NULL
            );

            CREATE TABLE IF NOT EXISTS topic_clarity_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                student_id INTEGER NOT NULL,
                course_id INTEGER NOT NULL,
                topic_id INTEGER,
                session_id INTEGER,
                study_technique TEXT DEFAULT '',
                clarity TEXT NOT NULL,
                duration_minutes INTEGER DEFAULT 0,
                recorded_at TEXT NOT NULL,
                FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
                FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
                FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE SET NULL,
                FOREIGN KEY (session_id) REFERENCES study_sessions(id) ON DELETE SET NULL
            );

            CREATE TABLE IF NOT EXISTS notifications (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                student_id INTEGER NOT NULL,
                kind TEXT NOT NULL,
                title TEXT NOT NULL,
                message TEXT NOT NULL,
                link_page TEXT DEFAULT 'dashboard',
                is_read INTEGER DEFAULT 0,
                created_at TEXT NOT NULL,
                dedup_key TEXT DEFAULT '',
                FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
            );
            """
        )
        _migrate_schema(conn)
        conn.commit()
    finally:
        conn.close()


def _migrate_schema(conn: sqlite3.Connection) -> None:
    """Safely upgrade pre-existing SQLite databases and remove legacy mock demo users."""
    s_cols = {r["name"] for r in conn.execute("PRAGMA table_info(students)").fetchall()}
    if "study_technique" not in s_cols:
        conn.execute("ALTER TABLE students ADD COLUMN study_technique TEXT DEFAULT 'ai_recommended'")
    if "study_control_mode" not in s_cols:
        conn.execute("ALTER TABLE students ADD COLUMN study_control_mode TEXT DEFAULT 'ai_assisted'")

    # Remove any legacy seeded/mock demo users and stale sessions from earlier versions
    conn.execute("DELETE FROM students WHERE email IN (?, ?)", ("demo@studyplanner.ai", "maya.patel@gmail.com"))

    ss_info = conn.execute("PRAGMA table_info(study_sessions)").fetchall()
    ss_cols = {r["name"]: r for r in ss_info}
    course_col = ss_cols.get("course_id")
    if "session_type" not in ss_cols or (course_col and course_col["notnull"] == 1):
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS study_sessions_v2 (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                plan_id INTEGER NOT NULL,
                student_id INTEGER NOT NULL,
                course_id INTEGER,
                topic_id INTEGER,
                session_type TEXT DEFAULT 'study',
                study_technique TEXT DEFAULT 'Pomodoro',
                recommended_technique TEXT DEFAULT '',
                technique_reason TEXT DEFAULT '',
                session_date TEXT NOT NULL,
                day_index INTEGER NOT NULL,
                start_time TEXT NOT NULL,
                end_time TEXT NOT NULL,
                duration_minutes INTEGER NOT NULL,
                priority_score REAL DEFAULT 0,
                is_completed INTEGER DEFAULT 0,
                actual_seconds_spent INTEGER DEFAULT 0,
                clarity_feedback TEXT DEFAULT '',
                reason TEXT DEFAULT '',
                FOREIGN KEY (plan_id) REFERENCES timetable_plans(id) ON DELETE CASCADE,
                FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
                FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
                FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE SET NULL
            );
            INSERT INTO study_sessions_v2 (
                id, plan_id, student_id, course_id, topic_id, session_date,
                day_index, start_time, end_time, duration_minutes, priority_score, is_completed, reason
            )
            SELECT id, plan_id, student_id, course_id, topic_id, session_date,
                   day_index, start_time, end_time, duration_minutes, priority_score, is_completed, reason
            FROM study_sessions;
            DROP TABLE study_sessions;
            ALTER TABLE study_sessions_v2 RENAME TO study_sessions;
            """
        )
