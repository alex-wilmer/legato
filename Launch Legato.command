#!/bin/zsh
# Give the trainer a stable localhost origin for MIDI permission and saved progress.
cd -- "${0:A:h}" || exit 1
exec /usr/bin/python3 - <<'PY'
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from subprocess import Popen

page = Path("dist/index.html").read_bytes()
class Trainer(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path not in ("/", "/index.html"):
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(page)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(page)
    def log_message(self, *args):
        pass

try:
    server = HTTPServer(("127.0.0.1", 8726), Trainer)
except OSError as error:
    print("Legato could not start.", error)
    print("If Legato is already running, use its existing Chrome tab.")
    raise SystemExit(1)
with server:
    url = "http://127.0.0.1:8726/"
    print("Legato is running at", url)
    print("Leave this window open during practice. Press Control-C to stop.")
    Popen(["/usr/bin/open", "-a", "Google Chrome", url])
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
PY
