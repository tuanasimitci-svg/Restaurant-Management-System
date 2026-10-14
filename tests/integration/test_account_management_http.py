"""Actual loopback HTTP account form payloads, not browser interaction."""
import argparse
import io
import json
import unittest
from uuid import uuid4
import test_backend as base
from test_account_management import AccountTests
from test_frontend_api_http import HTTPClient

class AccountHTTPTests(AccountTests):
    def setUp(self):
        super().setUp()
        self.client=HTTPClient()
        self.authenticate_client()

    def test_http_account_lifecycle(self):
        row,password=self.staff_account()
        staff=HTTPClient()
        token=self.authenticate_client(staff,row['username'],password,'STAFF')
        self.assertEqual(staff.open('/api/tables').status_code,403)
        self.assertEqual(staff.open('/api/auth/change-password',method='POST',json={'current_password':password,'new_password':uuid4().hex}).status_code,403)
        new=uuid4().hex
        response=staff.open('/api/auth/change-password',method='POST',json={'current_password':password,'new_password':new},headers={'X-CSRF-Token':token})
        self.assertEqual(response.status_code,200)
        token=self.authenticate_client(staff,row['username'],new,'STAFF')
        self.assertEqual(staff.open('/api/tables').status_code,200)
        self.assertEqual(staff.open('/api/staff-accounts').status_code,403)
        self.api('PATCH',f"/staff-accounts/{row['employee_id']}",{'full_name':'HTTP Updated','role':'CASHIER'})
        self.assertEqual(staff.open('/api/auth/me').status_code,401)
        replacement=uuid4().hex
        self.api('POST',f"/staff-accounts/{row['employee_id']}/password",{'temporary_password':replacement})
        token=self.authenticate_client(staff,row['username'],replacement,'STAFF')
        self.assertTrue(staff.open('/api/auth/me').get_json()['data']['must_change_password'])
        self.api('PATCH',f"/staff-accounts/{row['employee_id']}",{'is_active':False})
        self.assertEqual(staff.open('/api/auth/me').status_code,401)

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--allow-fixture-commit-and-cleanup',action='store_true')
    if not parser.parse_args().allow_fixture_commit_and_cleanup:parser.error('Owned fixture approval required')
    base.APP=base.create_app({'TESTING':True,'LOGIN_IP_LIMIT':1000})
    before=base.fingerprint();stream=io.StringIO()
    names=['test_http_account_lifecycle','test_unique_username_rolls_back_employee_creation','test_existing_employee_binding_and_edit_atomicity']
    result=unittest.TextTestRunner(stream=stream,verbosity=2).run(unittest.TestSuite(AccountHTTPTests(n) for n in names))
    after=base.fingerprint();target=base.ROOT/'docs/account_management_test_results'
    (target/'http.txt').write_text(stream.getvalue(),encoding='utf-8')
    (target/'http.json').write_text(json.dumps({'tests':result.testsRun,'failures':len(result.failures),'errors':len(result.errors),'before_sha256':before,'after_sha256':after,'original_dataset_preserved':before==after,'browser_forms_tested':False},indent=2),encoding='utf-8')
    print(stream.getvalue());raise SystemExit(0 if result.wasSuccessful() and before==after else 1)
