"""Offline Flask API tests; the strict fake permits no real database connection."""
import copy
from time import time
import unittest
from unittest.mock import patch

from pymysql.err import IntegrityError, OperationalError
from backend.app import create_app


class Store:
    def __init__(self):
        self.role = 'ADMIN'
        self.rows = {40: dict(table_id=40, table_number=3, capacity=2, is_active=1)}
        self.next_id = 1001
        self.insert_attempts = 0
        self.rollbacks = 0
        self.commits = 0
        self.fail_read = self.fail_commit = self.deny_insert = False

    def connect(self): return Connection(self)


class Connection:
    def __init__(self, store): self.store, self.snapshot = store, None
    def cursor(self): return Cursor(self)
    def begin(self): self.snapshot = copy.deepcopy(self.store.rows)
    def commit(self):
        if self.store.fail_commit:
            raise RuntimeError('synthetic commit failure')
        self.store.commits += 1
        self.snapshot = None
    def rollback(self):
        if self.snapshot is not None:
            self.store.rows = self.snapshot
            self.snapshot = None
        self.store.rollbacks += 1
    def close(self): pass


class Cursor:
    def __init__(self, connection): self.connection = connection
    def __enter__(self): return self
    def __exit__(self, *_): return False
    def fetchone(self): return self.row
    def fetchall(self): return self.rows
    def execute(self, sql, params=()):
        sql = ' '.join(sql.split())
        store = self.connection.store
        self.row, self.rows = None, []
        if sql.startswith('SELECT * FROM User_Accounts'):
            self.row = dict(user_id=5, username='synthetic-table-user', account_role=store.role,
                            employee_id=7 if store.role == 'STAFF' else None, is_active=1,
                            session_version=1, must_change_password=0)
        elif sql.startswith('SELECT employee_id,first_name,last_name,role,is_active FROM Employees'):
            self.row = dict(employee_id=7, first_name='Synthetic', last_name='Staff', role='CASHIER', is_active=1)
        elif sql.startswith('INSERT INTO Restaurant_Tables '):
            store.insert_attempts += 1
            if store.deny_insert:
                raise OperationalError(1142, 'synthetic INSERT denied')
            columns = sql.split('(', 1)[1].split(')', 1)[0].split(',')
            data = dict(zip(columns, params))
            if any(r['table_number'] == data['table_number'] for r in store.rows.values()):
                raise IntegrityError(1062, 'synthetic unique constraint')
            identifier = store.next_id
            store.next_id += 1  # Like InnoDB, consumed IDs need not be reclaimed by rollback.
            store.rows[identifier] = dict(data, table_id=identifier)
            self.lastrowid = identifier
        elif sql.startswith('SELECT * FROM Restaurant_Tables WHERE table_id='):
            if store.fail_read:
                raise RuntimeError('synthetic read failure after INSERT')
            self.row = dict(store.rows[params[0]])
        elif sql.startswith('SELECT t.*') and 'FROM Restaurant_Tables t ORDER BY t.table_number' in sql:
            limit, offset = params
            self.rows = [dict(r, is_occupied=0, has_seated_party=0)
                         for r in sorted(store.rows.values(), key=lambda r: r['table_number'])][offset:offset+limit]
        else:
            raise AssertionError('Unexpected fake SQL: ' + sql)


class TableCreationTests(unittest.TestCase):
    def setUp(self):
        guard = patch('backend.app.db.pymysql.connect', side_effect=AssertionError('Real database forbidden'))
        self.network = guard.start()
        self.addCleanup(guard.stop)
        self.store = Store()
        self.app = create_app(dict(TESTING=True, SECRET_KEY='synthetic-offline-table-session-key-12345',
                                   DB_USER='synthetic-offline-user', DB_NAME='restaurant_management_db',
                                   TEST_CONNECTION_FACTORY=self.store.connect))
        self.client = self.app.test_client()
        with self.client.session_transaction() as session:
            now = int(time())
            session.update(user_id=5, session_version=1, issued_at=now, expires_at=now+1800,
                           csrf_token='synthetic-table-csrf')

    def tearDown(self): self.network.assert_not_called()

    def post(self, data):
        return self.client.post('/api/tables', json=data, headers={'X-CSRF-Token':'synthetic-table-csrf'})

    def rejected(self, data, status=422):
        before = copy.deepcopy(self.store.rows)
        response = self.post(data)
        self.assertEqual(response.status_code, status)
        self.assertEqual(self.store.rows, before)
        return response

    def test_admin_success_and_server_generated_id(self):
        response = self.post(dict(table_number=12, capacity=4))
        self.assertEqual(response.status_code, 201)
        row = response.json['data']
        self.assertEqual(row, dict(table_id=1001, table_number=12, capacity=4, is_active=1))
        self.assertEqual(self.store.rows[1001], row)
        self.assertEqual(self.store.commits, 1)

    def test_explicit_inactive_flag(self):
        response = self.post(dict(table_number=12, capacity=1, is_active=False))
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json['data']['is_active'], 0)

    def test_range_boundaries(self):
        for number, capacity in [(1, 1), (65535, 100)]:
            with self.subTest(number=number):
                self.assertEqual(self.post(dict(table_number=number, capacity=capacity)).status_code, 201)

    def test_staff_denied_before_insert(self):
        self.store.role = 'STAFF'
        self.assertEqual(self.rejected(dict(table_number=12, capacity=4), 403).json['error']['code'], 'forbidden')
        self.assertEqual(self.store.insert_attempts, 0)

    def test_missing_required_fields(self):
        for data in [{}, {'capacity':4}, {'table_number':12}]:
            with self.subTest(data=data): self.rejected(data)
        self.assertEqual(self.store.insert_attempts, 0)

    def test_invalid_table_numbers(self):
        for value in [0, -1, 65536, '12', 1.5, True, None]:
            with self.subTest(value=value): self.rejected(dict(table_number=value, capacity=4))
        self.assertEqual(self.store.insert_attempts, 0)

    def test_invalid_capacities(self):
        for value in [0, -1, 101, '4', 1.5, True, None]:
            with self.subTest(value=value): self.rejected(dict(table_number=12, capacity=value))
        self.assertEqual(self.store.insert_attempts, 0)

    def test_invalid_active_values(self):
        for value in [0, 1, 'true', 'false', None, []]:
            with self.subTest(value=value): self.rejected(dict(table_number=12, capacity=4, is_active=value))
        self.assertEqual(self.store.insert_attempts, 0)

    def test_client_table_id_is_rejected(self):
        self.rejected(dict(table_id=500, table_number=12, capacity=4))
        self.assertEqual(self.store.insert_attempts, 0)

    def test_unique_constraint_is_authority_for_duplicate(self):
        response = self.rejected(dict(table_number=3, capacity=4), 409)
        self.assertEqual(response.json['error']['code'], 'conflict')
        self.assertIn('already in use', response.json['error']['message'])
        self.assertEqual(self.store.insert_attempts, 1)
        self.assertEqual(self.store.rollbacks, 1)

    def test_created_table_is_in_get_listing(self):
        created = self.post(dict(table_number=12, capacity=4)).json['data']
        response = self.client.get('/api/tables?limit=100&offset=0')
        self.assertEqual(response.status_code, 200)
        self.assertEqual([r['table_number'] for r in response.json['data']], [3, 12])
        self.assertEqual(response.json['data'][1]['table_id'], created['table_id'])

    def test_read_failure_after_insert_rolls_back(self):
        self.store.fail_read = True
        self.rejected(dict(table_number=12, capacity=4), 500)
        self.assertEqual(self.store.insert_attempts, 1)
        self.assertEqual(self.store.rollbacks, 1)

    def test_commit_failure_rolls_back(self):
        self.store.fail_commit = True
        self.rejected(dict(table_number=12, capacity=4), 500)
        self.assertEqual(self.store.commits, 0)
        self.assertEqual(self.store.rollbacks, 1)

    def test_missing_db_permission_returns_existing_error_without_mutation(self):
        self.store.deny_insert = True
        self.rejected(dict(table_number=12, capacity=4), 503)
        self.assertEqual(self.store.rollbacks, 1)

    def test_csrf_remains_required(self):
        before = copy.deepcopy(self.store.rows)
        self.assertEqual(self.client.post('/api/tables', json=dict(table_number=12, capacity=4)).status_code, 403)
        self.assertEqual(self.store.rows, before)
        self.assertEqual(self.store.insert_attempts, 0)

    def test_anonymous_user_cannot_create(self):
        with self.client.session_transaction() as session:
            session.pop('user_id')
        self.rejected(dict(table_number=12, capacity=4), 401)
        self.assertEqual(self.store.insert_attempts, 0)


if __name__ == '__main__':
    unittest.main()
