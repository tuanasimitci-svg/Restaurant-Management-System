"""Read-only isolation regression independent of the health response.

Run with the configured project DB; no fixtures, DDL or global settings.
MySQL selector unit coverage is not a real MySQL server test.
"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "backend"))
from app import create_app
from app.db import connect, one


def isolation_query(version):
    if "mariadb" in version.lower():
        return "SELECT @@SESSION.tx_isolation AS isolation_level"
    if version.startswith("8."):
        return "SELECT @@SESSION.transaction_isolation AS isolation_level"
    raise ValueError("Isolation regression supports MariaDB and MySQL 8 only")


class IsolationSelectorUnits(unittest.TestCase):
    def test_mariadb_variable_selection_unit(self):
        self.assertIn("tx_isolation", isolation_query("10.4.32-MariaDB"))

    def test_mysql8_variable_selection_unit_not_live_mysql(self):
        self.assertIn("transaction_isolation", isolation_query("8.0.44"))

    def test_unknown_engine_rejected_unit(self):
        with self.assertRaises(ValueError):
            isolation_query("5.7.44")


class LiveIsolationRegression(unittest.TestCase):
    def test_two_application_connections_are_read_committed(self):
        app = create_app()
        with app.app_context():
            first = connect()
            try:
                second = connect()
                try:
                    ids = []
                    for connection in (first, second):
                        with connection.cursor() as cursor:
                            metadata = one(cursor, "SELECT DATABASE() AS db, VERSION() AS version, CONNECTION_ID() AS id")
                            self.assertEqual(metadata["db"], "restaurant_management_db")
                            value = one(cursor, isolation_query(metadata["version"]))["isolation_level"]
                            self.assertEqual(value.upper().replace(" ", "-"), "READ-COMMITTED")
                            self.assertFalse(connection.get_autocommit())
                            ids.append(metadata["id"])
                    self.assertNotEqual(*ids)
                finally:
                    second.rollback()
                    second.close()
            finally:
                first.rollback()
                first.close()


if __name__ == "__main__":
    unittest.main(verbosity=2)
