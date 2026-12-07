"""Item payments (migration 005) against a real, throwaway MariaDB server.

Starts its own server in a new temporary directory on a private port, loads the base
schema, seed and account migrations, and removes everything afterwards. It never
connects to a configured or shared database.

Run:  MARIADB_BIN_DIR=/opt/homebrew/opt/mariadb@10.11/bin PYTHONPATH=backend:. \
      .venv/bin/python -m unittest tests/integration/test_item_payments_mariadb.py
Skipped when no MariaDB server binary is found.
"""
import os
import shutil
import socket
import subprocess
import tempfile
import threading
import time
import unittest
from decimal import Decimal
from pathlib import Path

import pymysql

from backend.app import services as s
from backend.app.errors import APIError

ROOT = Path(__file__).resolve().parents[2]
SQL_FILES = ["database/schema_mariadb.sql", "database/baseline/seed_demo.sql",
             "database/migrations/001_user_accounts_payment_actors.sql",
             "database/migrations/002_required_password_change.sql"]


def binary(name):
    folder = os.environ.get("MARIADB_BIN_DIR")
    found = Path(folder) / name if folder else (shutil.which(name) and Path(shutil.which(name)))
    return found if found and Path(found).exists() else None


def free_port():
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        return probe.getsockname()[1]


@unittest.skipUnless(binary("mariadbd") and binary("mariadb-install-db") and binary("mariadb"),
                     "MariaDB server binaries not found (set MARIADB_BIN_DIR)")
class ItemPaymentsMariaDB(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = Path(tempfile.mkdtemp(prefix="rms-item-payments-"))
        cls.port = free_port()
        subprocess.run([str(binary("mariadb-install-db")), "--no-defaults", f"--datadir={cls.dir / 'data'}",
                        "--auth-root-authentication-method=normal"], check=True, capture_output=True)
        cls.server = subprocess.Popen([str(binary("mariadbd")), "--no-defaults", f"--datadir={cls.dir / 'data'}",
                                       f"--port={cls.port}", "--bind-address=127.0.0.1", f"--socket={cls.dir / 's'}",
                                       "--character-set-server=utf8mb4", "--collation-server=utf8mb4_unicode_ci"],
                                      stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(100):
            try:
                pymysql.connect(host="127.0.0.1", port=cls.port, user="root").close()
                break
            except pymysql.MySQLError:
                time.sleep(0.1)
        for name in SQL_FILES:
            with open(ROOT / name, "rb") as sql:
                subprocess.run([str(binary("mariadb")), "--no-defaults", "-h127.0.0.1", f"-P{cls.port}", "-uroot",
                                "--default-character-set=utf8mb4", "restaurant_management_db"] if name != SQL_FILES[0] else
                               [str(binary("mariadb")), "--no-defaults", "-h127.0.0.1", f"-P{cls.port}", "-uroot",
                                "--default-character-set=utf8mb4"], stdin=sql, check=True, capture_output=True)

    @classmethod
    def tearDownClass(cls):
        cls.server.terminate()
        cls.server.wait(30)
        shutil.rmtree(cls.dir, ignore_errors=True)

    def connect(self):
        connection = pymysql.connect(host="127.0.0.1", port=self.port, user="root", database="restaurant_management_db",
                                     charset="utf8mb4", cursorclass=pymysql.cursors.DictCursor, autocommit=False)
        with connection.cursor() as c:
            c.execute("SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED")
            c.execute("SET SESSION innodb_lock_wait_timeout = 10")
        return connection

    def setUp(self):
        """A fresh BILLED bill: line 1 = 2 x 9.50 (Lentil Soup), line 2 = 1 x 13.00 (Salad); total 32.00."""
        connection = self.connect()
        with connection.cursor() as c:
            c.execute("INSERT INTO Orders (table_id, employee_id, order_type, status) VALUES (NULL, 1002, 'TAKEAWAY', 'OPEN')")
            self.order = c.lastrowid
            c.execute("INSERT INTO Order_Items (order_id, line_number, menu_item_id, quantity) VALUES (%s,1,1001,2),(%s,2,1002,1)",
                      (self.order, self.order))
            c.execute("UPDATE Orders SET status='BILLED' WHERE order_id=%s", (self.order,))
        connection.commit()
        connection.close()
        self.reference = 0

    def pay(self, amount, items=None, connection=None):
        self.reference += 1
        own = connection is None
        connection = connection or self.connect()
        data = {"order_id": self.order, "employee_id": 1001, "amount": Decimal(amount), "method": "CARD",
                "payment_reference": f"IT-{self.order}-{self.reference}"}
        if items:
            data["items"] = [{"line_number": l, "quantity": q} for l, q in items]
        try:
            with connection.cursor() as c:
                row, created = s.record_payment(c, data)
            connection.commit()
            return row
        except Exception:
            connection.rollback()
            raise
        finally:
            if own:
                connection.close()

    def details(self):
        connection = self.connect()
        try:
            with connection.cursor() as c:
                return s.order_details(c, self.order)
        finally:
            connection.close()

    def raw(self, sql, params=()):
        connection = self.connect()
        try:
            with connection.cursor() as c:
                c.execute(sql, params)
                rows = c.fetchall()
            connection.commit()
            return rows
        finally:
            connection.close()

    def test_two_guests_split_the_bill_and_it_closes_exactly(self):
        self.pay("19.00", [(1, 2)])
        detail = self.details()
        self.assertEqual([(i["paid_quantity"], i["remaining_quantity"]) for i in detail["items"]], [(2, 0), (0, 1)])
        self.assertEqual(detail["items"][0]["payments"][0]["employee_first_name"], "Serpil")
        self.assertEqual(detail["balance_due"], Decimal("13.00"))
        self.pay("13.00", [(2, 1)])
        self.assertEqual(self.raw("SELECT status FROM Orders WHERE order_id=%s", (self.order,))[0]["status"], "CLOSED")
        self.assertEqual(self.raw("SELECT * FROM v_order_balances WHERE order_id=%s", (self.order,))[0]["balance_due"], Decimal("0.00"))

    def test_a_line_cannot_be_overpaid_by_the_app_or_by_direct_sql(self):
        self.pay("9.50", [(1, 1)])
        with self.assertRaises(APIError):
            self.pay("19.00", [(1, 2)])
        payment = self.raw("SELECT payment_id FROM Payments WHERE order_id=%s", (self.order,))[0]["payment_id"]
        # The trigger is the last line of defence, independent of the application.
        for sql, params in (("INSERT INTO Payment_Items VALUES (%s,%s,1,1,9.50)", (payment, self.order)),
                            ("INSERT INTO Payment_Items VALUES (%s,%s,2,1,13.01)", (payment, self.order)),
                            ("UPDATE Payment_Items SET quantity=2 WHERE payment_id=%s", (payment,))):
            with self.assertRaises(pymysql.MySQLError):
                self.raw(sql, params)
        self.assertEqual(self.raw("SELECT COUNT(*) n FROM Payment_Items WHERE order_id=%s", (self.order,))[0]["n"], 1)

    def test_amount_and_item_payments_mix_without_breaking_the_total(self):
        self.pay("20.00")                      # Custom amount: balance 12.00, no line paid
        with self.assertRaises(APIError) as refused:
            self.pay("13.00", [(2, 1)])        # 13.00 > 12.00 left
        self.assertIn("Custom amount", refused.exception.message)
        self.pay("9.50", [(1, 1)])
        detail = self.details()
        self.assertEqual((detail["balance_due"], detail["unallocated_paid"]), (Decimal("2.50"), Decimal("20.00")))
        self.pay("2.50")
        rows = self.raw("SELECT o.status, b.paid_amount, o.total_amount FROM Orders o JOIN v_order_balances b USING (order_id) WHERE order_id=%s", (self.order,))
        self.assertEqual((rows[0]["status"], rows[0]["paid_amount"]), ("CLOSED", rows[0]["total_amount"]))
        self.assertEqual(self.raw("SELECT * FROM v_order_total_audit WHERE difference <> 0"), ())

    def test_two_cashiers_paying_the_same_line_at_once_record_it_only_once(self):
        results, barrier = [], threading.Barrier(2)

        def cashier():
            connection = self.connect()
            try:
                barrier.wait()
                results.append(self.pay("19.00", [(1, 2)], connection))
            except APIError as error:
                results.append(error.status)
            finally:
                connection.close()
        threads = [threading.Thread(target=cashier) for _ in range(2)]
        [t.start() for t in threads]
        [t.join(30) for t in threads]
        self.assertEqual(sorted(type(r).__name__ for r in results), ["dict", "int"])
        self.assertIn(409, results)
        self.assertEqual(self.raw("SELECT SUM(quantity) n FROM Payment_Items WHERE order_id=%s", (self.order,))[0]["n"], 2)

    def test_a_failed_payment_rolls_back_the_payment_and_its_items(self):
        connection = self.connect()
        try:
            with connection.cursor() as c:
                s.record_payment(c, {"order_id": self.order, "employee_id": 1001, "amount": Decimal("19.00"), "method": "CASH",
                                     "payment_reference": f"IT-{self.order}-rollback", "items": [{"line_number": 1, "quantity": 2}]})
            connection.rollback()              # e.g. the actor row failed afterwards
        finally:
            connection.close()
        self.assertEqual(self.raw("SELECT COUNT(*) n FROM Payments WHERE order_id=%s", (self.order,))[0]["n"], 0)
        self.assertEqual(self.raw("SELECT COUNT(*) n FROM Payment_Items WHERE order_id=%s", (self.order,))[0]["n"], 0)
        self.assertEqual(self.details()["items"][0]["remaining_quantity"], 2)

    def test_migration_rollback_keeps_every_payment_and_reapplies(self):
        self.pay("9.50", [(1, 1)])
        before = self.raw("SELECT COUNT(*) n, SUM(amount) total FROM Payments")[0]
        mariadb = [str(binary("mariadb")), "--no-defaults", "-h127.0.0.1", f"-P{self.port}", "-uroot", "restaurant_management_db"]
        for name in ("005_rollback.sql", "005_payment_items.sql"):
            with open(ROOT / "database/migrations" / name, "rb") as sql:
                subprocess.run(mariadb, stdin=sql, check=True, capture_output=True)
            if name == "005_rollback.sql":
                self.assertEqual(self.raw("SELECT COUNT(*) n, SUM(amount) total FROM Payments")[0], before)
        self.assertEqual(self.raw("SELECT COUNT(*) n FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()")[0]["n"], 9)


if __name__ == "__main__":
    unittest.main()
