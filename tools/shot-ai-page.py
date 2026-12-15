# -*- coding: utf-8 -*-
"""Web 端 AI 对话页的真实渲染验证（明/暗/窄屏三档）。

为什么不能直接开 dist/index.html：
  · 路由是 createWebHistory，/ai-chat 需要服务端回退到 index.html；
  · request.ts 的 BASE_URL 是空串，接口走同源 —— 必须把 /api 代理到 5001；
  · 页面读 localStorage 里的 token 才进得去，无头 Chrome 没法手点登录。

所以这里起一个「静态 + API 代理」的小服务器，并放一个同源的播种页：
它把 token / 主题写进 localStorage，再 replace 到 /ai-chat。
"""
import http.server
import json
import os
import subprocess
import sys
import tempfile
import threading
import urllib.request
import socketserver

ROOT = os.path.dirname(os.path.abspath(__file__))
DIST = os.path.join(ROOT, "Web-AI", "dist")
API = "http://127.0.0.1:5001"
PORT = 8099
OUT_DIR = os.path.join(ROOT, "_ai-shots")

SEED = """<!DOCTYPE html><html><head><meta charset="utf-8"><title>seed</title></head>
<body><script>
var q = new URLSearchParams(location.search);
localStorage.setItem('teacherhub_admin_token', q.get('t') || '');
localStorage.setItem('teacherhub_admin_theme', q.get('theme') || 'light');
location.replace(q.get('to') || '/ai-chat');
</script></body></html>"""


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=DIST, **kw)

    def log_message(self, *a):
        pass

    def _proxy(self, method):
        length = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(length) if length else None
        req = urllib.request.Request(API + self.path, data=body, method=method)
        for k in ("Content-Type", "Authorization", "Accept"):
            if self.headers.get(k):
                req.add_header(k, self.headers[k])
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                data, code, ctype = resp.read(), resp.status, resp.headers.get("Content-Type", "")
        except urllib.error.HTTPError as e:
            data, code, ctype = e.read(), e.code, e.headers.get("Content-Type", "")
        except Exception as e:  # noqa: BLE001
            data, code, ctype = json.dumps({"code": 500, "message": str(e)}).encode(), 500, "application/json"
        self.send_response(code)
        if ctype:
            self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path.startswith("/api"):
            return self._proxy("GET")
        if self.path.startswith("/_seed.html"):
            data = SEED.encode()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            return self.wfile.write(data)
        # SPA 回退：非静态资源一律给 index.html
        rel = self.path.split("?")[0].lstrip("/")
        if rel and not os.path.isfile(os.path.join(DIST, rel)):
            self.path = "/index.html"
        return super().do_GET()

    def do_POST(self):
        if self.path.startswith("/api"):
            return self._proxy("POST")
        self.send_error(405)


def token():
    body = json.dumps({"account": "13900000000", "password": "TeacherHub@2026"}).encode()
    req = urllib.request.Request(API + "/api/auth/login", data=body, method="POST")
    req.add_header("Content-Type", "application/json")
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read())["data"]["accessToken"]


def find_chrome():
    for base in (os.environ.get("PROGRAMFILES", ""), os.environ.get("PROGRAMFILES(X86)", ""),
                 os.environ.get("LOCALAPPDATA", "")):
        if not base:
            continue
        for d in ("Google/Chrome/Application", "Microsoft/Edge/Application"):
            p = os.path.join(base, d, "chrome.exe")
            if os.path.isfile(p):
                return p
            p = os.path.join(base, d, "msedge.exe")
            if os.path.isfile(p):
                return p
    return None


def main():
    if not os.path.isdir(DIST):
        print("dist 不存在，先 npm run build")
        return 1

    os.makedirs(OUT_DIR, exist_ok=True)
    tok = token()
    print("token 就绪，长度 %d" % len(tok))

    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), Handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    print("服务 http://127.0.0.1:%d" % PORT)

    chrome = find_chrome()
    if not chrome:
        print("找不到 Chrome / Edge")
        return 1

    shots = [
        ("ai-web-light", "light", 1440, 900),
        ("ai-web-dark", "dark", 1440, 900),
        ("ai-web-narrow", "light", 900, 900),
    ]

    for name, theme, w, h in shots:
        out = os.path.join(OUT_DIR, name + ".png")
        url = ("http://127.0.0.1:%d/_seed.html?t=%s&theme=%s&to=/ai-chat" % (PORT, tok, theme))
        subprocess.run([chrome, "--headless=new", "--disable-gpu", "--hide-scrollbars",
                        "--no-sandbox", "--force-device-scale-factor=1",
                        "--window-size=%d,%d" % (w, h),
                        "--virtual-time-budget=60000",
                        "--screenshot=" + out, url],
                       capture_output=True, timeout=120)
        ok = os.path.isfile(out) and os.path.getsize(out) > 20000
        print(("  OK   " if ok else "  FAIL ") + name + " -> " + out +
              ((" (%d KB)" % (os.path.getsize(out) // 1024)) if os.path.isfile(out) else ""))
        if not ok:
            return 1

    httpd.shutdown()
    return 0


if __name__ == "__main__":
    sys.exit(main())
