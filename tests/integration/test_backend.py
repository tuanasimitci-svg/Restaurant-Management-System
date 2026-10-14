"""Real MariaDB tests. Committed UUID fixtures and cleanup require explicit opt-in.

Never import/reseed/drop a schema. Every mutation targets newly created fixture IDs.
"""
import argparse
import hashlib
import io
import json
import sys
import threading
import time
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))
from app import create_app
from app.db import all_rows, connect, one
from werkzeug.security import generate_password_hash

TABLE_KEYS = {"Customers": "customer_id", "Restaurant_Tables": "table_id", "Employees": "employee_id",
              "Menu_Items": "menu_item_id", "Reservations": "reservation_id", "Orders": "order_id",
              "Order_Items": "order_id,line_number", "Payments": "payment_id", "Reservation_Orders": "reservation_id"}
APP = None
OBSERVATIONS = []


def db_connection():
    with APP.app_context():
        return connect()


def fingerprint():
    connection = db_connection()
    try:
        with connection.cursor() as c:
            data = {table: all_rows(c, f"SELECT * FROM {table} ORDER BY {key}") for table, key in TABLE_KEYS.items()}
        return hashlib.sha256(json.dumps(data, default=str, sort_keys=True).encode()).hexdigest()
    finally:
        connection.rollback()
        connection.close()


class BackendTests(unittest.TestCase):
    def setUp(self):
        self.tag = "T3-" + uuid4().hex[:16]
        self.username = self.tag.lower()
        self.password = uuid4().hex
        self.account_ids = []
        self.client = APP.test_client()
        self.customer = self.waiter = self.cashier = self.menu = None
        self.tables = []
        self.addCleanup(self.cleanup_fixtures)
        self.user_id = self.create_test_account(self.username, self.password, "ADMIN")
        self.authenticate_client()
        self.customer = self.api("POST", "/customers", {"first_name": self.tag, "last_name": "Fixture", "email": self.tag + "@example.test"}, 201)["customer_id"]
        self.waiter = self.api("POST", "/employees", {"employee_code": self.tag + "-W", "first_name": "Test", "last_name": "Waiter", "role": "WAITER", "hired_on": "2026-01-01"}, 201)["employee_id"]
        self.cashier = self.api("POST", "/employees", {"employee_code": self.tag + "-C", "first_name": "Test", "last_name": "Cashier", "role": "CASHIER", "hired_on": "2026-01-01"}, 201)["employee_id"]
        self.menu = self.api("POST", "/menu-items", {"item_code": self.tag, "item_name": "Test soup", "category": "Test", "current_price": "12.50"}, 201)["menu_item_id"]
        connection = db_connection()
        try:
            with connection.cursor() as c:
                used = {row["table_number"] for row in all_rows(c, "SELECT table_number FROM Restaurant_Tables")}
                numbers = [number for number in range(55000, 55999) if number not in used][:2]
                if len(numbers) < 2:
                    raise RuntimeError("No free fixture table numbers")
                for number in numbers:
                    c.execute("INSERT INTO Restaurant_Tables (table_number,capacity) VALUES (%s,4)", (number,))
                    self.tables.append(c.lastrowid)
            connection.commit()
        finally:
            connection.close()

    def cleanup_fixtures(self):
        connection = db_connection()
        try:
            with connection.cursor() as c:
                # IDs derive only from this test's newly created customer; never from a seed ID.
                orders = all_rows(c, "SELECT order_id FROM Orders WHERE customer_id=%s FOR UPDATE", (self.customer,))
                for row in orders:
                    oid = row["order_id"]
                    c.execute("DELETE a FROM Payment_Actors a JOIN Payments p ON p.payment_id=a.payment_id WHERE p.order_id=%s", (oid,))
                    c.execute("DELETE FROM Payments WHERE order_id=%s", (oid,))
                    c.execute("DELETE FROM Reservation_Orders WHERE order_id=%s", (oid,))
                    # Fixture-only reset is necessary for the immutable-terminal-item trigger.
                    c.execute("UPDATE Orders SET status='OPEN',closed_at=NULL WHERE order_id=%s", (oid,))
                    c.execute("DELETE FROM Order_Items WHERE order_id=%s", (oid,))
                    c.execute("DELETE FROM Orders WHERE order_id=%s", (oid,))
                c.execute("DELETE FROM Reservations WHERE customer_id=%s", (self.customer,))
                for tid in self.tables:
                    c.execute("DELETE FROM Restaurant_Tables WHERE table_id=%s", (tid,))
                c.execute("DELETE FROM Menu_Items WHERE menu_item_id=%s", (self.menu,))
                for uid in self.account_ids:
                    c.execute("DELETE FROM User_Accounts WHERE user_id=%s", (uid,))
                for eid in (self.waiter, self.cashier):
                    c.execute("DELETE FROM Employees WHERE employee_id=%s", (eid,))
                c.execute("DELETE FROM Customers WHERE customer_id=%s", (self.customer,))
            connection.commit()
        except Exception:
            connection.rollback()
            raise
        finally:
            connection.close()

    def api(self, method, path, data=None, expected=200):
        response = self.client.open("/api" + path, method=method, json=data, headers={"X-CSRF-Token": self.csrf})
        self.assertEqual(response.status_code, expected, response.get_json())
        if expected == 204:
            return None
        value = response.get_json()
        return value.get("data", value)

    def create_test_account(self, name, password, role, employee_id=None):
        conn = db_connection()
        try:
            with conn.cursor() as c:
                c.execute("INSERT INTO User_Accounts (username,password_hash,account_role,employee_id) VALUES (%s,%s,%s,%s)",
                          (name, generate_password_hash(password, method="scrypt"), role, employee_id))
                identifier = c.lastrowid
                self.account_ids.append(identifier)
            conn.commit()
            return identifier
        finally:
            conn.close()

    def authenticate_client(self, client=None, name=None, password=None, role="ADMIN"):
        client = client or self.client
        token = client.open("/api/auth/csrf").get_json()["data"]["csrf_token"]
        result = client.open("/api/auth/login", method="POST", json={"username": name or self.username, "password": password or self.password, "role": role}, headers={"X-CSRF-Token": token})
        self.assertEqual(result.status_code, 200, result.get_json())
        csrf = result.get_json()["data"]["csrf_token"]
        if client is self.client:
            self.csrf = csrf
        return csrf

    def booking(self, **overrides):
        return {"customer_id": self.customer, "table_id": self.tables[0], "starts_at": "2045-04-01T18:00:00",
                "ends_at": "2045-04-01T20:00:00", "party_size": 2, **overrides}

    def order(self, **overrides):
        return self.api("POST", "/orders", {"customer_id": self.customer, "employee_id": self.waiter,
                        "order_type": "TAKEAWAY", **overrides}, 201)

    def billed(self):
        order = self.order(items=[{"menu_item_id": self.menu, "quantity": 2}])
        self.api("POST", f"/orders/{order['order_id']}/bill", {})
        return order["order_id"]

    def payment(self, oid, amount="25.00", reference=None):
        return {"order_id": oid, "employee_id": self.cashier, "amount": amount,
                "method": "CARD", "payment_reference": reference or self.tag + "-P"}

    def race(self, calls, lock_sql, lock_id):
        clients = [APP.test_client() for _ in calls]
        tokens = [self.authenticate_client(client) for client in clients]
        holder = db_connection()
        with holder.cursor() as c:
            c.execute(lock_sql, (lock_id,))
        barrier = threading.Barrier(len(calls) + 1)

        def run(call, client, csrf):
            barrier.wait(timeout=5)
            method, path, payload = call
            r = client.open("/api" + path, method=method, json=payload, headers={"X-CSRF-Token": csrf})
            return r.status_code, r.get_json()

        try:
            with ThreadPoolExecutor(max_workers=len(calls)) as pool:
                futures = [pool.submit(run, call, client, csrf) for call, client, csrf in zip(calls, clients, tokens)]
                barrier.wait(timeout=5)
                time.sleep(0.2)
                waited = all(not f.done() for f in futures)
                holder.rollback()
                results = [f.result(timeout=15) for f in futures]
                self.assertTrue(waited, "Requests must wait while parent lock is held")
        finally:
            holder.rollback()
            holder.close()
        OBSERVATIONS.append({"test": self.id().split(".")[-1], "requests_waited_for_parent_lock": True,
                             "status_codes": [r[0] for r in results]})
        return results

    def test_database_connection(self):
        result = self.api("GET", "/health")
        self.assertEqual(result["status"], "ok")
        self.assertEqual(result["database_name"], "restaurant_management_db")
        self.assertIsInstance(result["server_version"], str)
        self.assertTrue(result["server_version"].strip())

    def test_customer_crud_and_duplicate(self):
        row = self.api("GET", f"/customers/{self.customer}")
        self.assertEqual(row["first_name"], self.tag)
        self.api("PATCH", f"/customers/{self.customer}", {"last_name": "Changed"})
        self.assertEqual(self.api("GET", f"/customers/{self.customer}")["last_name"], "Changed")
        self.api("POST", "/customers", {"first_name": "Duplicate", "last_name": "Test", "email": self.tag + "@example.test"}, 409)
        self.api("DELETE", f"/customers/{self.customer}", expected=204)
        self.api("GET", f"/customers/{self.customer}", expected=404)

    def test_parameterized_customer_input(self):
        literal = "Robert'); DROP TABLE Customers; --"
        self.api("PATCH", f"/customers/{self.customer}", {"first_name": literal})
        self.assertEqual(self.api("GET", f"/customers/{self.customer}")["first_name"], literal)

    def test_reservation_create_overlap_capacity_back_to_back(self):
        first = self.api("POST", "/reservations", self.booking(), 201)
        self.api("POST", "/reservations", self.booking(starts_at="2045-04-01T19:00:00"), 409)
        self.api("POST", "/reservations", self.booking(table_id=self.tables[1], party_size=5), 409)
        self.api("POST", "/reservations", self.booking(starts_at="2045-04-01T20:00:00", ends_at="2045-04-01T21:00:00"), 201)
        self.api("PATCH", f"/reservations/{first['reservation_id']}", {"party_size": 4})
        self.api("POST", f"/reservations/{first['reservation_id']}/cancel", {})
        self.api("PATCH", f"/reservations/{first['reservation_id']}", {"notes": "Invalid terminal edit"}, 409)

    def test_reschedule_and_table_commitments(self):
        booking = self.api("POST", "/reservations", self.booking(), 201)
        self.api("PATCH", f"/tables/{self.tables[0]}", {"capacity": 1}, 409)
        self.api("PATCH", f"/tables/{self.tables[0]}", {"is_active": False}, 409)
        self.api("PATCH", f"/reservations/{booking['reservation_id']}", {"table_id": self.tables[1]})
        self.api("PATCH", f"/tables/{self.tables[0]}", {"is_active": False})
        self.api("POST", "/reservations", self.booking(), 409)

    def test_order_items_and_trigger_totals(self):
        oid = self.order()["order_id"]
        row = self.api("POST", f"/orders/{oid}/items", {"menu_item_id": self.menu, "quantity": 2}, 201)
        self.assertEqual(row["total_amount"], "25.00")
        line = row["items"][0]["line_number"]
        self.api("PATCH", f"/menu-items/{self.menu}", {"current_price": "20.00"})
        row = self.api("PATCH", f"/orders/{oid}/items/{line}", {"quantity": 3})
        self.assertEqual(row["total_amount"], "37.50")
        self.assertEqual(row["items"][0]["unit_price"], "12.50")
        row = self.api("POST", f"/orders/{oid}/items", {"menu_item_id": self.menu, "quantity": 1}, 201)
        self.assertEqual(row["total_amount"], "57.50")
        row = self.api("DELETE", f"/orders/{oid}/items/{line}")
        self.assertEqual(row["total_amount"], "20.00")

    def test_payment_partial_overpay_idempotency_and_closure(self):
        oid = self.billed()
        self.api("POST", "/payments", self.payment(oid, "25.01"), 409)
        self.api("POST", "/payments", self.payment(oid, "10.00"), 201)
        self.api("POST", "/payments", self.payment(oid, "10.00"), 200)
        self.api("POST", "/payments", self.payment(oid, "11.00"), 409)
        self.api("POST", f"/orders/{oid}/cancel", {}, 409)
        self.assertEqual(self.api("GET", f"/orders/{oid}")["balance_due"], "15.00")
        self.api("POST", "/payments", self.payment(oid, "15.00", self.tag + "-P2"), 201)
        row = self.api("GET", f"/orders/{oid}")
        self.assertEqual((row["status"], row["balance_due"], len(row["payments"])), ("CLOSED", "0.00", 2))
        self.api("POST", "/payments", self.payment(oid, "1.00", self.tag + "-P3"), 409)

    def test_order_terminal_and_billing_rules(self):
        oid = self.order()["order_id"]
        self.api("POST", f"/orders/{oid}/bill", {}, 409)
        self.api("POST", "/payments", self.payment(oid), 409)
        self.api("POST", f"/orders/{oid}/cancel", {})
        self.api("POST", f"/orders/{oid}/items", {"menu_item_id": self.menu, "quantity": 1}, 409)
        billed = self.billed()
        for method, path, payload in [("POST", f"/orders/{billed}/items", {"menu_item_id": self.menu,"quantity": 1}),
                                     ("PATCH", f"/orders/{billed}/items/1", {"quantity": 3}),
                                     ("DELETE", f"/orders/{billed}/items/1", None)]:
            self.api(method, path, payload, 409)

    def test_reservation_order_fulfillment(self):
        booking = self.api("POST", "/reservations", self.booking(), 201)
        oid = self.order(order_type="DINE_IN", table_id=self.tables[0], reservation_id=booking["reservation_id"], items=[{"menu_item_id": self.menu,"quantity": 2}])["order_id"]
        self.order_reject_same_table()
        self.api("POST", f"/reservations/{booking['reservation_id']}/cancel", {}, 409)
        self.api("POST", f"/orders/{oid}/bill", {})
        self.api("POST", "/payments", self.payment(oid), 201)
        rows = self.api("GET", "/reservations?limit=500")
        linked = next(row for row in rows if row["reservation_id"] == booking["reservation_id"])
        self.assertEqual(linked["status"], "COMPLETED")

    def order_reject_same_table(self):
        self.api("POST", "/orders", {"customer_id": self.customer,"employee_id": self.waiter,
                                      "order_type": "DINE_IN","table_id": self.tables[0]}, 409)

    def test_order_transaction_rollback_after_trigger_error(self):
        self.api("PATCH", f"/menu-items/{self.menu}", {"is_available": False})
        # Rejected after Orders INSERT: must roll back header and trigger effects together.
        self.api("POST", "/orders", {"customer_id": self.customer,"employee_id": self.waiter,"order_type": "TAKEAWAY",
                  "items": [{"menu_item_id": self.menu,"quantity": 2}]}, 422)
        connection = db_connection()
        try:
            with connection.cursor() as c:
                self.assertEqual(one(c,"SELECT COUNT(*) AS n FROM Orders WHERE customer_id=%s",(self.customer,))["n"],0)
        finally:
            connection.close()

    def test_rollback_multi_line_creation(self):
        self.api("POST", "/orders", {"customer_id": self.customer,"employee_id": self.waiter,"order_type": "TAKEAWAY",
                  "items": [{"menu_item_id": self.menu,"quantity": 2},{"menu_item_id": 18446744073709551615,"quantity": 1}]},422)
        connection = db_connection()
        try:
            with connection.cursor() as c:
                self.assertEqual(one(c,"SELECT COUNT(*) AS n FROM Orders WHERE customer_id=%s",(self.customer,))["n"],0)
        finally:
            connection.close()

    def test_concurrent_reservations(self):
        results = self.race([("POST","/reservations", self.booking()),
                             ("POST","/reservations", self.booking(starts_at="2045-04-01T19:00:00",ends_at="2045-04-01T21:00:00"))],
                            "SELECT table_id FROM Restaurant_Tables WHERE table_id=%s FOR UPDATE",self.tables[0])
        self.assertEqual(sorted(r[0] for r in results), [201,409])

    def test_concurrent_payments(self):
        oid = self.billed()
        results = self.race([("POST","/payments",self.payment(oid,"20.00",self.tag+"-P1")),
                             ("POST","/payments",self.payment(oid,"20.00",self.tag+"-P2"))],
                            "SELECT order_id FROM Orders WHERE order_id=%s FOR UPDATE",oid)
        self.assertEqual(sorted(r[0] for r in results),[201,409])
        self.assertEqual(self.api("GET",f"/orders/{oid}")["paid_amount"],"20.00")

    def test_concurrent_item_insertions(self):
        oid = self.order()["order_id"]
        call = ("POST",f"/orders/{oid}/items",{"menu_item_id":self.menu,"quantity":1})
        results = self.race([call,call],"SELECT order_id FROM Orders WHERE order_id=%s FOR UPDATE",oid)
        self.assertEqual([r[0] for r in results],[201,201])
        row = self.api("GET",f"/orders/{oid}")
        self.assertEqual(row["total_amount"],"25.00")
        self.assertEqual([i["line_number"] for i in row["items"]],[1,2])

    def test_api_errors_and_whitelisted_fields(self):
        self.api("POST","/customers",{},422)
        self.api("POST","/customers",{"first_name":"","last_name":"Test"},422)
        self.api("POST","/orders",{"employee_id":True,"order_type":"TAKEAWAY"},422)
        self.api("POST","/payments",self.payment(123,25.0),422)
        self.api("PATCH",f"/menu-items/{self.menu}",{"current_price":"NaN"},422)
        self.api("PATCH",f"/customers/{self.customer}",{"customer_id":1},422)
        self.api("GET","/customers?limit=-1",expected=422)
        self.api("GET","/missing",expected=404)
        self.api("PUT",f"/customers/{self.customer}",{},405)
        r = self.client.post("/api/customers",data="{broken",content_type="application/json",headers={"X-CSRF-Token":self.csrf})
        self.assertEqual(r.status_code,400)
        self.assertIn("error",r.get_json())

    def test_reports_and_read_endpoints(self):
        for path in ("/customers","/employees","/menu-items","/tables","/reservations","/orders","/payments",
                     "/reports/daily-sales","/reports/top-items"):
            self.api("GET",path)
        revenue = self.api("GET","/reports/revenue?start=2026-10-09T00:00:00&end=2026-10-11T00:00:00")
        self.assertEqual(revenue["total_revenue"],"1565.00")
        self.api("GET",f"/tables/{self.tables[0]}/availability?starts_at=2045-04-01T18:00:00&ends_at=2045-04-01T20:00:00")
        self.api("GET","/reports/revenue?start=invalid",expected=422)

    def test_menu_employee_management_and_fk_delete(self):
        self.api("PATCH",f"/employees/{self.waiter}",{"last_name":"Changed"})
        self.api("GET",f"/employees/{self.waiter}")
        self.api("PATCH",f"/menu-items/{self.menu}",{"description":"Updated description"})
        self.api("GET",f"/menu-items/{self.menu}")
        self.order(items=[{"menu_item_id":self.menu,"quantity":1}])
        self.api("DELETE",f"/customers/{self.customer}",expected=409)
        self.api("DELETE",f"/menu-items/{self.menu}",expected=409)
        self.api("DELETE",f"/employees/{self.waiter}",expected=409)
        self.api("DELETE",f"/employees/{self.cashier}",expected=204)

    def test_concurrent_payment_reference_replay(self):
        oid = self.billed()
        call = ("POST", "/payments", self.payment(oid))
        results = self.race([call, call], "SELECT order_id FROM Orders WHERE order_id=%s FOR UPDATE", oid)
        self.assertEqual(sorted(r[0] for r in results), [200, 201])
        self.assertEqual(len(self.api("GET", f"/orders/{oid}")["payments"]), 1)

    def test_concurrent_billing_and_item_update(self):
        oid = self.order(items=[{"menu_item_id": self.menu, "quantity": 2}])["order_id"]
        results = self.race([("POST", f"/orders/{oid}/bill", {}),
                             ("PATCH", f"/orders/{oid}/items/1", {"quantity": 4})],
                            "SELECT order_id FROM Orders WHERE order_id=%s FOR UPDATE", oid)
        self.assertEqual(results[0][0], 200)
        self.assertIn(results[1][0], (200, 409))
        row = self.api("GET", f"/orders/{oid}")
        self.assertEqual(row["status"], "BILLED")
        self.assertEqual(row["total_amount"], "50.00" if results[1][0] == 200 else "25.00")

    def test_reservation_update_failure_rollback(self):
        first = self.api("POST", "/reservations", self.booking(), 201)
        self.api("POST", "/reservations", self.booking(starts_at="2045-04-01T20:00:00", ends_at="2045-04-01T22:00:00"), 201)
        self.api("PATCH", f"/reservations/{first['reservation_id']}", {"ends_at": "2045-04-01T21:00:00"}, 409)
        rows = self.api("GET", "/reservations?limit=500")
        row = next(r for r in rows if r["reservation_id"] == first["reservation_id"])
        self.assertEqual(row["ends_at"], "2045-04-01T20:00:00")
        self.api("POST", "/reservations", self.booking(ends_at="2045-04-01T17:00:00"), 422)

    def test_booking_order_mismatch_and_cancellation(self):
        booking = self.api("POST", "/reservations", self.booking(), 201)
        self.api("POST", "/orders", {"customer_id": self.customer, "employee_id": self.waiter,
                  "order_type": "DINE_IN", "table_id": self.tables[1], "reservation_id": booking["reservation_id"]}, 409)
        oid = self.order(order_type="DINE_IN", table_id=self.tables[0], reservation_id=booking["reservation_id"])["order_id"]
        self.api("POST", f"/orders/{oid}/cancel", {})
        row = next(r for r in self.api("GET", "/reservations?limit=500") if r["reservation_id"] == booking["reservation_id"])
        self.assertEqual(row["status"], "CANCELLED")

    def test_employee_activity_and_role(self):
        self.api("POST", "/orders", {"customer_id": self.customer, "employee_id": self.cashier, "order_type": "TAKEAWAY"}, 201)
        self.api("PATCH", f"/employees/{self.waiter}", {"is_active": False})
        self.api("POST", "/orders", {"customer_id": self.customer, "employee_id": self.waiter, "order_type": "TAKEAWAY"}, 409)
        self.api("PATCH", f"/employees/{self.waiter}", {"is_active": True})
        oid = self.billed()
        self.api("PATCH", f"/employees/{self.cashier}", {"is_active": False})
        self.api("POST", "/payments", self.payment(oid), 409)

    def test_database_scope_and_unavailable_error(self):
        with self.assertRaises(ValueError):
            create_app({"DB_NAME": "employee_db"})
        broken = create_app({"TESTING": True, "DB_PORT": 1, "DB_CONNECT_TIMEOUT": 1})
        broken_client = broken.test_client()
        # Preserve the real signed session; do not bypass authentication.
        broken_client.set_cookie("session", self.client.get_cookie("session").value)
        response = broken_client.get("/api/health")
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json["error"]["code"], "database_unavailable")
        self.assertNotIn("password", json.dumps(response.json).lower())


class RecordedResult(unittest.TextTestResult):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,**kwargs)
        self.records=[]

    def addSuccess(self,test):
        super().addSuccess(test)
        self.records.append({"test":test.id(),"status":"PASS"})

    def addFailure(self,test,err):
        super().addFailure(test,err)
        self.records.append({"test":test.id(),"status":"FAIL","exception_type":err[0].__name__})

    def addError(self,test,err):
        super().addError(test,err)
        self.records.append({"test":test.id(),"status":"ERROR","exception_type":err[0].__name__})


if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--allow-fixture-commit-and-cleanup",action="store_true")
    args=parser.parse_args()
    if not args.allow_fixture_commit_and_cleanup:
        parser.error("Explicit approval required for committing/cleaning only new test fixtures")
    APP=create_app({"TESTING":True,"LOGIN_IP_LIMIT":1000})
    before=fingerprint()
    stream=io.StringIO()
    result=unittest.TextTestRunner(stream=stream,verbosity=2,resultclass=RecordedResult).run(unittest.defaultTestLoader.loadTestsFromTestCase(BackendTests))
    after=fingerprint()
    output=stream.getvalue()
    print(output)
    report={"engine":"MariaDB 10.4.32","tests_run":result.testsRun,"failures":len(result.failures),
            "errors":len(result.errors),"before_sha256":before,"after_sha256":after,"dataset_preserved":before==after,
            "results":result.records,"concurrency_observations":OBSERVATIONS}
    target=ROOT/"docs"/"backend_test_results"
    target.mkdir(exist_ok=True)
    (target/"summary.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
    (target/"unittest.txt").write_text(output,encoding="utf-8")
    sys.exit(0 if result.wasSuccessful() and before==after else 1)
