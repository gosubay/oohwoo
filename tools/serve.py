"""Local server for OohWoo. start-game.bat runs this.

It does two things a plain `python -m http.server` does not:
  1. It tells the browser never to keep an old copy, so the game on screen is always the
     game in this folder.
  2. It saves each run's flight log (what the pitch reader heard and what the bird did,
     numbers only) into debug-logs/, so a bad run can be diagnosed afterwards.

It only answers this computer (127.0.0.1); phones and other PCs on the network cannot reach it.

    python tools/serve.py          # http://localhost:8080
    python tools/serve.py 8090     # another port
"""
import json
import sys
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent
LOG_DIR = ROOT / "debug-logs"
KEEP_LOGS = 40                    # older logs are deleted
MAX_LOG_BYTES = 30 * 1024 * 1024  # an 8-minute run is about 3 MB
LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_POST(self):
        if urlsplit(self.path).path != "/debug/flight-log":
            self.send_error(404, "Unknown address")
            return
        # Only the game page served by this server may save a log, never another website.
        origin = self.headers.get("Origin")
        if origin and urlsplit(origin).hostname not in LOCAL_HOSTS:
            self.send_error(403, "Only the local game may save logs")
            return
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = 0
        if not 0 < length <= MAX_LOG_BYTES:
            self.send_error(413, "Log missing or too large")
            return
        body = self.rfile.read(length)
        try:
            log = json.loads(body)
            if not isinstance(log, dict) or not isinstance(log.get("frames"), list):
                raise ValueError("not a flight log")
        except ValueError:
            self.send_error(400, "Not a flight log")
            return
        LOG_DIR.mkdir(exist_ok=True)
        stamp = time.strftime("%Y%m%d-%H%M%S")
        path = LOG_DIR / f"flight-{stamp}.json"
        counter = 1
        while path.exists():
            counter += 1
            path = LOG_DIR / f"flight-{stamp}-{counter}.json"
        path.write_bytes(body)
        for old in sorted(LOG_DIR.glob("flight-*.json"))[:-KEEP_LOGS]:
            old.unlink(missing_ok=True)
        print(f"[flight-log] saved {path.name}: {len(log['frames'])} frames, build {log.get('build')}", flush=True)
        name = path.name.encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(name)))
        self.end_headers()
        self.wfile.write(name)


class Server(ThreadingHTTPServer):
    # Windows would otherwise let a second copy share the port, with each copy answering at random.
    allow_reuse_address = False


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
    try:
        server = Server(("127.0.0.1", port), Handler)
    except OSError:
        print(f"OohWoo is already running at http://localhost:{port}/ - you can close this window.", flush=True)
        return
    print(f"OohWoo is at http://localhost:{port}/  (close this window to stop)", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
