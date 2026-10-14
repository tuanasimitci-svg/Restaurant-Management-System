"""Real DB/session/CSRF regressions; only owned fixtures may be committed/cleaned."""
import argparse
import io
import json
import unittest
from unittest.mock import patch
import pymysql
from pathlib import Path
from uuid import uuid4

import test_backend as base
from app.auth import POLICY
from app.db import all_rows, one


class RoleTests(base.BackendTests):
    def staff(self, employee=None):
        account = self.tag.lower() + "-s"
        password = uuid4().hex
        uid = self.create_test_account(account, password, "STAFF", employee or self.waiter)
        client = base.APP.test_client()
        token = self.authenticate_client(client, account, password, "STAFF")
        return client, token, uid

    def test_anonymous_api_matrix_and_page_redirects(self):
        client = base.APP.test_client()
        routes = [r for r in base.APP.url_map.iter_rules() if r.endpoint.startswith("api.")]
        for rule in routes:
            url = str(rule).replace("<int:identifier>", str(self.customer)).replace("<int:line>", "1").replace("<int:employee_id>", str(self.waiter))
            for method in rule.methods - {"HEAD", "OPTIONS"}:
                response = client.open(url, method=method, json={} if method != "GET" else None)
                self.assertEqual(response.status_code, 401, (method, url))
        for page in ("/", "/dashboard", "/tables", "/reports", "/employees"):
            self.assertEqual(client.get(page).status_code, 302)
        self.assertIn("Yönetici Girişi", client.get("/login").get_data(as_text=True))

    def test_policy_covers_all_operation_endpoints(self):
        names = {r.endpoint.removeprefix("api.") for r in base.APP.url_map.iter_rules() if r.endpoint.startswith("api.")}
        self.assertEqual(names, set(POLICY))

    def test_staff_admin_denials_and_turkish_navigation(self):
        client, token, uid = self.staff()
        paths = [("GET", "/reports/revenue"), ("GET", "/employees"), ("POST", "/employees"),
                 ("GET", "/reports/daily-sales"), ("GET", "/reports/top-items"),
                 ("GET", f"/employees/{self.waiter}"), ("PATCH", f"/employees/{self.waiter}"), ("DELETE", f"/employees/{self.waiter}"),
                 ("PATCH", f"/menu-items/{self.menu}"), ("POST", "/menu-items"),
                 ("DELETE", f"/menu-items/{self.menu}"), ("PATCH", f"/tables/{self.tables[0]}"),
                 ("DELETE", f"/customers/{self.customer}"), ("GET", "/payments")]
        for method, path in paths:
            r = client.open("/api" + path, method=method, json={} if method != "GET" else None, headers={"X-CSRF-Token": token})
            self.assertEqual(r.status_code, 403, path)
        html = client.get("/tables").get_data(as_text=True)
        self.assertIn('<html lang="tr">', html)
        self.assertIn('href="/orders"', html)
        self.assertNotIn('href="/reports"', html)
        self.assertNotIn('href="/employees"', html)
        for path in ("/dashboard", "/reports", "/menu", "/employees", "/customers"):
            self.assertEqual(client.get(path).status_code, 403)
        options = client.get("/api/employee-options").json["data"]
        self.assertEqual([r["employee_id"] for r in options], [self.waiter])
        self.assertNotIn("email", options[0])
        self.assertEqual(client.get("/api/health").json["data"], {"status": "ok"})

    def test_csrf_login_logout_and_mutation(self):
        new = base.APP.test_client()
        self.assertEqual(new.post("/api/auth/login", json={}).status_code, 403)
        self.assertEqual(self.client.post("/api/customers", json={}).status_code, 403)
        self.assertEqual(self.client.post("/api/auth/logout", json={}).status_code, 403)
        self.assertEqual(self.client.post("/api/customers", json={}, headers={"X-CSRF-Token": self.csrf, "Origin": "https://invalid.example"}).status_code, 403)

    def test_wrong_role_and_password_hash(self):
        client = base.APP.test_client()
        csrf = client.get("/api/auth/csrf").json["data"]["csrf_token"]
        r = client.post("/api/auth/login", json={"username": self.username, "password": self.password, "role": "STAFF"}, headers={"X-CSRF-Token": csrf})
        self.assertEqual(r.status_code, 401)
        self.assertEqual(client.get("/api/orders").status_code, 401)
        conn = base.db_connection()
        try:
            with conn.cursor() as c:
                hashed = one(c, "SELECT password_hash FROM User_Accounts WHERE user_id=%s", (self.user_id,))["password_hash"]
                self.assertNotEqual(hashed, self.password)
                self.assertTrue(hashed.startswith("scrypt:"))
        finally:
            conn.close()

    def test_failed_login_lockout_persisted(self):
        client = base.APP.test_client()
        csrf = client.get("/api/auth/csrf").json["data"]["csrf_token"]
        for _ in range(5):
            r = client.post("/api/auth/login", json={"username": self.username, "password": uuid4().hex, "role": "ADMIN"}, headers={"X-CSRF-Token": csrf})
            self.assertEqual(r.status_code, 401)
        r = client.post("/api/auth/login", json={"username": self.username, "password": self.password, "role": "ADMIN"}, headers={"X-CSRF-Token": csrf})
        self.assertEqual(r.status_code, 401)
        conn = base.db_connection()
        try:
            with conn.cursor() as c:
                row = one(c, "SELECT failed_login_attempts,locked_until FROM User_Accounts WHERE user_id=%s", (self.user_id,))
                self.assertEqual(row["failed_login_attempts"], 5)
                self.assertIsNotNone(row["locked_until"])
        finally:
            conn.close()

    def test_logout_revokes_copied_session(self):
        copied = base.APP.test_client()
        copied.set_cookie("session", self.client.get_cookie("session").value)
        self.api("POST", "/auth/logout", {}, 204)
        self.assertEqual(copied.get("/api/orders").status_code, 401)

    def test_session_expiry_and_cookie_tamper(self):
        with self.client.session_transaction() as sess:
            sess["expires_at"] = 1
        self.assertEqual(self.client.get("/api/orders").status_code, 401)
        altered = base.APP.test_client()
        altered.set_cookie("session", "tampered-cookie")
        self.assertEqual(altered.get("/api/orders").status_code, 401)

    def test_inactive_employee_revokes_staff(self):
        client, token, uid = self.staff()
        self.api("PATCH", f"/employees/{self.waiter}", {"is_active": False})
        self.assertEqual(client.get("/api/orders").status_code, 401)

    def test_staff_orders_booking_cash_card_and_actor(self):
        client, token, uid = self.staff()
        def call(method, path, payload=None, expected=200):
            r = client.open("/api" + path, method=method, json=payload, headers={"X-CSRF-Token": token})
            self.assertEqual(r.status_code, expected, r.json)
            return r.json["data"]
        call("POST", "/reservations", self.booking(), 201)
        bad = client.post("/api/reservations", json=self.booking(), headers={"X-CSRF-Token": token})
        self.assertEqual(bad.status_code, 409)
        self.assertIn("rezerve", bad.json["error"]["message"])
        oid = call("POST", "/orders", {"customer_id": self.customer, "employee_id": self.waiter, "order_type": "TAKEAWAY"}, 201)["order_id"]
        call("POST", f"/orders/{oid}/items", {"menu_item_id": self.menu, "quantity": 2}, 201)
        row = call("PATCH", f"/orders/{oid}/items/1", {"quantity": 3})
        self.assertEqual(row["total_amount"], "37.50")
        call("DELETE", f"/orders/{oid}/items/1")
        call("POST", f"/orders/{oid}/items", {"menu_item_id": self.menu, "quantity": 2}, 201)
        call("POST", f"/orders/{oid}/bill", {})
        for method, amount in (("CASH", "10.00"), ("CARD", "15.00")):
            payment = call("POST", "/payments", {**self.payment(oid, amount, self.tag + method), "employee_id": self.waiter, "method": method}, 201)
            attribution = self.api("GET", f"/payments/{payment['payment_id']}/attribution")
            self.assertEqual((attribution["user_id"], attribution["employee_id"]), (uid, self.waiter))
        self.assertEqual(call("GET", f"/orders/{oid}")["status"], "CLOSED")

    def test_staff_cannot_forge_employee_or_transfer(self):
        client, token, uid = self.staff()
        for path, data in (("/orders", {"employee_id": self.cashier, "order_type": "TAKEAWAY"}),
                           ("/payments", self.payment(1)),
                           ("/payments", {**self.payment(1), "employee_id": self.waiter, "method": "BANK_TRANSFER"})):
            self.assertEqual(client.post("/api" + path, json=data, headers={"X-CSRF-Token": token}).status_code, 403)

    def test_staff_unpaid_cancel_and_paid_cancel_rejected(self):
        client, token, uid = self.staff()
        oid = self.order()["order_id"]
        self.assertEqual(client.post(f"/api/orders/{oid}/cancel", json={}, headers={"X-CSRF-Token": token}).status_code, 200)
        oid = self.billed()
        self.api("POST", "/payments", self.payment(oid, "1.00"), 201)
        self.assertEqual(client.post(f"/api/orders/{oid}/cancel", json={}, headers={"X-CSRF-Token": token}).status_code, 409)

    def test_admin_actor_and_legacy_history(self):
        oid = self.billed()
        payment = self.api("POST", "/payments", self.payment(oid), 201)
        row = self.api("GET", f"/payments/{payment['payment_id']}/attribution")
        self.assertEqual((row["employee_id"], row["user_id"]), (self.cashier, self.user_id))
        conn = base.db_connection()
        try:
            with conn.cursor() as c:
                existing = one(c, "SELECT p.payment_id FROM Payments p LEFT JOIN Payment_Actors a ON a.payment_id=p.payment_id WHERE a.payment_id IS NULL ORDER BY p.payment_id LIMIT 1")
        finally:
            conn.close()
        if existing:
            self.assertIsNone(self.api("GET", f"/payments/{existing['payment_id']}/attribution")["user_id"])

    def test_cashier_staff_can_open_order_and_receive_payment(self):
        client, token, uid = self.staff(self.cashier)
        r = client.post("/api/orders", json={"customer_id": self.customer, "employee_id": self.cashier, "order_type": "TAKEAWAY", "items": [{"menu_item_id": self.menu, "quantity": 1}]}, headers={"X-CSRF-Token": token})
        self.assertEqual(r.status_code, 201)
        oid = r.json["data"]["order_id"]
        self.assertEqual(client.post(f"/api/orders/{oid}/bill", json={}, headers={"X-CSRF-Token": token}).status_code, 200)
        self.assertEqual(client.post("/api/payments", json=self.payment(oid,"12.50"), headers={"X-CSRF-Token": token}).status_code, 201)

    def test_account_constraints_on_real_database(self):
        conn = base.db_connection()
        try:
            with conn.cursor() as c:
                hashed = one(c,"SELECT password_hash FROM User_Accounts WHERE user_id=%s",(self.user_id,))["password_hash"]
                cases = [(self.username,hashed,"ADMIN",None), (self.username+"-bad",hashed,"STAFF",None),
                         (self.username+"-bad",hashed,"OTHER",None), (self.username+"-bad",None,"ADMIN",None),
                         (self.username+"-bad",hashed,"STAFF",18446744073709551615)]
                for values in cases:
                    with self.assertRaises(pymysql.MySQLError):
                        c.execute("INSERT INTO User_Accounts (username,password_hash,account_role,employee_id) VALUES (%s,%s,%s,%s)", values)
                    conn.rollback()
        finally:
            conn.rollback();conn.close()

    def test_failed_actor_insert_rolls_back_payment_and_closure(self):
        from app import services
        original = services.record_payment
        oid = self.billed()
        def fail_actor(c,data):
            row,created = original(c,data)
            c.execute("INSERT INTO Payment_Actors (payment_id,user_id) VALUES (%s,%s)",(row["payment_id"],18446744073709551615))
            return row,created
        with patch("app.routes.s.record_payment",side_effect=fail_actor):
            self.api("POST","/payments",self.payment(oid),422)
        row = self.api("GET",f"/orders/{oid}")
        self.assertEqual((row["status"],row["paid_amount"],row["payments"]),("BILLED","0.00",[]))

    def test_staff_receipt_replay_cannot_replace_admin_actor(self):
        client,token,uid=self.staff()
        oid=self.billed()
        data={**self.payment(oid),"employee_id":self.waiter}
        payment=self.api("POST","/payments",data,201)
        self.assertEqual(client.post("/api/payments",json=data,headers={"X-CSRF-Token":token}).status_code,409)
        self.assertEqual(self.api("GET",f"/payments/{payment['payment_id']}/attribution")["user_id"],self.user_id)

    def test_all_role_page_shells_and_escaped_identity(self):
        for page in ("dashboard","customers","tables","reservations","menu","orders","payments","employees","reports"):
            response=self.client.get('/'+page)
            self.assertEqual(response.status_code,200)
            self.assertIn('meta name="csrf-token"',response.get_data(as_text=True))
        client,token,uid=self.staff()
        self.api('PATCH',f'/employees/{self.waiter}',{'first_name':'<script>alert(1)</script>'})
        for page in ('tables','orders','reservations','payments'):
            response=client.get('/'+page)
            self.assertEqual(response.status_code,200)
            html=response.get_data(as_text=True)
            self.assertIn('&lt;script&gt;',html)
            self.assertNotIn('<script>alert(1)</script>',html)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--allow-fixture-commit-and-cleanup", action="store_true")
    if not parser.parse_args().allow_fixture_commit_and_cleanup:
        parser.error("Explicit owned account/payment fixture commit and cleanup approval required")
    base.APP = base.create_app({"TESTING": True, "LOGIN_IP_LIMIT": 1000})
    before = base.fingerprint()
    names = [n for n in RoleTests.__dict__ if n.startswith("test_")]
    stream = io.StringIO()
    result = unittest.TextTestRunner(stream=stream, verbosity=2).run(unittest.TestSuite(RoleTests(n) for n in names))
    after = base.fingerprint()
    target = base.ROOT / "docs/role_test_results"
    target.mkdir(exist_ok=True)
    (target / "roles.txt").write_text(stream.getvalue(), encoding="utf-8")
    (target / "roles.json").write_text(json.dumps({"tests_run": result.testsRun, "failures": len(result.failures), "errors": len(result.errors),
        "before_sha256": before, "after_sha256": after, "dataset_preserved": before == after, "mysql8_live_tested": False}, indent=2))
    print(stream.getvalue())
    raise SystemExit(0 if result.wasSuccessful() and before == after else 1)
