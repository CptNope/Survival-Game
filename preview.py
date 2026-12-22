"""Serve just the game folder on this PC."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys
import webbrowser


class GameFiles(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".mp3": "audio/mpeg"}

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    serve = partial(GameFiles, directory=str(Path(__file__).resolve().parent / "wilds"))
    with ThreadingHTTPServer(("127.0.0.1", 8794), serve) as server:
        url = "http://127.0.0.1:8794/"
        print("Play The Wilds at", url, flush=True)
        print("Inspect the wildlife at", url + "models.html")
        print("Close this window to stop the local server.")
        if "--no-browser" not in sys.argv:
            page = "models.html#shrine" if "--models" in sys.argv else "?stats" if "--stats" in sys.argv else ""
            webbrowser.open(url + page)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
