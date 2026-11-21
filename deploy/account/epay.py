"""Loopback-only EPay simulator for the Lite staging wallet."""

import hashlib
import hmac
import html
import os
import re
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


def signature(fields, key):
    message = "&".join(
        f"{name}={value}" for name, value in sorted(fields.items())
        if value and name not in {"sign", "sign_type"}
    )
    return hashlib.md5((message + key).encode()).hexdigest()


def parse_order(body, key):
    pairs = urllib.parse.parse_qsl(body.decode(), strict_parsing=True, max_num_fields=16)
    fields = dict(pairs)
    if len(pairs) != len(fields) or any("&" in value or "=" in value for value in fields.values()):
        raise ValueError("Invalid form")
    if set(fields) != {"pid", "type", "out_trade_no", "name", "money", "device", "notify_url", "return_url", "sign_type", "sign"}:
        raise ValueError("Unexpected order fields")
    if fields["pid"] != "suhuang-lite-test" or fields["type"] != "wxpay" or fields["sign_type"] != "MD5":
        raise ValueError("Invalid sandbox settings")
    if not re.fullmatch(r"[0-9a-f]{32}", fields["sign"]) or not hmac.compare_digest(fields["sign"], signature(fields, key)):
        raise ValueError("Invalid signature")
    if not re.fullmatch(r"USR[0-9]+NO[A-Za-z0-9]+", fields["out_trade_no"]):
        raise ValueError("Invalid order number")
    if not re.fullmatch(r"[0-9]{1,6}\.[0-9]{2}", fields["money"]) or fields["money"] == "0.00":
        raise ValueError("Invalid amount")
    return fields


def callback(order, key):
    fields = {
        "pid": order["pid"], "type": order["type"], "out_trade_no": order["out_trade_no"],
        "trade_no": "TEST" + order["out_trade_no"], "money": order["money"],
        "trade_status": "TRADE_SUCCESS", "sign_type": "MD5",
    }
    fields["sign"] = signature(fields, key)
    return urllib.parse.urlencode(fields).encode()


class Sandbox(BaseHTTPRequestHandler):
    key = None

    def finish_page(self, status, content):
        self.send_response(status)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Security-Policy", "default-src 'none'; form-action 'self'; frame-ancestors 'none'")
        self.end_headers()
        self.wfile.write(('<!doctype html><html lang="zh-CN"><meta charset="utf-8">'
                          '<title>苏黄共阅 Lite 易支付沙盒</title>' + content).encode())

    def do_POST(self):
        if self.path not in {"/submit.php", "/confirm"}:
            self.send_error(404)
            return
        try:
            self.connection.settimeout(10)
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 8192:
                raise ValueError("Invalid length")
            order = parse_order(self.rfile.read(length), self.key)
        except (ValueError, OSError):
            self.send_error(400, "Invalid sandbox order")
            return
        if self.path == "/submit.php":
            fields = "".join(
                f'<input type="hidden" name="{html.escape(name, quote=True)}" value="{html.escape(value, quote=True)}">'
                for name, value in order.items()
            )
            self.finish_page(200, f'<h1>测试充值 ¥{order["money"]}</h1>'
                             f'<form method="post" action="/confirm">{fields}<button>模拟付款成功</button></form>')
            return
        try:
            # Always call the local New API instance regardless of the supplied callback URL.
            with urllib.request.urlopen("http://new-api:3000/api/user/epay/notify",
                                        callback(order, self.key), timeout=8) as reply:
                if reply.read(32).strip() != b"success":
                    raise ValueError("Wallet rejected callback")
        except (ValueError, OSError):
            self.finish_page(502, "<h1>测试回调未成功</h1>")
            return
        self.finish_page(200, "<h1>测试回调已确认</h1><p>请回到 New API 钱包刷新余额。</p>")


if __name__ == "__main__":
    Sandbox.key = os.environ["EPAY_SANDBOX_KEY"]
    if len(Sandbox.key) < 32:
        raise SystemExit("Set a random sandbox-only key")
    ThreadingHTTPServer(("0.0.0.0", 3302), Sandbox).serve_forever()
