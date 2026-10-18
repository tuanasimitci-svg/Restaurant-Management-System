"""Real Flask/service/transaction code with a strict offline SQL double."""
import copy
from datetime import datetime
from time import time
import unittest
from unittest.mock import patch

from pymysql.err import IntegrityError, OperationalError
from backend.app import create_app


class Store:
    def __init__(self):
        self.role = 'ADMIN'
        self.customers = {1: dict(customer_id=1, first_name='Synthetic', last_name='Existing', phone=None, email=None)}
        self.tables = {1: dict(table_id=1, capacity=4, is_active=1), 2: dict(table_id=2, capacity=4, is_active=0)}
        self.reservations = {}
        self.next_customer, self.next_reservation = 100, 200
        self.events = []
        self.fail_read = self.fail_commit = False
        self.retry_errors = []

    def connect(self): return Connection(self)


class Connection:
    def __init__(self, store): self.store, self.snapshot = store, None
    def cursor(self): return Cursor(self)
    def begin(self):
        self.snapshot = copy.deepcopy((self.store.customers, self.store.reservations))
        self.store.events.append('begin')
    def commit(self):
        if self.store.fail_commit: raise RuntimeError('synthetic commit error')
        self.store.events.append('commit')
        self.snapshot = None
    def rollback(self):
        self.store.events.append('rollback')
        if self.snapshot is not None:
            self.store.customers, self.store.reservations = self.snapshot
            self.snapshot = None
    def close(self): self.store.events.append('close')


class Cursor:
    def __init__(self, connection): self.connection = connection
    def __enter__(self): return self
    def __exit__(self, *_): return False
    def fetchone(self): return self.row
    def fetchall(self): return self.rows
    def execute(self, sql, params=()):
        sql = ' '.join(sql.split());s = self.connection.store
        self.row, self.rows = None, []
        if sql.startswith('SELECT * FROM User_Accounts'):
            s.events.append('authorize')
            self.row = dict(user_id=5, username='synthetic-reservation-user', account_role=s.role,
                            employee_id=7 if s.role == 'STAFF' else None, is_active=1, session_version=1, must_change_password=0)
        elif sql.startswith('SELECT employee_id,first_name,last_name,role,is_active FROM Employees'):
            self.row = dict(employee_id=7, first_name='Synthetic', last_name='Staff', role='CASHIER', is_active=1)
        elif sql.startswith('INSERT INTO Customers '):
            s.events.append('customer_insert')
            data = dict(zip(sql.split('(',1)[1].split(')',1)[0].split(','), params))
            if data.get('email') and any(c.get('email') == data['email'] for c in s.customers.values()):
                raise IntegrityError(1062, 'synthetic duplicate customer')
            identifier = s.next_customer;s.next_customer += 1
            s.customers[identifier] = dict(data, customer_id=identifier)
            self.lastrowid = identifier
        elif sql.startswith('SELECT * FROM Restaurant_Tables WHERE table_id='):
            assert sql.endswith('FOR UPDATE')
            s.events.append('table_lock');self.row = s.tables.get(params[0])
        elif sql.startswith('SELECT customer_id FROM Customers WHERE customer_id='):
            assert sql.endswith('LOCK IN SHARE MODE')
            s.events.append('customer_lock')
            self.row = {'customer_id':params[0]} if params[0] in s.customers else None
        elif sql.startswith('SELECT reservation_id FROM Reservations'):
            assert "status IN ('CONFIRMED','SEATED')" in sql and sql.endswith('FOR UPDATE')
            s.events.append('overlap_lock');table_id,end,start,exclude = params
            self.rows = [{'reservation_id':r['reservation_id']} for r in s.reservations.values()
                         if r['table_id']==table_id and r['status'] in ('CONFIRMED','SEATED')
                         and r['starts_at']<end and r['ends_at']>start and r['reservation_id']!=exclude]
        elif sql.startswith('INSERT INTO Reservations '):
            s.events.append('reservation_insert')
            if s.retry_errors: raise OperationalError(s.retry_errors.pop(0), 'synthetic transaction contention')
            data = dict(zip(sql.split('(',1)[1].split(')',1)[0].split(','), params))
            identifier = s.next_reservation;s.next_reservation += 1
            s.reservations[identifier] = dict(data, reservation_id=identifier, status='CONFIRMED')
            self.lastrowid = identifier
        elif sql.startswith('SELECT * FROM Reservations WHERE reservation_id='):
            if s.fail_read: raise RuntimeError('synthetic post-insert read error')
            self.row = s.reservations.get(params[0])
        else:
            raise AssertionError('Unexpected fake SQL: '+sql)


class ReservationNewCustomerTests(unittest.TestCase):
    def setUp(self):
        guard = patch('backend.app.db.pymysql.connect', side_effect=AssertionError('Real database forbidden'))
        self.network = guard.start();self.addCleanup(guard.stop)
        self.sleep = patch('backend.app.db.time.sleep');self.sleep.start();self.addCleanup(self.sleep.stop)
        self.store = Store()
        self.app = create_app(dict(TESTING=True, SECRET_KEY='synthetic-reservation-session-key-1234567',
                                   DB_USER='synthetic-offline-user', DB_NAME='restaurant_management_db',
                                   TEST_CONNECTION_FACTORY=self.store.connect))
        self.client = self.app.test_client()
        with self.client.session_transaction() as session:
            now = int(time())
            session.update(user_id=5, session_version=1, issued_at=now, expires_at=now+1800, csrf_token='synthetic-reservation-csrf')

    def tearDown(self): self.network.assert_not_called()

    def payload(self, **changes):
        return dict(table_id=1, starts_at='2035-10-20T18:00:00', ends_at='2035-10-20T20:00:00', party_size=2,
                    new_customer=dict(first_name='Synthetic', last_name='New', email='synthetic@example.invalid'), **changes)

    def post(self, data):
        return self.client.post('/api/reservations',json=data,headers={'X-CSRF-Token':'synthetic-reservation-csrf'})

    def rejected(self, data, status=422):
        before = copy.deepcopy((self.store.customers, self.store.reservations))
        response = self.post(data)
        self.assertEqual(response.status_code,status,response.json)
        self.assertEqual((self.store.customers,self.store.reservations),before)
        return response

    def add_overlap(self, status):
        self.store.reservations[1] = dict(reservation_id=1, table_id=1, customer_id=1, status=status,
                                          starts_at=datetime(2035,10,20,18), ends_at=datetime(2035,10,20,20))

    def test_admin_new_customer_and_atomic_order(self):
        response = self.post(self.payload())
        self.assertEqual(response.status_code,201)
        self.assertEqual(len(self.store.customers),2);self.assertEqual(len(self.store.reservations),1)
        self.assertEqual(response.json['data']['customer_id'],100)
        self.assertEqual(self.store.customers[100]['phone'],None)
        self.assertEqual(self.store.events,['begin','authorize','customer_insert','table_lock','customer_lock','overlap_lock','reservation_insert','commit','close'])

    def test_staff_new_customer(self):
        self.store.role = 'STAFF'
        response = self.post(self.payload())
        self.assertEqual(response.status_code,201)
        self.assertEqual(response.json['data']['customer_id'],100)
        self.assertEqual(self.store.events.count('commit'),1)

    def test_existing_customer_does_not_insert_customer_for_either_role(self):
        for role in ['ADMIN','STAFF']:
            with self.subTest(role=role):
                self.store.role = role;data = self.payload();data.pop('new_customer');data['customer_id']=1
                if self.store.reservations:self.store.reservations.clear()  # Synthetic test double only.
                self.assertEqual(self.post(data).status_code,201)
                self.assertEqual(len(self.store.customers),1)
                self.assertNotIn('customer_insert',self.store.events)

    def test_both_or_neither_customer_methods_rejected(self):
        both=self.payload();both['customer_id']=1;self.rejected(both)
        neither=self.payload();neither.pop('new_customer');self.rejected(neither)
        self.assertNotIn('customer_insert',self.store.events)

    def test_missing_customer_names_rejected_before_insert(self):
        for customer in [{},{'first_name':'Synthetic'},{'last_name':'New'}]:
            with self.subTest(customer=customer):
                data=self.payload();data['new_customer']=customer;self.rejected(data)
        self.assertNotIn('customer_insert',self.store.events)

    def test_invalid_customer_fields_rejected_before_insert(self):
        for customer in [None,[], 'invalid',{'first_name':'','last_name':'New'},
                         {'first_name':'  ','last_name':'New'}, {'first_name':'x'*81,'last_name':'New'},
                         {'first_name':'Synthetic','last_name':'New','phone':''},
                         {'first_name':'Synthetic','last_name':'New','email':'invalid'},
                         {'first_name':'Synthetic','last_name':'New','email':''},
                         {'first_name':'Synthetic','last_name':'New','customer_id':123}]:
            with self.subTest(customer=customer):
                data=self.payload();data['new_customer']=customer;self.rejected(data)
        self.assertNotIn('customer_insert',self.store.events)

    def test_optional_customer_fields_can_be_omitted(self):
        data=self.payload();data['new_customer']={'first_name':'Synthetic','last_name':'New'}
        self.assertEqual(self.post(data).status_code,201)
        self.assertIsNone(self.store.customers[100]['phone']);self.assertIsNone(self.store.customers[100]['email'])

    def test_over_capacity_rolls_back_customer(self):
        data=self.payload();data['party_size']=5;self.rejected(data,409)
        self.assertIn('customer_insert',self.store.events);self.assertNotIn('reservation_insert',self.store.events)

    def test_inactive_table_rolls_back_customer(self):
        data=self.payload();data['table_id']=2;self.rejected(data,409)
        self.assertIn('customer_insert',self.store.events)

    def test_missing_table_rolls_back_customer(self):
        data=self.payload();data['table_id']=999;self.rejected(data,404)

    def test_reversed_or_equal_times_roll_back_customer(self):
        for end in ['2035-10-20T17:00:00','2035-10-20T18:00:00']:
            with self.subTest(end=end):
                data=self.payload();data['ends_at']=end;self.rejected(data)
        self.assertEqual(self.store.events.count('rollback'),2)

    def test_invalid_timestamp_rejected_before_insert(self):
        for value in ['not-a-date','2035-10-20T18:00:00+03:00']:
            with self.subTest(value=value):
                data=self.payload();data['starts_at']=value;self.rejected(data)
        self.assertNotIn('customer_insert',self.store.events)

    def test_active_overlap_rolls_back_for_both_active_statuses(self):
        for status in ['CONFIRMED','SEATED']:
            with self.subTest(status=status):
                self.add_overlap(status);self.rejected(self.payload(),409)

    def test_cancelled_reservation_does_not_block(self):
        self.add_overlap('CANCELLED')
        self.assertEqual(self.post(self.payload()).status_code,201)
        self.assertEqual(len(self.store.reservations),2)

    def test_missing_existing_customer_is_404(self):
        data=self.payload();data.pop('new_customer');data['customer_id']=999;self.rejected(data,404)
        self.assertNotIn('customer_insert',self.store.events)

    def test_customer_unique_conflict_rolls_back(self):
        self.store.customers[1]['email']='synthetic@example.invalid'
        self.rejected(self.payload(),409);self.assertNotIn('reservation_insert',self.store.events)

    def test_failure_after_both_inserts_rolls_back_both(self):
        self.store.fail_read=True;self.rejected(self.payload(),500)
        self.assertIn('customer_insert',self.store.events);self.assertIn('reservation_insert',self.store.events)
        self.assertEqual(self.store.events.count('commit'),0)

    def test_commit_failure_rolls_back_both(self):
        self.store.fail_commit=True;self.rejected(self.payload(),500)
        self.assertEqual(self.store.events.count('rollback'),1)

    def test_existing_deadlock_retry_does_not_leave_extra_customers(self):
        self.store.retry_errors=[1213]
        self.assertEqual(self.post(self.payload()).status_code,201)
        self.assertEqual(self.store.events.count('begin'),2);self.assertEqual(self.store.events.count('rollback'),1)
        self.assertEqual(self.store.events.count('commit'),1)
        self.assertEqual(len(self.store.customers),2);self.assertEqual(len(self.store.reservations),1)

    def test_existing_timeout_retry_stops_after_three_attempts(self):
        self.store.retry_errors=[1205,1205,1205]
        self.rejected(self.payload(),503)
        self.assertEqual(self.store.events.count('begin'),3);self.assertEqual(self.store.events.count('rollback'),3)

    def test_csrf_and_authentication_remain_enforced(self):
        before=copy.deepcopy((self.store.customers,self.store.reservations))
        self.assertEqual(self.client.post('/api/reservations',json=self.payload()).status_code,403)
        with self.client.session_transaction() as session:session.pop('user_id')
        self.assertEqual(self.post(self.payload()).status_code,401)
        self.assertEqual((self.store.customers,self.store.reservations),before)
        self.assertNotIn('customer_insert',self.store.events)


if __name__=='__main__':
    unittest.main()
