"""Scoped table reads and payment hints on private SQLite :memory: fixtures.

Production routes/services run with the existing network-blocked test adapter.
These tests do not certify MariaDB lock scheduling or real browser behavior.
"""
import unittest
from tests.unit import test_payment_flow_sqlite as fixture


class Cursor(fixture.Cursor):
    def execute(self, sql, params=()):
        if 'UPDATE Reservations r JOIN Reservation_Orders' in sql and "'CANCELLED'" in sql:
            sql = "UPDATE Reservations SET status='CANCELLED' WHERE reservation_id IN (SELECT reservation_id FROM Reservation_Orders WHERE order_id=%s)"
        super().execute(sql, params)


class Connection(fixture.Connection):
    def cursor(self): return Cursor(self.store)


class TableWorkflowTests(unittest.TestCase):
    def setUp(self):
        fixture.PaymentFlowTests.setUp(self)
        self.store.db.executescript('''
          ALTER TABLE Restaurant_Tables ADD COLUMN table_number INTEGER;
          ALTER TABLE Restaurant_Tables ADD COLUMN capacity INTEGER DEFAULT 4;
          UPDATE Restaurant_Tables SET table_number=42;
          ALTER TABLE Orders ADD COLUMN ordered_at TEXT DEFAULT '2026-10-18T12:00:00';
          ALTER TABLE Reservations ADD COLUMN table_id INTEGER;
          UPDATE Reservations SET table_id=9;
          CREATE VIEW v_order_balances AS
            SELECT o.order_id,o.customer_id,o.status,o.total_amount,
                   COALESCE(p.paid_amount,0) AS paid_amount,
                   o.total_amount-COALESCE(p.paid_amount,0) AS balance_due
            FROM Orders o LEFT JOIN (SELECT order_id,SUM(amount) AS paid_amount
                                     FROM Payments GROUP BY order_id) p ON p.order_id=o.order_id;
        ''')
        self.app.config['TEST_CONNECTION_FACTORY'] = lambda: Connection(self.store)

    tearDown = fixture.PaymentFlowTests.tearDown
    pay = fixture.PaymentFlowTests.pay

    def occupancy(self):
        response = self.client.get('/api/tables')
        self.assertEqual(response.status_code, 200)
        return next(row for row in response.json['data'] if row['table_id'] == 9)

    def test_scoped_orders_for_admin_and_staff_exclude_other_tables_and_terminal_orders(self):
        self.store.db.executescript('''
          INSERT INTO Restaurant_Tables(table_id,table_number,is_active) VALUES(10,99,1);
          INSERT INTO Orders(order_id,table_id,status,total_amount) VALUES
            (51,9,'OPEN',0),(52,9,'CLOSED',10),(53,9,'CANCELLED',10),
            (54,10,'BILLED',10),(55,9,'BILLED',0);
        ''')
        for role in ('ADMIN','STAFF'):
            self.store.role = role
            response = self.client.get('/api/tables/9/orders')
            self.assertEqual(response.status_code, 200)
            self.assertEqual([row['order_id'] for row in response.json['data']], [51,50])
            self.assertTrue(all(row['table_id'] == 9 and row['table_number'] == 42 for row in response.json['data']))
            self.assertEqual(self.occupancy()['is_occupied'], 1)
        page = self.client.get('/api/tables/9/orders?limit=1&offset=1')
        self.assertEqual([row['order_id'] for row in page.json['data']], [50])

    def test_paid_and_cancelled_orders_release_table_but_reservations_remain_separate(self):
        self.assertEqual(self.occupancy()['is_occupied'], 1)
        self.assertEqual(self.pay('40.00', expected_table_id=9).status_code, 201)
        self.assertEqual(self.occupancy()['is_occupied'], 0)
        self.assertEqual(self.client.get('/api/tables/9/orders').json['data'], [])
        self.store.db.execute("UPDATE Orders SET status='OPEN',total_amount=0 WHERE order_id=50")
        self.store.db.execute('DELETE FROM Payments')
        self.store.db.execute("UPDATE Reservations SET status='SEATED'")
        self.store.db.commit()
        self.assertEqual(self.occupancy()['is_occupied'], 1)  # Empty OPEN order.
        response = self.client.post('/api/orders/50/cancel', json={}, headers={'X-CSRF-Token':'synthetic'})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.occupancy()['is_occupied'], 0)
        self.store.db.execute("UPDATE Reservations SET status='SEATED'")
        self.store.db.commit()
        row = self.occupancy()
        self.assertEqual(row['is_occupied'], 0)
        self.assertEqual(row['has_seated_party'], 1)

    def test_wrong_table_hint_rejected_before_payment_and_matching_hint_accepts(self):
        for wrong in (10, None):
            self.assertEqual(self.pay(expected_table_id=wrong).status_code, 409)
            self.assertEqual(self.store.db.execute('SELECT COUNT(*) FROM Payments').fetchone()[0], 0)
        self.assertEqual(self.pay(expected_table_id='9').status_code, 422)
        self.assertEqual(self.pay(expected_table_id=9).status_code, 201)

    def test_takeaway_null_hint_and_existing_replay_remain_supported(self):
        self.store.db.execute('UPDATE Orders SET table_id=NULL')
        self.store.db.execute('DELETE FROM Reservation_Orders')
        self.store.db.commit()
        self.assertEqual(self.pay(expected_table_id=9).status_code, 409)
        self.assertEqual(self.pay(expected_table_id=None).status_code, 201)
        self.assertEqual(self.pay(expected_table_id=None).status_code, 200)

    def test_missing_table_and_unauthenticated_scope_rejected(self):
        self.assertEqual(self.client.get('/api/tables/999/orders').status_code, 404)
        with self.client.session_transaction() as session: session.clear()
        self.assertEqual(self.client.get('/api/tables/9/orders').status_code, 401)
