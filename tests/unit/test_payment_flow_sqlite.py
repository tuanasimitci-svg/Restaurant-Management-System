"""Existing payment routes/services on isolated SQLite fixtures, never live DB.

Uses the order fixture's test-only MySQL adapter. SQLite transactions verify
rollback/idempotency logic, not MariaDB row locking or production SQL syntax.
"""
from decimal import Decimal
import unittest
from pymysql.err import IntegrityError
from tests.unit import test_order_batch_sqlite as fixture


class Cursor(fixture.Cursor):
    def execute(self, sql, params=()):
        if sql.startswith('INSERT INTO Payment_Actors') and self.store.actor_failure:
            raise IntegrityError(1644, 'Synthetic actor failure')
        if 'UPDATE Reservations r JOIN Reservation_Orders' in sql:
            sql = "UPDATE Reservations SET status='COMPLETED' WHERE reservation_id IN (SELECT reservation_id FROM Reservation_Orders WHERE order_id=%s)"
        super().execute(sql, tuple(str(value) if isinstance(value, Decimal) else value for value in params))


class Connection(fixture.Connection):
    def cursor(self): return Cursor(self.store)


class PaymentFlowTests(unittest.TestCase):
    def setUp(self):
        fixture.AtomicOrderTests.setUp(self)
        self.store.actor_failure = False
        self.store.db.executescript('''
          ALTER TABLE Orders ADD COLUMN closed_at TEXT;
          ALTER TABLE Payments ADD COLUMN employee_id INTEGER;
          ALTER TABLE Payments ADD COLUMN method TEXT;
          ALTER TABLE Payments ADD COLUMN payment_reference TEXT;
          ALTER TABLE Payments ADD COLUMN paid_at TEXT DEFAULT '';
          CREATE UNIQUE INDEX payment_reference_unique ON Payments(payment_reference);
          CREATE TABLE Payment_Actors (payment_id INTEGER PRIMARY KEY, user_id INTEGER);
          CREATE TABLE Employees (employee_id INTEGER PRIMARY KEY, first_name TEXT, last_name TEXT, role TEXT, is_active INTEGER);
          INSERT INTO Employees VALUES(7,'Synthetic','Waiter','WAITER',1),(8,'Synthetic','Cashier','CASHIER',1);
          CREATE TABLE Reservations (reservation_id INTEGER PRIMARY KEY, status TEXT);
          INSERT INTO Reservations VALUES(7,'SEATED');
          UPDATE Orders SET status='BILLED';
        ''')
        self.app.config['TEST_CONNECTION_FACTORY'] = lambda: Connection(self.store)

    tearDown = fixture.AtomicOrderTests.tearDown

    def pay(self, amount='10.00', reference='synthetic-payment', **extra):
        return self.client.post('/api/payments', json=dict(order_id=50, amount=amount,
            method='CASH', payment_reference=reference, **extra), headers={'X-CSRF-Token':'synthetic'})

    def test_partial_payment_uses_staff_employee_and_account(self):
        response = self.pay()
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json['data']['employee_id'], 7)
        self.assertEqual(response.json['data']['order_id'], 50)
        self.assertEqual(self.store.db.execute('SELECT user_id FROM Payment_Actors').fetchone()[0], 5)
        detail = self.client.get('/api/orders/50').json['data']
        self.assertEqual(Decimal(detail['balance_due']), Decimal('30.00'))
        self.assertEqual(detail['status'], 'BILLED')

    def test_full_payment_closes_order_and_completes_booking(self):
        self.assertEqual(self.pay().status_code, 201)
        self.assertEqual(self.pay('30.00', 'synthetic-final').status_code, 201)
        self.assertEqual(self.store.db.execute('SELECT status FROM Orders').fetchone()[0], 'CLOSED')
        self.assertEqual(self.store.db.execute('SELECT status FROM Reservations').fetchone()[0], 'COMPLETED')
        self.assertEqual(self.pay('1.00','synthetic-extra').status_code, 409)
        self.assertEqual(self.store.db.execute('SELECT COUNT(*) FROM Payments').fetchone()[0], 2)

    def test_same_reference_replays_without_double_payment(self):
        first = self.pay()
        again = self.pay()
        self.assertEqual(again.status_code, 200)
        self.assertEqual(first.json['data']['payment_id'], again.json['data']['payment_id'])
        self.assertTrue(again.json['idempotent_replay'])
        self.assertEqual(self.store.db.execute('SELECT COUNT(*) FROM Payments').fetchone()[0], 1)
        self.assertEqual(self.pay('11.00').status_code, 409)

    def test_overpayment_and_wrong_employee_do_not_insert(self):
        self.assertEqual(self.pay('40.01').status_code, 409)
        self.assertEqual(self.pay(employee_id=8).status_code, 403)
        self.assertEqual(self.store.db.execute('SELECT COUNT(*) FROM Payments').fetchone()[0], 0)

    def test_actor_insert_failure_rolls_back_payment_order_and_booking(self):
        self.store.actor_failure = True
        self.assertEqual(self.pay('40.00').status_code, 422)
        self.assertEqual(self.store.db.execute('SELECT COUNT(*) FROM Payments').fetchone()[0], 0)
        self.assertEqual(self.store.db.execute('SELECT status FROM Orders').fetchone()[0], 'BILLED')
        self.assertEqual(self.store.db.execute('SELECT status FROM Reservations').fetchone()[0], 'SEATED')

    def test_admin_can_choose_employee(self):
        self.store.role = 'ADMIN'
        response = self.pay(employee_id=8)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json['data']['employee_id'], 8)

    def test_other_account_cannot_replay_staff_payment(self):
        self.assertEqual(self.pay().status_code, 201)
        self.store.db.execute('UPDATE Payment_Actors SET user_id=99')
        self.store.db.commit()
        self.assertEqual(self.pay().status_code, 409)
        self.assertEqual(self.store.db.execute('SELECT COUNT(*) FROM Payments').fetchone()[0], 1)
