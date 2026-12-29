"""Local demo launcher. Keep this process attached to the demo console."""
import argparse
import http.client
import json
import socket
import subprocess
import sys
import threading
import venv
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
HOST = "127.0.0.1"


def ensure_runtime():
    if sys.version_info < (3, 12):
        raise SystemExit("Install Python 3.12 or newer, then start Care again.")
    try:
        import flask
        import numpy
    except ImportError:
        # Keep first-run installs inside the project. An existing working
        # interpreter can run the demo offline without installing anything.
        env = ROOT / ".venv"
        executable = env / ("Scripts/python.exe" if sys.platform == "win32" else "bin/python")
        print("Setting up Flask and NumPy. This first setup needs internet access.", flush=True)
        if not executable.exists():
            venv.create(env, with_pip=True)
        subprocess.run([str(executable), "-m", "pip", "install", "-r", str(ROOT / "requirements.txt")],
                       check=True)
        subprocess.run([str(executable), "-c", "import flask, numpy"], check=True)
        if Path(sys.executable).absolute() != executable.absolute():
            raise SystemExit(subprocess.call([str(executable), str(Path(__file__).resolve()), *sys.argv[1:]]))


def check_server(port):
    for path in ("/", "/static/app.js", "/static/charts.js", "/static/intake.js",
                 "/static/bluetooth.js", "/static/style.css", "/api"):
        connection = http.client.HTTPConnection(HOST, port, timeout=10)
        try:
            connection.request("GET", path)
            response = connection.getresponse()
            body = response.read()
            if response.status != 200 or not body:
                raise RuntimeError(f"Startup check failed for {path} (HTTP {response.status}).")
            if path == "/api" and json.loads(body) != {"name": None}:
                raise RuntimeError("Unexpected sign-in response.")
        finally:
            connection.close()


def serve(app, open_browser, check_only=False):
    from werkzeug.serving import make_server

    port = 5050
    # On Windows a reusable socket may bind successfully even with a listener
    # on this port, sending the startup checks to the wrong instance.
    if sys.platform == 'win32':
        with socket.socket() as probe:
            probe.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
            try:
                probe.bind((HOST, port))
            except OSError:
                port = 0
    try:
        server = make_server(HOST, port, app, threaded=True)
    except SystemExit as error:
        if error.code != 1:
            raise
        server = make_server(HOST, 0, app, threaded=True)

    if server.server_port != 5050:
        print("Port 5050 is unavailable. Using a free local port.", flush=True)
        # Cookies are scoped by host, so separate the two local sessions.
        app.config['SESSION_COOKIE_NAME'] = f'care_{server.server_port}'

    worker = threading.Thread(target=server.serve_forever, daemon=True)
    worker.start()
    try:
        check_server(server.server_port)
        address = f"http://{HOST}:{server.server_port}/"
        print(f"HypertensionCare AI is ready at {address}", flush=True)
        if check_only:
            return
        print("Keep this window open. Press Ctrl+C to stop.", flush=True)
        if open_browser:
            try:
                webbrowser.open(address)
            except (OSError, webbrowser.Error):
                print("Open the address above in your browser.")
        while worker.is_alive():
            worker.join(timeout=0.5)
    except KeyboardInterrupt:
        print("Closing HypertensionCare AI.")
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Start the local HypertensionCare AI demo.")
    parser.add_argument("--no-browser", action="store_true", help="Print the URL without opening a tab.")
    parser.add_argument("--check", action="store_true", help="Check the app, print the URL and exit.")
    args = parser.parse_args()
    ensure_runtime()
    from app import app
    serve(app, open_browser=not args.no_browser, check_only=args.check)
