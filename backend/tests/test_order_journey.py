"""One order, all the way, over real connections.

Checkout, then the emails leave through a real SMTP session (STARTTLS, login)
and the order reaches a courier that answers as Bosta's public docs say it
does: it refuses an unknown city, a short address line or a missing API
version, and posts its updates with a numeric tracking number. Nothing of ours
is replaced; only the two outside parties are stand-ins.
"""

from __future__ import annotations

import asyncio
import base64
import email
import json
import os
import shutil
import socketserver
import ssl
import subprocess
import threading
from email import policy
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from types import SimpleNamespace
from urllib.parse import parse_qs, urlparse

import pytest
from pydantic import SecretStr

from app.core import egypt
from app.integrations import bosta
from tests.test_api import create_product
from tests.test_courier_and_alerts import _with
from tests.test_order_fulfilment import SHIPPING, _admin_headers

# https://app.bosta.co/api/v2/cities, Egypt, read 16 December 2026.
BOSTA_CITIES = set(
    "Alexandria,Assuit,Aswan,Bani Suif,Behira,Cairo,Dakahlia,Damietta,El Kalioubia,Fayoum,"
    "Gharbia,Giza,Ismailia,Kafr Alsheikh,Luxor,Matrouh,Menya,Monufia,New Valley,North Coast,"
    "North Sinai,Port Said,Qena,Red Sea,Sharqia,Sohag,South Sinai,Suez".split(",")
)
TRACKING = 48089608


def test_every_governorate_is_a_city_bosta_knows():
    for name in egypt.GOVERNORATES:
        assert bosta._drop_off({"region": name, "city": "x"})["city"] in BOSTA_CITIES, name


def test_the_customers_area_reaches_the_courier():
    sent = bosta._drop_off(
        {"region": "Giza", "city": "Dokki", "address_line1": "12 Test Road", "address_line2": "3B"}
    )
    assert sent == {"city": "Giza", "firstLine": "Dokki, 12 Test Road", "secondLine": "3B"}


def test_a_parcel_coming_back_is_not_out_for_delivery():
    assert bosta.next_status("processing", "41", "SEND") == "shipped"
    assert bosta.next_status("processing", "41", "RTO") is None


class _Mail(socketserver.StreamRequestHandler):
    """Just enough of a mail server, strict about TLS and login."""

    def handle(self) -> None:
        tls = signed_in = False

        def say(line: str) -> None:
            self.wfile.write(line.encode() + b"\r\n")

        say("220 mail.test")
        while line := self.rfile.readline():
            words = line.decode().strip().split(" ")
            verb = words[0].upper()
            if verb == "EHLO":
                say("250-mail.test")
                say("250 AUTH PLAIN" if tls else "250 STARTTLS")
            elif verb == "STARTTLS":
                say("220 go")
                self.request = self.server.tls.wrap_socket(self.request, server_side=True)
                self.rfile = self.request.makefile("rb")
                self.wfile = self.request.makefile("wb", buffering=0)
                tls = True
            elif verb == "AUTH":
                given = base64.b64decode(words[2]).decode().split("\0")
                signed_in = tls and given[1:] == ["shop@crew.test", "app-password"]
                say("235 ok" if signed_in else "535 no")
            elif verb == "DATA":
                say("354 go")
                body = b""
                while (part := self.rfile.readline()) != b".\r\n":
                    body += part
                self.server.inbox.append(email.message_from_bytes(body, policy=policy.default))
                say("250 taken")
            elif verb == "QUIT":
                say("221 bye")
                return
            else:
                say("250 ok" if signed_in else "530 log in first")


class _Courier(BaseHTTPRequestHandler):
    def do_POST(self) -> None:
        url = urlparse(self.path)
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        address = body["dropOffAddress"]
        problem = None
        if url.path != "/deliveries" or parse_qs(url.query).get("apiVersion") != ["1"]:
            problem = "unknown endpoint"
        elif self.headers["Authorization"] != "bosta-key":
            problem = "unauthorized"
        elif address["city"] not in BOSTA_CITIES:
            problem = "City Not Found"
        elif len(address["firstLine"]) <= 5:
            problem = "address too short"
        self.server.seen.append((problem, body))
        answer = {"success": not problem, "message": problem}
        if not problem:
            answer["data"] = {"trackingNumber": str(TRACKING)}
        data = json.dumps(answer).encode()
        self.send_response(400 if problem else 201)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *args) -> None:
        pass


@pytest.fixture
def outside(tmp_path, monkeypatch):
    """The mail server and the courier, listening on this machine."""
    openssl = shutil.which("openssl")
    if not openssl:
        pytest.skip("openssl makes the test certificate")
    cert, key = tmp_path / "cert.pem", tmp_path / "key.pem"
    settings = tmp_path / "openssl.cnf"
    settings.write_text("[req]\ndistinguished_name = name\n[name]\n")
    subprocess.run(
        [openssl, "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1"]
        + ["-keyout", str(key), "-out", str(cert), "-subj", "/CN=localhost"]
        + ["-addext", "subjectAltName=DNS:localhost"],
        check=True,
        capture_output=True,
        # Its own settings file: the machine's may be missing.
        env={**os.environ, "OPENSSL_CONF": str(settings)},
    )
    monkeypatch.setenv("SSL_CERT_FILE", str(cert))
    mail = socketserver.ThreadingTCPServer(("127.0.0.1", 0), _Mail)
    mail.daemon_threads = True
    mail.inbox = []
    mail.tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    mail.tls.load_cert_chain(cert, key)
    courier = ThreadingHTTPServer(("127.0.0.1", 0), _Courier)
    courier.seen = []
    for server in (mail, courier):
        threading.Thread(target=server.serve_forever, daemon=True).start()
    yield SimpleNamespace(mail=mail, courier=courier)
    for server in (mail, courier):
        server.shutdown()
        server.server_close()


async def test_an_order_from_checkout_to_the_door(client, outside, monkeypatch):
    sessions = client._transport.app.state.test_sessions
    monkeypatch.setattr("app.db.session.SessionFactory", sessions)
    _with(
        client,
        email_mode="smtp",
        smtp_host="localhost",
        smtp_port=outside.mail.server_address[1],
        smtp_username="shop@crew.test",
        smtp_password=SecretStr("app-password"),
        bosta_api_key=SecretStr("bosta-key"),
        bosta_api_url=f"http://127.0.0.1:{outside.courier.server_address[1]}",
        bosta_webhook_secret=SecretStr("s3cret"),
    )
    inbox = outside.mail.inbox
    product_id, _ = await create_product(client)
    line = {"product_id": str(product_id), "size": "M", "color": "Black", "quantity": 1}
    await client.post("/api/v1/cart/items", json=line)
    checkout = await client.post(
        "/api/v1/checkout",
        headers={"Idempotency-Key": "journey-000000001"},
        json={"lines": [line], "shipping": {**SHIPPING, "city": "Banha", "region": "Qalyubia"}},
    )
    assert checkout.status_code == 201, checkout.text
    order = checkout.json()
    reference = order["id"].replace("-", "")[:8].upper()

    # The customer has the first email; the courier has the parcel.
    assert [(m["To"], m["Subject"]) for m in inbox] == [
        (SHIPPING["email"], f"We've got your order {reference}"),
        ("shop@crew.test", f"New order {reference}"),
    ]
    await asyncio.gather(*bosta._pending)
    ((problem, parcel),) = outside.courier.seen
    assert problem is None
    assert parcel["businessReference"] == order["id"]
    assert parcel["cod"] == order["total_minor"] / 100
    assert parcel["dropOffAddress"]["city"] == "El Kalioubia"
    assert parcel["dropOffAddress"]["firstLine"] == "Banha, 12 Test Road"

    # The crew confirms it; then Bosta's own updates carry it to the door.
    admin = await _admin_headers(client)
    confirmed = await client.patch(
        f"/api/v1/admin/orders/{order['id']}/status", json={"status": "processing"}, headers=admin
    )
    assert confirmed.status_code == 200, confirmed.text
    for state in (10, 21, 24, 41, 45):
        update = await client.post(
            "/api/v1/webhooks/bosta",
            json={
                "_id": "15LmfpKYp0YILntA3jbyd",
                "trackingNumber": TRACKING,
                "state": state,
                "type": "SEND",
                "timeStamp": 1689252908261,
                "numberOfAttempts": 0,
            },
            headers={"Authorization": "s3cret"},
        )
        assert update.status_code == 204, update.text

    # The customer's own page agrees, and so does their inbox.
    tracked = (await client.get(f"/api/v1/orders/{order['id']}")).json()
    assert tracked["status"] == "delivered"
    assert [m["Subject"] for m in inbox if m["To"] == SHIPPING["email"]] == [
        f"We've got your order {reference}",
        f"Your order {reference} is confirmed",
        f"Your order {reference} is out for delivery",
        f"Your order {reference} was delivered",
    ]
