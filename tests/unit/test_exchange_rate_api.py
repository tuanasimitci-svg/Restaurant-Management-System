"""Exchange rate setting (migration 004): everyone reads it, only a manager changes it, values are exact decimals."""
from decimal import Decimal
from unittest.mock import patch
import unittest
from tests.unit import test_table_creation as fixture
Cursor = fixture.Cursor
CSRF = {'X-CSRF-Token': 'synthetic-table-csrf'}


class ExchangeRateApiTests(unittest.TestCase):
    setUp = fixture.TableCreationTests.setUp
    tearDown = fixture.TableCreationTests.tearDown

    def run_with_rates(self, stored):
        original, writes = Cursor.execute, []

        def execute(cursor, sql, params=()):
            flat = ' '.join(sql.split())
            if flat.startswith('SELECT currency_code, units_per_usd, updated_at FROM Exchange_Rates'):
                cursor.row = dict(stored) if stored else None
                cursor.rows = [cursor.row] if stored else []
                return
            if flat.startswith('INSERT INTO Exchange_Rates'):
                writes.append((flat, params))
                stored.clear()
                stored.update(currency_code='TRY', units_per_usd=params[0], updated_at='2026-12-07T15:00:00')
                return
            return original(cursor, sql, params)
        return patch.object(Cursor, 'execute', execute), writes

    def test_staff_and_managers_read_the_rate_and_a_missing_row_falls_back_to_the_default(self):
        stored = {}
        patcher, _ = self.run_with_rates(stored)
        with patcher:
            for role in ('ADMIN', 'STAFF'):
                self.store.role = role
                response = self.client.get('/api/settings/exchange-rate')
                self.assertEqual(response.status_code, 200)
                self.assertEqual(Decimal(str(response.json['data']['units_per_usd'])), Decimal('51.0000'))
                self.assertEqual(response.json['data']['currency_code'], 'TRY')

    def test_a_manager_saves_an_exact_rate_with_upsert(self):
        stored = {'currency_code': 'TRY', 'units_per_usd': Decimal('51.0000'), 'updated_at': None}
        patcher, writes = self.run_with_rates(stored)
        with patcher:
            self.store.role = 'ADMIN'
            response = self.client.put('/api/settings/exchange-rate', json={'units_per_usd': '42,5'}, headers=CSRF)
        self.assertEqual(response.status_code, 200, response.json)
        self.assertEqual(writes[0][1], (Decimal('42.5000'),))
        self.assertIn('ON DUPLICATE KEY UPDATE', writes[0][0])
        self.assertEqual(Decimal(str(response.json['data']['units_per_usd'])), Decimal('42.5000'))

    def test_staff_cannot_change_the_rate(self):
        patcher, writes = self.run_with_rates({})
        with patcher:
            self.store.role = 'STAFF'
            response = self.client.put('/api/settings/exchange-rate', json={'units_per_usd': '40'}, headers=CSRF)
        self.assertEqual(response.status_code, 403)
        self.assertEqual(writes, [])

    def test_invalid_rates_are_rejected_before_any_write(self):
        patcher, writes = self.run_with_rates({})
        with patcher:
            self.store.role = 'ADMIN'
            for value in ('0', '-1', '51.12345', 'abc', 51.5, True, None, '100000000'):
                response = self.client.put('/api/settings/exchange-rate', json={'units_per_usd': value}, headers=CSRF)
                self.assertIn(response.status_code, (400, 422), value)
        self.assertEqual(writes, [])

    def test_csrf_is_required_to_change_the_rate(self):
        patcher, writes = self.run_with_rates({})
        with patcher:
            self.store.role = 'ADMIN'
            response = self.client.put('/api/settings/exchange-rate', json={'units_per_usd': '40'})
        self.assertIn(response.status_code, (400, 403))
        self.assertEqual(writes, [])


if __name__ == '__main__':
    unittest.main()
