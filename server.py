"""Lightweight static HTTP server with strict MIME types (IPv4 + IPv6) for ES Modules & PWA on Windows."""
import http.server
import socket
import socketserver
import sys
import threading
import webbrowser

PORT = int(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].isdigit() else 8080
AUTO_OPEN = "--open" in sys.argv


class WordReadHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "application/javascript; charset=utf-8",
        ".mjs": "application/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".html": "text/html; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".webmanifest": "application/manifest+json; charset=utf-8",
        ".svg": "image/svg+xml",
        ".png": "image/png",
        ".ico": "image/x-icon",
    }

    def do_GET(self):
        if "If-Modified-Since" in self.headers:
            del self.headers["If-Modified-Since"]
        super().do_GET()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


class IPv4Server(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True


class IPv6Server(socketserver.ThreadingMixIn, socketserver.TCPServer):
    address_family = socket.AF_INET6
    allow_reuse_address = True
    daemon_threads = True

    def server_bind(self):
        try:
            self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 1)
        except OSError:
            pass
        super().server_bind()


if __name__ == "__main__":
    v4 = IPv4Server(("0.0.0.0", PORT), WordReadHandler)
    v6 = None
    try:
        v6 = IPv6Server(("::1", PORT), WordReadHandler)
        threading.Thread(target=v6.serve_forever, daemon=True).start()
    except OSError:
        pass

    print(f"WordRead server listening on http://127.0.0.1:{PORT} (and http://localhost:{PORT})", flush=True)
    if AUTO_OPEN:
        webbrowser.open(f"http://127.0.0.1:{PORT}")

    try:
        v4.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        v4.server_close()
        if v6:
            v6.server_close()
