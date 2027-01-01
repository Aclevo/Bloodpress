#!/usr/bin/env python3
"""One-shot fake SMTP listener for Bloodpress mail tests.

Modes: plain, starttls, tls. Auth: none, plain, login.
Writes a JSON transcript with the commands seen and the message body.
"""
import argparse
import base64
import json
import socket
import ssl
import sys


def send(sock, text):
    sock.sendall(text.encode("utf-8"))


def read_line(sock, buf):
    while b"\n" not in buf:
        chunk = sock.recv(4096)
        if not chunk:
            return None, buf
        buf += chunk
    line, buf = buf.split(b"\n", 1)
    return line.rstrip(b"\r").decode("utf-8", "replace"), buf


def read_until_dot(sock, buf):
    data = ""
    while True:
        line, buf = read_line(sock, buf)
        if line is None:
            return data, buf
        if line == ".":
            return data, buf
        if line.startswith(".."):
            line = line[1:]
        data += line + "\r\n"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, required=True)
    parser.add_argument("--mode", choices=["plain", "starttls", "tls"], default="plain")
    parser.add_argument("--auth", choices=["none", "plain", "login"], default="none")
    parser.add_argument("--user", default="")
    parser.add_argument("--pass", dest="password", default="")
    parser.add_argument("--cert", default="")
    parser.add_argument("--key", default="")
    parser.add_argument("--out", required=True)
    parser.add_argument("--ready", default="")
    args = parser.parse_args()

    transcript = {
        "mode": args.mode,
        "auth": args.auth,
        "starttls": False,
        "user": "",
        "pass": "",
        "mail_from": "",
        "rcpt_to": "",
        "data": "",
        "error": "",
    }
    listener = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    listener.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    listener.bind(("127.0.0.1", args.port))
    listener.listen(1)
    listener.settimeout(15)
    if args.ready:
        with open(args.ready, "w", encoding="utf-8") as f:
            f.write(str(args.port))
    conn = None
    try:
        conn, _ = listener.accept()
        conn.settimeout(15)
        ctx = None
        if args.mode in ("tls", "starttls"):
            ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            ctx.load_cert_chain(args.cert, args.key)
        if args.mode == "tls":
            conn = ctx.wrap_socket(conn, server_side=True)
        send(conn, "220 fake-smtp ESMTP\r\n")
        buf = b""
        authed = False
        while True:
            line, buf = read_line(conn, buf)
            if line is None:
                break
            upper = line.upper()
            if upper.startswith("EHLO") or upper.startswith("HELO"):
                send(conn, "250-fake-smtp\r\n")
                if args.mode == "starttls" and not transcript["starttls"]:
                    send(conn, "250-STARTTLS\r\n")
                if args.auth == "plain":
                    send(conn, "250-AUTH PLAIN\r\n")
                elif args.auth == "login":
                    send(conn, "250-AUTH LOGIN\r\n")
                send(conn, "250 SIZE 1048576\r\n")
            elif upper == "STARTTLS":
                if args.mode != "starttls" or transcript["starttls"]:
                    send(conn, "454 TLS not available\r\n")
                    continue
                send(conn, "220 Ready to start TLS\r\n")
                transcript["starttls"] = True
                conn = ctx.wrap_socket(conn, server_side=True)
                buf = b""
            elif upper.startswith("AUTH PLAIN"):
                parts = line.split(" ")
                if len(parts) >= 3:
                    token = parts[2]
                else:
                    send(conn, "334 \r\n")
                    token, buf = read_line(conn, buf)
                    token = token or ""
                try:
                    decoded = base64.b64decode(token).decode("utf-8", "replace")
                except Exception:
                    decoded = ""
                bits = decoded.split("\x00")
                user = bits[1] if len(bits) > 1 else ""
                password = bits[2] if len(bits) > 2 else ""
                transcript["user"] = user
                transcript["pass"] = password
                transcript["auth"] = "plain"
                if args.auth != "none" and user == args.user and password == args.password:
                    authed = True
                    send(conn, "235 2.7.0 Authentication successful\r\n")
                else:
                    send(conn, "535 5.7.8 Authentication failed\r\n")
            elif upper.startswith("AUTH LOGIN"):
                transcript["auth"] = "login"
                send(conn, "334 VXNlcm5hbWU6\r\n")
                u_b64, buf = read_line(conn, buf)
                send(conn, "334 UGFzc3dvcmQ6\r\n")
                p_b64, buf = read_line(conn, buf)
                try:
                    user = base64.b64decode(u_b64 or "").decode("utf-8", "replace")
                    password = base64.b64decode(p_b64 or "").decode("utf-8", "replace")
                except Exception:
                    user, password = "", ""
                transcript["user"] = user
                transcript["pass"] = password
                if args.auth != "none" and user == args.user and password == args.password:
                    authed = True
                    send(conn, "235 2.7.0 Authentication successful\r\n")
                else:
                    send(conn, "535 5.7.8 Authentication failed\r\n")
            elif upper.startswith("MAIL FROM:"):
                if args.auth != "none" and not authed:
                    send(conn, "530 5.7.0 Authentication required\r\n")
                    continue
                transcript["mail_from"] = line[len("MAIL FROM:"):].strip().strip("<>")
                send(conn, "250 OK\r\n")
            elif upper.startswith("RCPT TO:"):
                transcript["rcpt_to"] = line[len("RCPT TO:"):].strip().strip("<>")
                send(conn, "250 OK\r\n")
            elif upper == "DATA":
                send(conn, "354 End data with <CR><LF>.<CR><LF>\r\n")
                data, buf = read_until_dot(conn, buf)
                transcript["data"] = data
                send(conn, "250 OK queued\r\n")
            elif upper == "QUIT":
                send(conn, "221 Bye\r\n")
                break
            else:
                send(conn, "500 Unknown command\r\n")
    except Exception as exc:
        transcript["error"] = str(exc)
    finally:
        try:
            if conn is not None:
                conn.close()
        except Exception:
            pass
        listener.close()
        with open(args.out, "w", encoding="utf-8") as f:
            json.dump(transcript, f)
    return 0


if __name__ == "__main__":
    sys.exit(main())
