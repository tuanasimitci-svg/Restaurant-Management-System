"""Reporting against a dedicated in-memory SQLite fixture; network is forbidden.

Exercises real authorization/routes and SELECTs. MariaDB syntax/locking needs
separate loopback instance validation; these tests never read backend/.env.local.
"""
import sqlite3
from types import SimpleNamespace
from time import time
import unittest
from unittest.mock import patch
from decimal import Decimal
from backend.app import create_app
from tests.unit.test_order_batch_sqlite import Connection


class AdminReportingTests(unittest.TestCase):
    def setUp(self):
        guard=patch('backend.app.db.pymysql.connect',side_effect=AssertionError('Network forbidden'))
        self.network=guard.start();self.addCleanup(guard.stop)
        db=sqlite3.connect(':memory:');db.row_factory=sqlite3.Row
        db.create_collation('utf8mb4_unicode_ci',lambda left,right:(left>right)-(left<right))
        self.addCleanup(db.close)
        # Explicit local-only SQLite target is verified before fixture creation.
        self.assertEqual(db.execute('PRAGMA database_list').fetchone()[2],'')
        db.executescript('''
          CREATE TABLE Orders(order_id INTEGER PRIMARY KEY,table_id INTEGER,status TEXT,total_amount NUMERIC,closed_at TEXT);
          CREATE TABLE Restaurant_Tables(table_id INTEGER PRIMARY KEY,table_number INTEGER);
          CREATE TABLE Menu_Items(menu_item_id INTEGER PRIMARY KEY,item_name TEXT,category TEXT);
          CREATE TABLE Order_Items(order_id INTEGER,menu_item_id INTEGER,quantity INTEGER,unit_price NUMERIC);
          CREATE TABLE Payments(payment_id INTEGER PRIMARY KEY,order_id INTEGER,amount NUMERIC,paid_at TEXT,method TEXT,payment_reference TEXT,employee_id INTEGER);
          CREATE TABLE Employees(employee_id INTEGER PRIMARY KEY,first_name TEXT,last_name TEXT);
          CREATE TABLE Payment_Actors(payment_id INTEGER,user_id INTEGER);
          CREATE TABLE User_Accounts(user_id INTEGER,username TEXT);
          INSERT INTO Restaurant_Tables VALUES(9,42),(10,43);
          INSERT INTO Menu_Items VALUES(1,'Historical meal','Yemek'),(2,'Tea','İçecek');
          ALTER TABLE Menu_Items ADD COLUMN item_name_tr TEXT;
          INSERT INTO Orders VALUES(1,9,'CLOSED',100,'2026-10-22 23:59:59'),(2,10,'CLOSED',50,'2026-10-22 00:00:00'),(3,9,'CANCELLED',1000,'2026-10-22 12:00:00'),(4,9,'BILLED',1000,NULL),(5,NULL,'CLOSED',80,'2026-10-23 00:00:00'),(6,9,'CLOSED',500,'2026-10-22 12:00:00');
          INSERT INTO Order_Items VALUES(1,1,2,40),(1,2,1,20),(2,2,2,25),(3,1,1,1000),(4,1,1,1000),(5,1,1,80),(6,1,1,500);
          INSERT INTO Payments VALUES(1,1,40,'2026-10-22 12:00:00','CASH','part',7),(2,1,60,'2026-10-22 23:59:59','CARD','final',7),(3,2,50,'2026-10-22 00:00:00','CASH','second',7),(4,3,1000,'2026-10-22 12:00:00','CASH','cancelled',7),(5,4,50,'2026-10-22 12:00:00','CASH','billed',7),(6,5,80,'2026-10-23 00:00:00','CASH','package',7),(7,6,20,'2026-10-22 12:00:00','CASH','underpaid',7);
        ''')
        self.store=SimpleNamespace(db=db,role='ADMIN',sql=[])
        self.app=create_app(dict(TESTING=True,DB_HOST='127.0.0.1',DB_NAME='restaurant_management_db',DB_USER='synthetic',SECRET_KEY='synthetic-offline-reporting-key-123456',TEST_CONNECTION_FACTORY=lambda:Connection(self.store)))
        self.client=self.app.test_client()
        with self.client.session_transaction() as session:
            session.update(user_id=5,session_version=1,issued_at=int(time()),expires_at=int(time())+1800)
        self.query='start=2026-10-22T00:00:00&end=2026-10-23T00:00:00'

    def tearDown(self):self.network.assert_not_called()

    def test_revenue_summary_and_categories_use_fully_paid_closed_orders(self):
        data=self.client.get('/api/reports/revenue?'+self.query).json['data']
        self.assertEqual(data['order_count'],2)
        self.assertEqual(Decimal(str(data['total_revenue'])),150)
        self.assertEqual(Decimal(str(data['average_order_amount'])),75)
        daily=self.client.get('/api/reports/daily-sales?'+self.query).json['data']
        self.assertEqual(len(daily),1);self.assertEqual(daily[0]['order_count'],2)
        rows=self.client.get('/api/reports/category-revenue?'+self.query).json['data']
        self.assertEqual({r['category']:r['revenue'] for r in rows},{'Yemek':80,'İçecek':70})
        items=self.client.get('/api/reports/top-items?'+self.query).json['data']
        self.assertEqual(sum(r['item_revenue'] for r in items),150)
        self.assertTrue(all(sql.lstrip().startswith('SELECT') for sql in self.store.sql))

    def test_combined_table_and_dates_includes_last_second_excludes_next_midnight(self):
        response=self.client.get('/api/reports/payments?table_number=42&start_date=2026-10-22&end_date=2026-10-22')
        self.assertEqual(response.status_code,200)
        rows=response.json['data'];self.assertTrue(any(p['payment_id']==2 for p in rows))
        self.assertTrue(all(p['table_number']==42 for p in rows))
        self.assertFalse(any(p['payment_id'] in (3,6) for p in rows))
        rows=self.client.get('/api/reports/payments?start_date=2026-10-23&end_date=2026-10-23').json['data']
        self.assertEqual([p['payment_id'] for p in rows],[6]);self.assertIsNone(rows[0]['table_number'])

    def test_invalid_dates_and_pagination(self):
        for query in ('start_date=2026-10-23&end_date=2026-10-22','start_date=garbage','end_date=9999-12-31','table_number=0','table_number=42%20OR%201=1','limit=501','offset=-1'):
            self.assertEqual(self.client.get('/api/reports/payments?'+query).status_code,422,query)
        full=self.client.get('/api/reports/payments').json['data']
        page=self.client.get('/api/reports/payments?limit=2&offset=2').json['data']
        self.assertEqual(page,full[2:4])

    def test_staff_and_anonymous_denied_new_history_and_all_reports(self):
        for role,expected in [('STAFF',403),(None,401)]:
            self.store.role=role
            if role is None:
                with self.client.session_transaction() as session:session.clear()
            for endpoint in ('revenue','daily-sales','top-items','category-revenue','payments','dashboard'):
                self.assertEqual(self.client.get('/api/reports/'+endpoint).status_code,expected,endpoint)
        self.assertEqual(self.client.get('/reports').status_code,302)

    def test_empty_report(self):
        query='start=2020-01-01T00:00:00&end=2020-01-02T00:00:00'
        data=self.client.get('/api/reports/revenue?'+query).json['data']
        self.assertEqual(data,dict(order_count=0,total_revenue=0,average_order_amount=0))
        self.assertEqual(self.client.get('/api/reports/category-revenue?'+query).json['data'],[])
        self.assertEqual(self.client.get('/api/reports/payments?table_number=999').json['data'],[])

    def test_admin_report_page_and_staff_denied(self):
        self.assertEqual(self.client.get('/reports').status_code,200)
        self.store.role='STAFF'
        self.assertEqual(self.client.get('/reports').status_code,403)


    def test_dashboard_single_snapshot_reconciles_sales_and_separates_collection(self):
        before=list(self.store.db.iterdump())
        response=self.client.get('/api/reports/dashboard?'+self.query)
        self.assertEqual(response.status_code,200)
        data=response.json['data']
        self.assertEqual(data['summary']['order_count'],2)
        self.assertEqual(Decimal(str(data['summary']['total_revenue'])),150)
        self.assertEqual(Decimal(str(data['summary']['average_order_amount'])),75)
        self.assertEqual(Decimal(str(data['summary']['collected_amount'])),1220)
        self.assertEqual(sum(Decimal(str(r['revenue'])) for r in data['categories']),150)
        self.assertEqual(sum(Decimal(str(r['sales_amount'])) for r in data['daily']),150)
        self.assertEqual(sum(Decimal(str(r['item_revenue'])) for r in data['top_items']),150)
        self.assertLessEqual(len(data['recent_payments']),5)
        self.assertTrue(all(r['paid_at'].startswith('2026-10-22') for r in data['recent_payments']))
        self.assertEqual(list(self.store.db.iterdump()),before)
        self.assertEqual(sum(sql.lstrip().startswith('WITH eligible') for sql in self.store.sql),1)

    def test_dashboard_empty_period_and_invalid_range(self):
        response=self.client.get('/api/reports/dashboard?start=2020-01-01T00:00:00&end=2020-01-02T00:00:00')
        self.assertEqual(response.status_code,200)
        data=response.json['data']
        self.assertTrue(all(Decimal(str(v))==0 for v in data['summary'].values()))
        for name in ('categories','daily','top_items','recent_payments'):self.assertEqual(data[name],[])
        self.assertEqual(self.client.get('/api/reports/dashboard?start=2026-10-23T00:00:00&end=2026-10-22T00:00:00').status_code,422)

    def test_dashboard_midnight_and_missing_table_are_preserved(self):
        data=self.client.get('/api/reports/dashboard?start=2026-10-23T00:00:00&end=2026-10-24T00:00:00').json['data']
        self.assertEqual(Decimal(str(data['summary']['total_revenue'])),80)
        self.assertEqual(Decimal(str(data['summary']['collected_amount'])),80)
        self.assertEqual(len(data['recent_payments']),1)
        self.assertIsNone(data['recent_payments'][0]['table_number'])
