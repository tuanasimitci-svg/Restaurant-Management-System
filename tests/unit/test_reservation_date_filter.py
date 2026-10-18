"""Offline API tests: every SQL call uses a strict in-memory connection."""
import copy
from datetime import datetime
from time import time
import unittest
from unittest.mock import patch

from backend.app import create_app


def reservation(identifier, starts, ends, status="CONFIRMED"):
    return dict(reservation_id=identifier, table_id=1, customer_id=1,
                starts_at=datetime.fromisoformat(starts), ends_at=datetime.fromisoformat(ends),
                party_size=2, status=status)


class Store:
    def __init__(self):
        self.role = "ADMIN"
        self.queries = []
        self.rows = [
            reservation(4, "2026-10-21T00:00:00", "2026-10-21T01:00:00"),
            reservation(7, "2026-10-20T12:00:00", "2026-10-20T15:00:00", "CANCELLED"),
            reservation(3, "2026-10-20T12:00:00", "2026-10-20T14:00:00"),
            reservation(1, "2026-10-19T18:00:00", "2026-10-20T00:00:00"),
            reservation(2, "2026-10-19T23:00:00", "2026-10-20T01:00:00"),
            reservation(5, "2026-10-20T00:00:00", "2026-10-21T00:00:00"),
            reservation(6, "2026-10-18T18:00:00", "2026-10-22T01:00:00"),
        ]

    def connect(self):
        return Connection(self)


class Connection:
    def __init__(self, store): self.store = store
    def cursor(self): return Cursor(self.store)
    def begin(self): pass
    def commit(self): pass
    def rollback(self): pass
    def close(self): pass


class Cursor:
    def __init__(self, store): self.store = store
    def __enter__(self): return self
    def __exit__(self, *_): return False
    def fetchone(self): return self.row
    def fetchall(self): return self.rows

    def execute(self, sql, params=()):
        sql = " ".join(sql.split())
        self.row, self.rows = None, []
        if sql.startswith("SELECT * FROM User_Accounts"):
            self.row = dict(user_id=5, username="synthetic-filter-user", account_role=self.store.role,
                            employee_id=7 if self.store.role == "STAFF" else None,
                            is_active=1, session_version=1, must_change_password=0)
        elif sql.startswith("SELECT employee_id,first_name,last_name,role,is_active FROM Employees"):
            self.row = dict(employee_id=7, first_name="Synthetic", last_name="Staff", role="CASHIER", is_active=1)
        elif sql.startswith("SELECT * FROM Reservations"):
            self.store.queries.append((sql, params))
            filtered = len(params) == 4
            expected = "SELECT * FROM Reservations" + (
                " WHERE starts_at < %s AND ends_at > %s" if filtered else ""
            ) + " ORDER BY starts_at, reservation_id LIMIT %s OFFSET %s"
            if sql != expected:
                raise AssertionError("Unexpected reservation SQL: " + sql)
            rows = sorted(self.store.rows, key=lambda r: (r["starts_at"], r["reservation_id"]))
            if filtered:
                end, start, limit, offset = params
                rows = [r for r in rows if r["starts_at"] < end and r["ends_at"] > start]
            else:
                limit, offset = params
            self.rows = rows[offset:offset + limit]
        else:
            raise AssertionError("Unexpected SQL; this test permits reads only: " + sql)


class ReservationDateFilterTests(unittest.TestCase):
    def setUp(self):
        network_patch = patch("backend.app.db.pymysql.connect", side_effect=AssertionError("Real DB connection forbidden"))
        self.network = network_patch.start()
        self.addCleanup(network_patch.stop)
        self.store = Store()
        self.original_rows = copy.deepcopy(self.store.rows)
        self.app = create_app(dict(TESTING=True, SECRET_KEY="synthetic-offline-session-key-123456789",
                                   DB_USER="synthetic-offline-user", DB_NAME="restaurant_management_db",
                                   TEST_CONNECTION_FACTORY=self.store.connect))
        self.client = self.app.test_client()
        now = int(time())
        with self.client.session_transaction() as session:
            session.update(user_id=5, session_version=1, issued_at=now, expires_at=now + 1800)

    def tearDown(self):
        self.assertEqual(self.store.rows, self.original_rows)
        self.network.assert_not_called()

    def ids(self, query=""):
        response = self.client.get("/api/reservations" + query)
        self.assertEqual(response.status_code, 200)
        return [r["reservation_id"] for r in response.json["data"]]

    def test_overlap_and_deterministic_order(self):
        self.assertEqual(self.ids("?date=2026-10-20"), [6, 2, 5, 3, 7])

    def test_midnight_edges(self):
        ids = self.ids("?date=2026-10-20")
        self.assertIn(2, ids)       # Started yesterday and crosses midnight.
        self.assertIn(5, ids)       # Starts exactly at selected midnight.
        self.assertNotIn(1, ids)    # Ends exactly at selected midnight.
        self.assertNotIn(4, ids)    # Starts exactly at next midnight.

    def test_empty_date_result(self):
        self.assertEqual(self.ids("?date=2035-01-01"), [])

    def test_no_date_preserves_original_listing(self):
        self.assertEqual(self.ids(), [6, 1, 2, 5, 3, 7, 4])
        self.assertEqual(self.store.queries[-1][1], (100, 0))
        self.assertNotIn("WHERE", self.store.queries[-1][0])

    def test_clearing_date_returns_unfiltered_rows(self):
        self.assertEqual(len(self.ids("?date=2026-10-20")), 5)
        self.assertEqual(len(self.ids()), 7)

    def test_filter_before_pagination(self):
        self.assertEqual(self.ids("?date=2026-10-20&limit=2&offset=1"), [2, 5])
        self.assertEqual(self.ids("?date=2026-10-20&limit=2&offset=5"), [])

    def test_unfiltered_pagination_unchanged(self):
        self.assertEqual(self.ids("?limit=2&offset=1"), [1, 2])

    def test_local_naive_day_bounds(self):
        self.ids("?date=2026-10-20&limit=2&offset=1")
        self.assertEqual(self.store.queries[-1][1], (datetime(2026, 10, 21), datetime(2026, 10, 20), 2, 1))

    def test_leap_day(self):
        self.ids("?date=2028-02-29")
        self.assertEqual(self.store.queries[-1][1][:2], (datetime(2028, 3, 1), datetime(2028, 2, 29)))

    def test_invalid_dates_use_existing_422_flow(self):
        for value in ["", "2026-2-01", "2026-02-30", "2025-02-29", "2026-10-20T12:00:00",
                      "0999-12-31", "9999-12-31", "2026-10-20 OR 1=1", "２０２６-１０-２０"]:
            with self.subTest(value=value):
                response = self.client.get("/api/reservations", query_string={"date": value})
                self.assertEqual(response.status_code, 422)
                self.assertEqual(response.json["error"]["code"], "validation_error")
        self.assertEqual(self.store.queries, [])

    def test_supported_extreme_dates(self):
        self.assertEqual(self.ids("?date=1000-01-01"), [])
        self.assertEqual(self.ids("?date=9999-12-30"), [])

    def test_invalid_pagination_unchanged(self):
        for query in ["?limit=0", "?limit=501", "?offset=-1", "?date=2026-10-20&limit=bad"]:
            with self.subTest(query=query):
                self.assertEqual(self.client.get("/api/reservations" + query).status_code, 422)
        self.assertEqual(self.store.queries, [])

    def test_admin_and_staff_share_filter_access(self):
        for role in ["ADMIN", "STAFF"]:
            with self.subTest(role=role):
                self.store.role = role
                self.assertEqual(self.ids("?date=2026-10-20"), [6, 2, 5, 3, 7])

    def test_unauthenticated_access_still_denied(self):
        response = self.app.test_client().get("/api/reservations?date=2026-10-20")
        self.assertEqual(response.status_code, 401)
        self.assertEqual(self.store.queries, [])

    def test_invalid_account_role_still_denied(self):
        self.store.role = "UNKNOWN"
        self.assertEqual(self.client.get("/api/reservations?date=2026-10-20").status_code, 403)
        self.assertEqual(self.store.queries, [])


if __name__ == "__main__":
    unittest.main()
