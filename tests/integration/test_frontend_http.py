"""Read-only frontend delivery/contract checks, not a browser rendering test."""
import hashlib
import json
import sys
import unittest
from pathlib import Path
from urllib.request import urlopen

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'backend'))
from app import create_app

PAGES=['dashboard','customers','tables','reservations','menu','orders','payments','employees','reports']


class FrontendDelivery(unittest.TestCase):
    def test_anonymous_nine_pages_and_root_redirect_to_login(self):
        for page in ['',*PAGES]:
            with self.subTest(page=page), urlopen('http://127.0.0.1:5000/'+page,timeout=10) as response:
                self.assertEqual(response.status,200)
                html=response.read().decode()
                self.assertTrue(response.url.endswith('/login'))
                self.assertIn('<html lang="tr">',html)
                self.assertIn('/static/js/login.js',html)
                self.assertIn('Yönetici Girişi',html)
                self.assertIn('Garson / Kasiyer Girişi',html)
                self.assertNotIn('DB_PASSWORD',html)

    def test_local_frontend_assets_served(self):
        for file in ['css/dashboard.css','js/core.js','js/dashboard.js','js/login.js','js/change_password.js']:
            with self.subTest(file=file),urlopen('http://127.0.0.1:5000/static/'+file,timeout=10) as response:
                self.assertEqual(response.status,200)
                self.assertGreater(len(response.read()),100)

    def test_existing_36_api_contracts_preserved(self):
        app=create_app()
        actual=sorted((m,r.rule) for r in app.url_map.iter_rules() if r.rule.startswith('/api/') for m in r.methods-{'HEAD','OPTIONS'})
        baseline=json.loads((ROOT/'docs/backend_test_results/endpoint_inventory.json').read_text())
        expected=sorted((r['method'],r['path']) for r in baseline)
        self.assertEqual(len(expected),36)
        self.assertTrue(set(expected)<=set(actual))
        self.assertEqual(set(actual)-set(expected),{('GET','/api/employee-options'),('GET','/api/payments/<int:identifier>/attribution'),
            ('GET','/api/auth/csrf'),('GET','/api/auth/me'),('POST','/api/auth/login'),('POST','/api/auth/logout'),('POST','/api/auth/change-password'),
            ('GET','/api/staff-accounts'),('POST','/api/staff-accounts'),
            ('PATCH','/api/staff-accounts/<int:employee_id>'),('POST','/api/staff-accounts/<int:employee_id>/password')})

    def test_schema_and_seed_fingerprints_unchanged(self):
        expected={'schema.sql':'E483090304D1BE49448473ACA7C4E746A7F3E9327AA85A6C5BDD138455832300',
                  'schema_mariadb.sql':'960717A8D636D97E2AA9BE131802CC61A7CEB2B1F8F102361562195533917D46',
                  'seed.sql':'83AC99E804FEB154C1FB953D5D0ED4CCA171A57341925D29397B3512A8289694'}
        for file,digest in expected.items():
            self.assertEqual(hashlib.sha256((ROOT/'database'/file).read_bytes()).hexdigest().upper(),digest)

    def test_safe_rendering_and_responsive_source(self):
        sources=[(ROOT/'backend/app/static/js'/file).read_text(encoding='utf-8') for file in ['core.js','dashboard.js']]
        for source in sources:
            self.assertNotIn('.innerHTML',source)
            self.assertNotIn('insertAdjacentHTML',source)
            self.assertNotIn('document.write',source)
        self.assertIn('document.createTextNode',sources[0])
        css=(ROOT/'backend/app/static/css/dashboard.css').read_text()
        for breakpoint in ['1150px','900px','700px']:self.assertIn(breakpoint,css)
        self.assertIn('prefers-reduced-motion',css)


if __name__=='__main__':
    import io
    output=io.StringIO()
    result=unittest.TextTestRunner(stream=output,verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(FrontendDelivery))
    target=ROOT/'docs/frontend_test_results';target.mkdir(exist_ok=True)
    (target/'http_delivery.txt').write_text(output.getvalue(),encoding='utf-8')
    (target/'http_delivery.json').write_text(json.dumps({'tests_run':result.testsRun,'failures':len(result.failures),'errors':len(result.errors),
      'pages_checked':['/',*[f'/{p}' for p in PAGES]],'browser_rendering_tested':False},indent=2),encoding='utf-8')
    print(output.getvalue());sys.exit(0 if result.wasSuccessful() else 1)
