"""Offline localization checks; any SQL connection would fail this suite."""
import unittest
from flask import render_template
from backend.app import create_app
from backend.app.ui import SERVICE_PAGES, MANAGEMENT_PAGES
class LocalizationTests(unittest.TestCase):
    def setUp(self):
        self.app=create_app(dict(TESTING=True,DB_HOST='127.0.0.1',DB_PORT=1,DB_PROFILE='local',DB_NAME='restaurant_management_db',DB_USER='offline_test',DB_PASSWORD='unused',SECRET_KEY='offline-localization-test-key-32-chars'))
    def test_english_login_and_selector(self):
        r=self.app.test_client().get('/login')
        self.assertEqual(r.status_code,200);self.assertIn(b'lang="en"',r.data);self.assertIn(b'class="seg lang-seg"',r.data);self.assertIn(b'data-lang="tr"',r.data);self.assertNotIn(b'language-select',r.data);self.assertIn(b'Sign in',r.data)
    def test_turkish_login_without_database(self):
        c=self.app.test_client();c.set_cookie('turquoise_language','tr');r=c.get('/login')
        self.assertEqual(r.status_code,200);self.assertIn('Giriş yap',r.text);self.assertIn('lang="tr"',r.text);self.assertIn('Kullanıcı adı',r.text)
    def test_cookie_injection_cannot_choose_an_arbitrary_locale(self):
        c=self.app.test_client();c.set_cookie('turquoise_language','<script>');r=c.get('/login');self.assertIn('lang="en"',r.text)
    def test_both_roles_keep_their_navigation_and_escape_names(self):
        for role in ('ADMIN','STAFF'):
            with self.app.test_request_context('/orders',headers={'Cookie':'turquoise_language=tr'}):
                nav=[('Service',SERVICE_PAGES)]+([('Management',MANAGEMENT_PAGES)] if role=='ADMIN' else [])
                html=render_template('dashboard.html',user=dict(role=role,employee_id=1,display_name='<script>alert(1)</script>'),navigation=nav,csrf='offline')
                self.assertIn('Masalar',html);self.assertEqual('Yönetim' in html,role=='ADMIN');self.assertNotIn('<script>alert(1)</script>',html)
