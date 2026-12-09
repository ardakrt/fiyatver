#!/usr/bin/env python3
from __future__ import annotations

import hmac
import json
import os
import re
import tempfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

MEDIA_ROOT = Path(os.environ.get("MEDIA_ROOT", "/opt/fiyatver/media")).resolve()
SECRET = os.environ.get("MEDIA_API_SECRET", "")
MAX_BYTES = 10 * 1024 * 1024
SOCKET_TIMEOUT_SEC = 30
REL_PATH_RE = re.compile(
    r"^(models|avatars|motosiklet)/[a-z0-9_-]{1,64}/[a-z0-9_.-]{1,128}\.(webp|png|jpg|jpeg)$"
)


def _valid_image_magic(ext: str, data: bytes) -> bool:
    if len(data) < 12:
        return False
    if ext == "webp":
        return data[:4] == b"RIFF" and data[8:12] == b"WEBP"
    if ext == "png":
        return data[:8] == b"\x89PNG\r\n\x1a\n"
    if ext in ("jpg", "jpeg"):
        return data[:3] == b"\xff\xd8\xff"
    return False


class MediaHandler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(SOCKET_TIMEOUT_SEC)

    def log_message(self, fmt, *args):
        pass

    def _auth_ok(self) -> bool:
        got = self.headers.get("X-Media-Secret", "")
        return bool(SECRET) and hmac.compare_digest(got, SECRET)

    def _send_json(self, code: int, payload: dict):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _resolve_target(self) -> Path | None:
        rel = self.path.split("?", 1)[0].lstrip("/")
        if rel.startswith("media-api/"):
            rel = rel[len("media-api/"):]
        if ".." in rel or not REL_PATH_RE.match(rel):
            return None
        target = (MEDIA_ROOT / rel).resolve()
        if not str(target).startswith(str(MEDIA_ROOT) + os.sep):
            return None
        return target

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path in ("/health", "/media-api/health"):
            return self._send_json(200, {"ok": True})
        return self._send_json(404, {"error": "Not found"})

    def do_PUT(self):
        if not self._auth_ok():
            return self._send_json(401, {"error": "Unauthorized"})
        target = self._resolve_target()
        if target is None:
            return self._send_json(400, {"error": "Invalid media path"})
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return self._send_json(400, {"error": "Invalid Content-Length"})
        if length <= 0 or length > MAX_BYTES:
            return self._send_json(413, {"error": "Payload size out of bounds"})

        data = self.rfile.read(length)
        if len(data) != length:
            return self._send_json(400, {"error": "Truncated upload"})

        ext = target.suffix.lstrip(".").lower()
        if not _valid_image_magic(ext, data):
            return self._send_json(415, {"error": "Unsupported or invalid image payload"})

        target.parent.mkdir(parents=True, exist_ok=True)
        os.chmod(target.parent, 0o755)
        fd, tmp = tempfile.mkstemp(dir=str(target.parent), prefix=".tmp_")
        try:
            with os.fdopen(fd, "wb") as f:
                f.write(data)
            os.chmod(tmp, 0o644)
            os.replace(tmp, target)
        except Exception:
            if os.path.exists(tmp):
                os.unlink(tmp)
            raise

        rel_url = "/media/" + target.relative_to(MEDIA_ROOT).as_posix()
        return self._send_json(200, {"ok": True, "url": rel_url, "bytes": length})

    def do_DELETE(self):
        if not self._auth_ok():
            return self._send_json(401, {"error": "Unauthorized"})
        target = self._resolve_target()
        if target is None:
            return self._send_json(400, {"error": "Invalid media path"})
        if target.exists() and target.is_file():
            target.unlink()
        return self._send_json(200, {"ok": True})


if __name__ == "__main__":
    srv = ThreadingHTTPServer(("127.0.0.1", 8001), MediaHandler)
    srv.serve_forever()
