"""Production routes/services against isolated SQLite :memory: transactions.

The adapter strips MySQL locking clauses and uses SQLite fixture triggers.
This verifies atomic application behavior, NOT MariaDB locking/trigger syntax.
Real network connections are forbidden. No production schema is modified.
"""
import sqlite3
import unittest
from decimal import Decimal
from time import time
from unittest.mock import patch
from pymysql.err import IntegrityError
from backend.app import create_app


class Store:
    def __init__(self):
        self.role = 'STAFF'
        self.sql = []
        self.db = sqlite3.connect(':memory:')
        self.db.row_factory = sqlite3.Row
        self.db.executescript('''
          CREATE TABLE Restaurant_Tables (table_id INTEGER PRIMARY KEY, is_active INTEGER);
          CREATE TABLE Orders (order_id INTEGER PRIMARY KEY, table_id INTEGER, customer_id INTEGER, status TEXT, total_amount NUMERIC);
          CREATE TABLE Menu_Items (menu_item_id INTEGER PRIMARY KEY, item_name TEXT, current_price NUMERIC, is_available INTEGER);
          CREATE TABLE Order_Items (order_id INTEGER, line_number INTEGER, menu_item_id INTEGER REFERENCES Menu_Items, quantity INTEGER, unit_price NUMERIC DEFAULT 0, notes TEXT, PRIMARY KEY(order_id,line_number));
          CREATE TABLE Payments (payment_id INTEGER PRIMARY KEY, order_id INTEGER, amount NUMERIC);
          CREATE TABLE Reservation_Orders (reservation_id INTEGER PRIMARY KEY, order_id INTEGER);
          CREATE TABLE Payment_Items (payment_id INTEGER, order_id INTEGER, line_number INTEGER, quantity INTEGER, amount NUMERIC, PRIMARY KEY(payment_id,order_id,line_number));
          CREATE TABLE Employees (employee_id INTEGER PRIMARY KEY, first_name TEXT, last_name TEXT, role TEXT, is_active INTEGER);
          INSERT INTO Restaurant_Tables VALUES(9,1);
          INSERT INTO Orders VALUES(50,9,NULL,'OPEN',40);
          INSERT INTO Menu_Items VALUES(1,'Historical item',99,0),(2,'New item',25,1),(3,'Unavailable',30,0);
          ALTER TABLE Menu_Items ADD COLUMN item_name_tr TEXT;
          INSERT INTO Order_Items VALUES(50,1,1,2,10,'keep notes'),(50,2,2,1,20,NULL);
          INSERT INTO Reservation_Orders VALUES(7,50);
          CREATE TRIGGER item_check BEFORE INSERT ON Order_Items
          WHEN NOT EXISTS(SELECT 1 FROM Menu_Items WHERE menu_item_id=NEW.menu_item_id AND is_available=1)
          BEGIN SELECT RAISE(ABORT,'Unavailable fixture item'); END;
          CREATE TRIGGER item_insert AFTER INSERT ON Order_Items BEGIN
            UPDATE Order_Items SET unit_price=(SELECT current_price FROM Menu_Items WHERE menu_item_id=NEW.menu_item_id) WHERE order_id=NEW.order_id AND line_number=NEW.line_number;
            UPDATE Orders SET total_amount=(SELECT COALESCE(SUM(quantity*unit_price),0) FROM Order_Items WHERE order_id=NEW.order_id) WHERE order_id=NEW.order_id;
          END;
          CREATE TRIGGER item_update AFTER UPDATE ON Order_Items BEGIN
            UPDATE Orders SET total_amount=(SELECT COALESCE(SUM(quantity*unit_price),0) FROM Order_Items WHERE order_id=NEW.order_id) WHERE order_id=NEW.order_id;
          END;
          CREATE TRIGGER item_delete AFTER DELETE ON Order_Items BEGIN
            UPDATE Orders SET total_amount=(SELECT COALESCE(SUM(quantity*unit_price),0) FROM Order_Items WHERE order_id=OLD.order_id) WHERE order_id=OLD.order_id;
          END;
        ''')

    def connect(self): return Connection(self)


class Connection:
    def __init__(self, store): self.store = store
    def cursor(self): return Cursor(self.store)
    def begin(self): self.store.db.execute('BEGIN')
    def commit(self): self.store.db.commit()
    def rollback(self): self.store.db.rollback()
    def close(self): pass


class Cursor:
    def __init__(self, store): self.store = store
    def __enter__(self): return self
    def __exit__(self, *_): pass
    def execute(self, sql, params=()):
        self.store.sql.append(sql)
        if sql.startswith('SELECT * FROM User_Accounts'):
            self.rows = [dict(user_id=5, username='synthetic', account_role=self.store.role,
                              employee_id=None if self.store.role == 'ADMIN' else 7, is_active=1, session_version=1, must_change_password=0)]
            return
        if sql.startswith('SELECT employee_id,first_name,last_name,role,is_active FROM Employees'):
            self.rows = [dict(employee_id=7, first_name='Synthetic', last_name='Staff', role='WAITER', is_active=1)]
            return
        adapted = sql.replace(' FOR UPDATE', '').replace(' LOCK IN SHARE MODE', '').replace('%s', '?')
        try:
            cursor = self.store.db.execute(adapted, params)
            self.lastrowid = cursor.lastrowid
            self.rows = [] if cursor.description is None else [dict(row) for row in cursor.fetchall()]
            for row in self.rows:
                for key in ('total_amount', 'unit_price', 'amount', 'line_total'):
                    if key in row: row[key] = Decimal(str(row[key]))
        except sqlite3.IntegrityError as error:
            raise IntegrityError(1644, 'Synthetic fixture rejection') from error
    def fetchone(self): return self.rows[0] if self.rows else None
    def fetchall(self): return self.rows


class AtomicOrderTests(unittest.TestCase):
    def setUp(self):
        guard = patch('backend.app.db.pymysql.connect', side_effect=AssertionError('Production DB forbidden'))
        self.network = guard.start()
        self.addCleanup(guard.stop)
        self.store = Store()
        self.addCleanup(self.store.db.close)
        self.app = create_app(dict(TESTING=True, SECRET_KEY='synthetic-isolated-order-session-key',
                                   DB_USER='synthetic', TEST_CONNECTION_FACTORY=self.store.connect))
        self.client = self.app.test_client()
        with self.client.session_transaction() as session:
            now = int(time())
            session.update(user_id=5, session_version=1, issued_at=now, expires_at=now+1800, csrf_token='synthetic')
        self.payload = dict(expected_items=[dict(line_number=1, quantity=2, menu_item_id=1, unit_price='10.00'), dict(line_number=2, quantity=1, menu_item_id=2, unit_price='20.00')],
                            items=[dict(line_number=1, quantity=3), dict(line_number=2, quantity=0)],
                            additions=[dict(menu_item_id=2, quantity=2)])

    def tearDown(self): self.network.assert_not_called()
    def save(self, payload=None):
        return self.client.put('/api/orders/50/items', json=self.payload if payload is None else payload,
                               headers={'X-CSRF-Token':'synthetic'})
    def snapshot(self):
        return {table:[tuple(r) for r in self.store.db.execute(f'SELECT * FROM {table}')]
                for table in ('Orders','Order_Items','Payments','Reservation_Orders')}

    def test_add_remove_quantity_total_and_historical_price(self):
        before = self.snapshot()
        response = self.save()
        self.assertEqual(response.status_code, 200)
        data = response.json['data']
        self.assertEqual(Decimal(data['total_amount']), Decimal('80'))
        self.assertEqual(data['order_id'], 50)
        self.assertEqual(data['table_id'], 9)
        historical = next(row for row in data['items'] if row['menu_item_id'] == 1)
        self.assertEqual(Decimal(historical['unit_price']), Decimal('10'))
        self.assertEqual(historical['notes'], 'keep notes')
        self.assertEqual(self.snapshot()['Reservation_Orders'], before['Reservation_Orders'])
        self.assertTrue(any('FOR UPDATE' in sql for sql in self.store.sql))


    def test_admin_permission(self):
        self.store.role = 'ADMIN'
        self.assertEqual(self.save().status_code, 200)

    def test_terminal_and_paid_orders_unchanged(self):
        for status, paid in [('BILLED',False),('CLOSED',False),('CANCELLED',False),('OPEN',True)]:
            self.store.db.execute('UPDATE Orders SET status=?',(status,))
            self.store.db.execute('DELETE FROM Payments')
            if paid: self.store.db.execute('INSERT INTO Payments VALUES(1,50,1)')
            self.store.db.commit()
            before = self.snapshot()
            self.assertEqual(self.save().status_code, 409)
            self.assertEqual(self.snapshot(), before)
            headers = {'X-CSRF-Token':'synthetic'}
            self.assertEqual(self.client.patch('/api/orders/50/items/1', json={'quantity':3}, headers=headers).status_code, 409)
            self.assertEqual(self.client.delete('/api/orders/50/items/1', headers=headers).status_code, 409)
            self.assertEqual(self.client.post('/api/orders/50/items', json={'menu_item_id':2,'quantity':1}, headers=headers).status_code, 409)
            self.assertEqual(self.snapshot(), before)

    def test_failure_after_update_delete_rolls_back_everything(self):
        self.payload['additions'] = [dict(menu_item_id=3,quantity=1)]
        before = self.snapshot()
        self.assertEqual(self.save().status_code, 422)
        self.assertEqual(self.snapshot(), before)

    def test_stale_snapshot_and_duplicate_lines_rejected(self):
        before = self.snapshot()
        self.payload['expected_items'][0]['quantity'] = 99
        self.assertEqual(self.save().status_code, 409)
        self.assertEqual(self.snapshot(), before)

    def test_reused_line_number_with_different_product_cannot_silently_overwrite(self):
        self.store.db.execute('UPDATE Order_Items SET menu_item_id=2 WHERE line_number=1')
        self.store.db.commit()
        before = self.snapshot()
        self.assertEqual(self.save().status_code, 409)
        self.assertEqual(self.snapshot(), before)
        self.payload['expected_items'].append(self.payload['expected_items'][0])
        self.assertEqual(self.save().status_code, 422)
        self.assertEqual(self.snapshot(), before)

    def test_identity_price_fields_and_unknown_role_rejected(self):
        before = self.snapshot()
        self.payload['table_id'] = 99
        self.assertEqual(self.save().status_code, 422)
        del self.payload['table_id']
        self.payload['items'][0]['unit_price'] = '1'
        self.assertEqual(self.save().status_code, 422)
        del self.payload['items'][0]['unit_price']
        self.store.role = 'INVALID'
        self.assertIn(self.save().status_code, (401,403))
        self.assertEqual(self.snapshot(), before)

    def test_unauthenticated_and_csrf_rejected(self):
        self.assertEqual(self.client.put('/api/orders/50/items', json=self.payload).status_code, 403)
        with self.client.session_transaction() as session: session.clear()
        self.assertEqual(self.save().status_code, 401)

    def test_omitted_line_or_forged_snapshot_price_is_rejected(self):
        before = self.snapshot()
        self.payload['items'].pop()
        self.assertEqual(self.save().status_code, 409)
        self.assertEqual(self.snapshot(), before)
        self.payload['items'].append(dict(line_number=2, quantity=0))
        self.payload['expected_items'][0]['unit_price'] = '1.00'
        self.assertEqual(self.save().status_code, 409)
        self.assertEqual(self.snapshot(), before)
