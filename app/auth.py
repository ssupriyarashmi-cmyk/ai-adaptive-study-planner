"""Authentication and session management helpers for Study Planner."""

import hashlib
import hmac
import secrets
import sqlite3
from datetime import datetime, timedelta
from typing import Optional


def hash_password(password: str) -> str:
    """Hash a password using PBKDF2-HMAC-SHA256 with a random 16-byte salt."""
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120000).hex()
    return f"{salt}${digest}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Verify a plaintext password against a stored salt$digest hash."""
    if "$" not in stored_hash:
        return False
    salt, expected = stored_hash.split("$", 1)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120000).hex()
    return hmac.compare_digest(digest, expected)


def create_session(conn: sqlite3.Connection, student_id: int, remember_me: bool = True) -> str:
    """Create and persist an authentication session token (30d if remember_me else 1d)."""
    token = secrets.token_urlsafe(32)
    now = datetime.now()
    expires = now + timedelta(days=30 if remember_me else 1)
    conn.execute(
        "INSERT INTO sessions (token, student_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
        (token, student_id, now.isoformat(timespec="seconds"), expires.isoformat(timespec="seconds")),
    )
    conn.commit()
    return token


def create_password_reset_token(conn: sqlite3.Connection, student_id: int, email: str) -> str:
    """Create a single-use 30-minute password reset token."""
    token = secrets.token_urlsafe(32)
    now = datetime.now()
    expires = now + timedelta(minutes=30)
    # Invalidate previous unused tokens for this student
    conn.execute("UPDATE password_reset_tokens SET used = 1 WHERE student_id = ? AND used = 0", (student_id,))
    conn.execute(
        """
        INSERT INTO password_reset_tokens (token, student_id, email, expires_at, used, created_at)
        VALUES (?, ?, ?, ?, 0, ?)
        """,
        (token, student_id, email, expires.isoformat(timespec="seconds"), now.isoformat(timespec="seconds")),
    )
    conn.commit()
    return token


def get_valid_reset_token(conn: sqlite3.Connection, token: str) -> Optional[sqlite3.Row]:
    """Return reset token row if unused and unexpired, else None."""
    if not token:
        return None
    return conn.execute(
        """
        SELECT * FROM password_reset_tokens
        WHERE token = ? AND used = 0 AND expires_at > ?
        """,
        (token, datetime.now().isoformat(timespec="seconds")),
    ).fetchone()


def consume_reset_token(conn: sqlite3.Connection, token: str, new_password_hash: str) -> bool:
    """Apply a password reset, mark the token used, and clear active sessions."""
    row = get_valid_reset_token(conn, token)
    if not row:
        return False
    conn.execute("UPDATE students SET password_hash = ? WHERE id = ?", (new_password_hash, row["student_id"]))
    conn.execute("UPDATE password_reset_tokens SET used = 1 WHERE token = ?", (token,))
    conn.execute("DELETE FROM sessions WHERE student_id = ?", (row["student_id"],))
    conn.commit()
    return True


def get_student_by_token(conn: sqlite3.Connection, token: str) -> Optional[sqlite3.Row]:
    """Resolve an active session token to a student row, or None if invalid/expired."""
    if not token:
        return None
    row = conn.execute(
        """
        SELECT s.* FROM students s
        JOIN sessions sess ON sess.student_id = s.id
        WHERE sess.token = ? AND sess.expires_at > ?
        """,
        (token, datetime.now().isoformat(timespec="seconds")),
    ).fetchone()
    return row
