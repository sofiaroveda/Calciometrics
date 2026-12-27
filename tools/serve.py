"""Preview the website locally: python tools/serve.py  (then open http://localhost:8000)

Like `python -m http.server`, but tells the browser not to keep old copies of files,
so every edit shows up on a normal refresh. Like GitHub Pages, it also answers at
http://localhost:8000/Calciometrics/ and shows 404.html for addresses that don't exist.
"""

import functools
import http.server
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent / "site"
PORT = 8000
PREFIX = "/Calciometrics"  # the site's folder on GitHub Pages


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def translate_path(self, path):
        if path == PREFIX or path.startswith(PREFIX + "/"):
            path = path[len(PREFIX):] or "/"
        return super().translate_path(path)

    def send_error(self, code, message=None, explain=None):
        page = SITE / "404.html"
        if code != 404 or not page.exists():
            return super().send_error(code, message, explain)
        body = page.read_bytes()
        self.send_response(404)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128  # pages ask for many files at once; the default of 5 drops some


if __name__ == "__main__":
    handler = functools.partial(NoCacheHandler, directory=str(SITE))
    print(f"Serving {SITE} at http://localhost:{PORT} (Ctrl+C to stop)")
    Server(("", PORT), handler).serve_forever()
