"""HTTP server entry point for the Study Planner web application."""

import json
import os
import sys
from http.cookies import SimpleCookie
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

from app.api import handle_api_request
from app.db import DB_PATH, get_connection, init_db

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
STATIC_DIR = os.path.join(ROOT_DIR, "static")
SESSION_COOKIE_NAME = "sp_session"


class StudyPlannerHandler(SimpleHTTPRequestHandler):
    """Serve the frontend SPA and /api REST endpoints with HttpOnly cookie auth."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=STATIC_DIR, **kwargs)

    def log_message(self, format, *args):
        """Suppress noisy access logs unless DEBUG=1."""
        if os.environ.get("DEBUG") == "1":
            super().log_message(format, *args)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        super().end_headers()

    def _extract_session_token(self) -> str:
        cookie_hdr = self.headers.get("Cookie") or ""
        if cookie_hdr:
            cookie = SimpleCookie()
            try:
                cookie.load(cookie_hdr)
                if SESSION_COOKIE_NAME in cookie:
                    return cookie[SESSION_COOKIE_NAME].value.strip()
            except Exception:
                pass
        auth_hdr = self.headers.get("Authorization") or ""
        if auth_hdr.startswith("Bearer "):
            return auth_hdr.replace("Bearer ", "").strip()
        return auth_hdr.strip()

    def _is_https_request(self) -> bool:
        proto = (self.headers.get("X-Forwarded-Proto") or "").lower()
        return proto == "https" or bool(os.environ.get("RENDER"))

    def _send_json(self, status: int, payload: dict) -> None:
        set_cookie_info = payload.pop("_set_cookie", None)
        clear_cookie = payload.pop("_clear_cookie", False)
        raw = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        is_secure = self._is_https_request()
        if set_cookie_info and set_cookie_info.get("token"):
            parts = [
                f"{SESSION_COOKIE_NAME}={set_cookie_info['token']}",
                "HttpOnly",
                "Path=/",
                "SameSite=Lax",
            ]
            if is_secure:
                parts.append("Secure")
            if set_cookie_info.get("max_age"):
                parts.append(f"Max-Age={int(set_cookie_info['max_age'])}")
            self.send_header("Set-Cookie", "; ".join(parts))
        elif clear_cookie:
            clear_parts = [
                f"{SESSION_COOKIE_NAME}=",
                "HttpOnly",
                "Path=/",
                "Max-Age=0",
                "SameSite=Lax",
            ]
            if is_secure:
                clear_parts.append("Secure")
            self.send_header("Set-Cookie", "; ".join(clear_parts))
        self.end_headers()
        self.wfile.write(raw)

    def _handle_api(self, method: str) -> None:
        parsed = urlparse(self.path)
        length = int(self.headers.get("Content-Length", "0") or "0")
        body = None
        if length > 0:
            raw_body = self.rfile.read(length)
            try:
                body = json.loads(raw_body.decode("utf-8"))
            except json.JSONDecodeError:
                self._send_json(400, {"error": "Invalid JSON request body."})
                return

        token = self._extract_session_token()
        conn = get_connection(DB_PATH)
        try:
            status, payload = handle_api_request(conn, method, parsed.path, body, token)
            self._send_json(status, payload)
        except Exception as exc:
            self._send_json(500, {"error": f"Server error: {exc}"})
        finally:
            conn.close()

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/healthz":
            self._send_json(200, {"status": "ok"})
            return
        if parsed.path.startswith("/api/"):
            self._handle_api("GET")
            return
        target = os.path.join(STATIC_DIR, parsed.path.lstrip("/"))
        if parsed.path == "/" or not os.path.exists(target) or os.path.isdir(target):
            self.path = "/index.html"
        super().do_GET()

    def do_POST(self):
        if urlparse(self.path).path.startswith("/api/"):
            self._handle_api("POST")
            return
        self.send_error(405)

    def do_PUT(self):
        if urlparse(self.path).path.startswith("/api/"):
            self._handle_api("PUT")
            return
        self.send_error(405)

    def do_DELETE(self):
        if urlparse(self.path).path.startswith("/api/"):
            self._handle_api("DELETE")
            return
        self.send_error(405)


def run_server(port: int = 8000) -> None:
    """Initialize SQLite and run the Study Planner HTTP server."""
    init_db(DB_PATH)
    host = os.environ.get("HOST", "0.0.0.0")
    server = ThreadingHTTPServer((host, port), StudyPlannerHandler)
    print(f"Study Planner running at http://{host}:{port} (DB: {DB_PATH})", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down Study Planner server.", flush=True)
        server.server_close()


if __name__ == "__main__":
    port_val = int(sys.argv[1]) if len(sys.argv) > 1 else int(os.environ.get("PORT", "8000"))
    run_server(port_val)
