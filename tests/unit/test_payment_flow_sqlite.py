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


class ItemPaymentTests(unittest.TestCase):
    """Migration 005: order 50 has line 1 (2 x 10.00) and line 2 (1 x 20.00), total 40.00, BILLED."""
    setUp = PaymentFlowTests.setUp
    tearDown = PaymentFlowTests.tearDown
    pay = PaymentFlowTests.pay

    def by_items(self, amount, items, reference='synthetic-items'):
        return self.pay(amount, reference, items=[{'line_number': l, 'quantity': q} for l, q in items])

    def count(self, table):
        return self.store.db.execute(f'SELECT COUNT(*) FROM {table}').fetchone()[0]

    def detail(self):
        return self.client.get('/api/orders/50').json['data']

    def test_two_people_split_the_bill_by_items(self):
        self.assertEqual(self.by_items('20.00', [(1, 2)], 'guest-a').status_code, 201)
        detail = self.detail()
        first, second = detail['items']
        self.assertEqual((first['paid_quantity'], first['remaining_quantity']), (2, 0))
        self.assertEqual((second['paid_quantity'], second['remaining_quantity']), (0, 1))
        self.assertEqual(first['payments'][0]['method'], 'CASH')
        self.assertEqual(first['payments'][0]['employee_first_name'], 'Synthetic')
        self.assertEqual(Decimal(detail['balance_due']), Decimal('20.00'))
        self.assertEqual(Decimal(detail['unallocated_paid']), Decimal('0.00'))
        self.assertEqual(detail['payments'][0]['items'], [{'line_number': 1, 'quantity': 2, 'amount': '20.00'}])
        self.assertEqual(detail['status'], 'BILLED')
        self.assertEqual(self.by_items('20.00', [(2, 1)], 'guest-b').status_code, 201)
        self.assertEqual(self.store.db.execute('SELECT status FROM Orders').fetchone()[0], 'CLOSED')
        self.assertEqual(self.count('Payment_Items'), 2)

    def test_a_line_cannot_be_paid_twice_or_beyond_its_quantity(self):
        self.assertEqual(self.by_items('30.00', [(1, 3)]).status_code, 409)
        self.assertEqual(self.by_items('10.00', [(1, 1)], 'one').status_code, 201)
        response = self.by_items('20.00', [(1, 2)], 'two')
        self.assertEqual(response.status_code, 409)
        self.assertIn('left to pay', response.json['error']['message'])
        self.assertEqual(self.by_items('10.00', [(9, 1)], 'missing').status_code, 409)
        self.assertEqual(self.count('Payments'), 1)
        self.assertEqual(self.count('Payment_Items'), 1)

    def test_the_server_prices_the_items_and_rejects_a_stale_amount(self):
        response = self.by_items('9.99', [(1, 1)])
        self.assertEqual(response.status_code, 409)
        self.assertIn('Select them again', response.json['error']['message'])
        self.assertEqual(self.count('Payments'), 0)

    def test_invalid_item_lists_are_rejected_before_any_write(self):
        for items in ([], [{'line_number': 1}], [{'line_number': 1, 'quantity': 0}],
                      [{'line_number': 1, 'quantity': 1}, {'line_number': 1, 'quantity': 1}],
                      [{'line_number': 1, 'quantity': 1, 'amount': '10.00'}], 'all'):
            response = self.pay('10.00', 'bad', items=items)
            self.assertEqual(response.status_code, 422, items)
        self.assertEqual(self.count('Payments'), 0)

    def test_amount_and_item_payments_mix_on_one_bill(self):
        # Custom amount first: lowers the balance (40 -> 15) but no line.
        self.assertEqual(self.pay('25.00', 'amount-first').status_code, 201)
        # Line 2 costs 20 but only 15 is left: refused, with a hint to pay the rest as an amount.
        response = self.by_items('20.00', [(2, 1)], 'too-much')
        self.assertEqual(response.status_code, 409)
        self.assertIn('Custom amount', response.json['error']['message'])
        self.assertEqual(self.by_items('10.00', [(1, 1)], 'items-second').status_code, 201)
        detail = self.detail()
        self.assertEqual(Decimal(detail['balance_due']), Decimal('5.00'))
        self.assertEqual(Decimal(detail['unallocated_paid']), Decimal('25.00'))
        self.assertEqual(detail['items'][0]['remaining_quantity'], 1)
        # The rest as an amount closes the bill; the total check is unchanged (paid == total).
        self.assertEqual(self.pay('5.01', 'over').status_code, 409)
        self.assertEqual(self.pay('5.00', 'rest').status_code, 201)
        self.assertEqual(self.store.db.execute('SELECT status FROM Orders').fetchone()[0], 'CLOSED')
        self.assertEqual(self.store.db.execute('SELECT SUM(amount) FROM Payments').fetchone()[0], 40)

    def test_a_replayed_item_payment_is_recorded_once_and_must_repeat_the_same_items(self):
        first = self.by_items('10.00', [(1, 1)])
        again = self.by_items('10.00', [(1, 1)])
        self.assertEqual(again.status_code, 200)
        self.assertTrue(again.json['idempotent_replay'])
        self.assertEqual(first.json['data']['payment_id'], again.json['data']['payment_id'])
        self.assertEqual(self.by_items('20.00', [(2, 1)]).status_code, 409)
        self.assertEqual(self.pay('10.00', 'synthetic-items').status_code, 409)
        self.assertEqual((self.count('Payments'), self.count('Payment_Items')), (1, 1))
