"""Offline route contract tests. Service mocks do not prove live trigger execution."""
from unittest.mock import patch
import unittest
from tests.unit import test_table_creation as fixture
Cursor = fixture.Cursor


class OrderManagementTests(unittest.TestCase):
    # Reuse the strict, network-blocked authentication/transaction fixture.
    setUp = fixture.TableCreationTests.setUp
    tearDown = fixture.TableCreationTests.tearDown
    def test_list_enrichment_uses_left_join_and_pagination(self):
        original = Cursor.execute
        queries = []

        def execute(cursor, sql, params=()):
            if 'FROM v_order_balances b JOIN Orders o' in sql:
                queries.append((sql, params))
                cursor.rows = [dict(order_id=50, table_id=40, table_number=3,
                                    ordered_at='2026-10-18T12:00:00', total_amount='70.00')]
                if 'AS order_employee_name' in sql:
                    cursor.rows[0]['order_employee_name'] = 'Synthetic Creator'
                return
            if 'FROM Order_Items i JOIN Menu_Items m' in sql:
                cursor.rows = []  # item_lines preview query; covered by its own test below
                return
            return original(cursor, sql, params)

        with patch.object(Cursor, 'execute', execute):
            for role in ('ADMIN', 'STAFF'):
                self.store.role = role
                response = self.client.get('/api/orders?limit=20&offset=3')
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json['data'][0]['table_number'], 3)
                self.assertEqual('order_employee_name' in response.json['data'][0], role == 'ADMIN')
        self.assertEqual(queries[0][1], (20, 3))
        self.assertIn('LEFT JOIN Restaurant_Tables', queries[0][0])
        self.assertIn('LEFT JOIN Employees e ON e.employee_id=o.employee_id', queries[0][0])
        self.assertIn("CONCAT_WS(' ', e.first_name, e.last_name)", queries[0][0])
        self.assertNotIn('Payments', queries[0][0])
        self.assertNotIn('LEFT JOIN Employees', queries[1][0])

    def test_list_adds_item_lines_with_one_query_per_page(self):
        original = Cursor.execute
        line_queries = []

        def execute(cursor, sql, params=()):
            if 'FROM v_order_balances b JOIN Orders o' in sql:
                cursor.rows = [dict(order_id=51, table_id=None, table_number=None, ordered_at='2026-10-18T12:05:00', total_amount='0.00'),
                               dict(order_id=50, table_id=40, table_number=3, ordered_at='2026-10-18T12:00:00', total_amount='70.00')]
                return
            if 'FROM Order_Items i JOIN Menu_Items m' in sql:
                line_queries.append((' '.join(sql.split()), params))
                cursor.rows = [dict(order_id=50, line_number=1, item_name='Mercimek Çorbası', quantity=2),
                               dict(order_id=50, line_number=2, item_name='Ayran', quantity=1)]
                return
            return original(cursor, sql, params)

        with patch.object(Cursor, 'execute', execute):
            response = self.client.get('/api/orders?limit=20&offset=0')
        self.assertEqual(response.status_code, 200)
        data = {row['order_id']: row for row in response.json['data']}
        self.assertEqual(data[50]['item_lines'], [{'item_name': 'Mercimek Çorbası', 'item_name_tr': None, 'quantity': 2}, {'item_name': 'Ayran', 'item_name_tr': None, 'quantity': 1}])
        self.assertEqual(data[51]['item_lines'], [])
        self.assertEqual(len(line_queries), 1)
        self.assertEqual(line_queries[0][1], (51, 50))
        self.assertIn('WHERE i.order_id IN (%s,%s)', line_queries[0][0])
        self.assertIn('ORDER BY i.order_id, i.line_number', line_queries[0][0])

    def test_staff_multi_item_payload_and_database_total_response(self):
        self.store.role = 'STAFF'
        payload = dict(employee_id=7, table_id=40, order_type='DINE_IN',
                       items=[dict(menu_item_id=1, quantity=2), dict(menu_item_id=2, quantity=3)])
        with patch('backend.app.routes.s.create_order', return_value=dict(order_id=50, total_amount='999.00', items=payload['items'])) as create:
            response = self.client.post('/api/orders', json=payload, headers={'X-CSRF-Token':'synthetic-table-csrf'})
            self.assertEqual(response.status_code, 201)
            self.assertEqual(response.json['data']['total_amount'], '999.00')
            self.assertIsNone(create.call_args.args[1]['customer_id'])
            self.assertEqual(create.call_args.args[1]['items'][1]['quantity'], 3)

    def test_staff_cannot_attribute_order_to_another_employee(self):
        self.store.role = 'STAFF'
        with patch('backend.app.routes.s.create_order') as create:
            response = self.client.post('/api/orders', json=dict(employee_id=8, table_id=40, order_type='DINE_IN'), headers={'X-CSRF-Token':'synthetic-table-csrf'})
            self.assertEqual(response.status_code, 403)
            create.assert_not_called()

    def test_client_price_and_total_are_not_accepted(self):
        with patch('backend.app.routes.s.create_order') as create:
            for extra in ({'total_amount':'1.00'}, {'items':[dict(menu_item_id=1, quantity=1, unit_price='1.00')]}):
                response = self.client.post('/api/orders', json=dict(employee_id=7, order_type='TAKEAWAY', **extra), headers={'X-CSRF-Token':'synthetic-table-csrf'})
                self.assertEqual(response.status_code, 422)
            create.assert_not_called()

    def test_staff_management_permissions_remain_denied(self):
        self.store.role = 'STAFF'
        self.assertEqual(self.client.get('/api/reports/daily-sales').status_code, 403)
        self.assertEqual(self.client.patch('/api/menu-items/1', json={'current_price':'1.00'}, headers={'X-CSRF-Token':'synthetic-table-csrf'}).status_code, 403)

    def test_failed_order_service_rolls_back_request(self):
        from backend.app.errors import APIError
        with patch('backend.app.routes.s.create_order', side_effect=APIError('Synthetic unavailable product', 409, 'business_conflict')):
            response = self.client.post('/api/orders', json=dict(employee_id=7, order_type='TAKEAWAY', items=[dict(menu_item_id=1, quantity=1)]), headers={'X-CSRF-Token':'synthetic-table-csrf'})
            self.assertEqual(response.status_code, 409)
            self.assertEqual(self.store.commits, 0)
            self.assertEqual(self.store.rollbacks, 1)

    def test_admin_can_create_order_and_invalid_quantity_stops_service(self):
        with patch('backend.app.routes.s.create_order', return_value=dict(order_id=50, total_amount='50.00')) as create:
            for quantity in (0, -1, 1.5, 1000):
                response = self.client.post('/api/orders', json=dict(employee_id=7, order_type='TAKEAWAY', items=[dict(menu_item_id=1, quantity=quantity)]), headers={'X-CSRF-Token':'synthetic-table-csrf'})
                self.assertEqual(response.status_code, 422)
            create.assert_not_called()
            response = self.client.post('/api/orders', json=dict(employee_id=7, order_type='TAKEAWAY', items=[dict(menu_item_id=1, quantity=1)]), headers={'X-CSRF-Token':'synthetic-table-csrf'})
            self.assertEqual(response.status_code, 201)
