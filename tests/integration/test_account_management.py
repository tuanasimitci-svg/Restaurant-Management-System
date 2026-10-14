"""Real MariaDB account lifecycle tests; UUID-owned fixtures only."""
import argparse
import io
import json
import unittest
from uuid import uuid4
from click.testing import CliRunner
import test_backend as base
from app.db import one
from werkzeug.security import check_password_hash
from manage import cli

class AccountTests(base.BackendTests):
    def setUp(self):
        self.extra_employees=[]
        super().setUp()

    def cleanup_fixtures(self):
        super().cleanup_fixtures()
        conn=base.db_connection()
        try:
            with conn.cursor() as c:
                for eid in self.extra_employees:
                    c.execute('DELETE FROM Employees WHERE employee_id=%s',(eid,))
            conn.commit()
        finally:conn.close()

    def staff_account(self, role='WAITER', existing=None):
        name=self.tag.lower()+'-'+uuid4().hex[:6]
        password=uuid4().hex
        payload={'username':name,'temporary_password':password}
        if existing:payload['employee_id']=existing
        else:payload.update(full_name='Test Account',role=role)
        row=self.api('POST','/staff-accounts',payload,201)
        self.account_ids.append(row['user_id'])
        if not existing:self.extra_employees.append(row['employee_id'])
        return row,password

    def login_staff(self,row,password):
        client=base.APP.test_client()
        token=self.authenticate_client(client,row['username'],password,'STAFF')
        return client,token

    def activate_password(self,row,password):
        client,token=self.login_staff(row,password)
        new=uuid4().hex
        response=client.post('/api/auth/change-password',json={'current_password':password,'new_password':new},headers={'X-CSRF-Token':token})
        self.assertEqual(response.status_code,200,response.json)
        client,token=self.login_staff(row,new)
        return client,token,new

    def test_username_allowed_characters_and_rejected_input(self):
        from app.auth import username
        sample='orhan123456789.-_'
        self.assertEqual(username(sample),sample)
        for invalid in ('orhan name','Orhan','orhan@name','orhan/name','orhan\\name','ab','x'*81):
            with self.assertRaises(ValueError):username(invalid)
        name=self.tag.lower()+'-'+sample
        password=uuid4().hex
        row=self.api('POST','/staff-accounts',{'username':name,'temporary_password':password,'employee_id':self.waiter},201)
        self.account_ids.append(row['user_id'])
        client,token=self.login_staff(row,password)
        self.assertEqual(client.get('/api/auth/me').json['data']['username'],name)

    def test_admin_login_and_private_cli_bootstrap_reset(self):
        self.assertEqual(self.client.get('/api/auth/me').json['data']['role'],'ADMIN')
        name=self.tag.lower()+'-cli';password=uuid4().hex
        result=CliRunner().invoke(cli,['create-account','--username',name,'--role','ADMIN'],input=password+'\n'+password+'\n')
        self.assertEqual(result.exit_code,0,result.output)
        self.assertNotIn(password,result.output)
        conn=base.db_connection()
        try:
            with conn.cursor() as c:
                uid=one(c,'SELECT user_id FROM User_Accounts WHERE username=%s',(name,))['user_id']
                self.account_ids.append(uid)
        finally:conn.close()
        client=base.APP.test_client();self.authenticate_client(client,name,password,'ADMIN')
        new=uuid4().hex
        result=CliRunner().invoke(cli,['reset-password','--username',name],input=new+'\n'+new+'\n')
        self.assertEqual(result.exit_code,0,result.output);self.assertNotIn(new,result.output)
        self.assertEqual(client.get('/api/auth/me').status_code,401)
        self.authenticate_client(client,name,new,'ADMIN')

    def test_separate_waiter_cashier_accounts_and_safe_listing(self):
        for role in ('WAITER','CASHIER'):
            row,password=self.staff_account(role)
            client,token=self.login_staff(row,password)
            self.assertEqual(client.get('/api/auth/me').json['data']['employee_id'],row['employee_id'])
            self.assertTrue(client.get('/api/auth/me').json['data']['must_change_password'])
            conn=base.db_connection()
            try:
                with conn.cursor() as c:
                    value=one(c,'SELECT password_hash FROM User_Accounts WHERE user_id=%s',(row['user_id'],))['password_hash']
                    self.assertTrue(value.startswith('scrypt:'));self.assertTrue(check_password_hash(value,password))
            finally:conn.close()
        rows=self.api('GET','/staff-accounts')
        self.assertNotIn('password_hash',json.dumps(rows));self.assertNotIn(password,json.dumps(rows))

    def test_unique_username_rolls_back_employee_creation(self):
        row,password=self.staff_account()
        conn=base.db_connection()
        try:
            with conn.cursor() as c:
                before=one(c,'SELECT COUNT(*) AS n FROM Employees')['n']
        finally:conn.close()
        self.api('POST','/staff-accounts',{'username':row['username'],'temporary_password':uuid4().hex,'full_name':'Duplicate Person','role':'WAITER'},409)
        conn=base.db_connection()
        try:
            with conn.cursor() as c:self.assertEqual(before,one(c,'SELECT COUNT(*) AS n FROM Employees')['n'])
        finally:conn.close()

    def test_first_login_gate_wrong_current_reuse_and_change(self):
        row,password=self.staff_account();client,token=self.login_staff(row,password)
        response=client.get('/api/tables');self.assertEqual(response.status_code,403)
        self.assertEqual(response.json['error']['code'],'password_change_required')
        self.assertEqual(client.get('/tables').location,'/change-password')
        self.assertEqual(client.get('/change-password').status_code,200)
        for old,new,expected in [(uuid4().hex,uuid4().hex,400),(password,password,400),(password,'short',422)]:
            response=client.post('/api/auth/change-password',json={'current_password':old,'new_password':new},headers={'X-CSRF-Token':token})
            self.assertEqual(response.status_code,expected)
        # Spaces are significant, not stripped by API/UI validation.
        new=' '+uuid4().hex+' '
        response=client.post('/api/auth/change-password',json={'current_password':password,'new_password':new},headers={'X-CSRF-Token':token})
        self.assertEqual(response.status_code,200)
        self.assertEqual(client.get('/api/auth/me').status_code,401)
        token=self.authenticate_client(client,row['username'],new,'STAFF')
        self.assertFalse(client.get('/api/auth/me').json['data']['must_change_password'])
        self.assertEqual(client.get('/api/tables').status_code,200)

    def test_admin_reset_revokes_session_and_requires_change(self):
        row,password=self.staff_account();client,token,new=self.activate_password(row,password)
        replacement=uuid4().hex
        self.api('POST',f"/staff-accounts/{row['employee_id']}/password",{'temporary_password':replacement})
        self.assertEqual(client.get('/api/auth/me').status_code,401)
        client,token=self.login_staff(row,replacement)
        self.assertEqual(client.get('/api/tables').status_code,403)

    def test_deactivation_login_denial_and_old_session_stays_revoked(self):
        row,password=self.staff_account();client,token,new=self.activate_password(row,password)
        self.api('PATCH',f"/staff-accounts/{row['employee_id']}",{'is_active':False})
        self.assertEqual(client.get('/api/auth/me').status_code,401)
        rejected=base.APP.test_client();csrf=rejected.get('/api/auth/csrf').json['data']['csrf_token']
        response=rejected.post('/api/auth/login',json={'username':row['username'],'password':new,'role':'STAFF'},headers={'X-CSRF-Token':csrf})
        self.assertEqual(response.status_code,401)
        self.api('PATCH',f"/staff-accounts/{row['employee_id']}",{'is_active':True})
        self.assertEqual(client.get('/api/auth/me').status_code,401)
        self.login_staff(row,new)

    def test_existing_employee_binding_and_edit_atomicity(self):
        row,password=self.staff_account(existing=self.waiter)
        second,_=self.staff_account()
        self.api('PATCH',f"/staff-accounts/{self.waiter}",{'full_name':'Updated Person','username':second['username']},409)
        result=next(r for r in self.api('GET','/staff-accounts') if r['employee_id']==self.waiter)
        self.assertEqual(result['first_name'],'Test')
        changed=self.api('PATCH',f"/staff-accounts/{self.waiter}",{'full_name':'Updated Person','role':'CASHIER','username':self.tag.lower()+'-edit'})
        self.assertEqual(changed['first_name'],'Updated');self.assertEqual(changed['role'],'CASHIER')

    def test_staff_denied_account_management_and_admin_features(self):
        row,password=self.staff_account();client,token,new=self.activate_password(row,password)
        for method,path in [('GET','/staff-accounts'),('POST','/staff-accounts'),('PATCH',f"/staff-accounts/{row['employee_id']}"),('POST',f"/staff-accounts/{row['employee_id']}/password"),('GET','/employees'),('GET','/reports/revenue'),('POST','/menu-items')]:
            response=client.open('/api'+path,method=method,json={} if method!='GET' else None,headers={'X-CSRF-Token':token})
            self.assertEqual(response.status_code,403,(method,path))

    def test_payment_automatically_uses_authenticated_employee(self):
        row,password=self.staff_account('CASHIER');client,token,new=self.activate_password(row,password)
        order=self.api('POST','/orders',{'customer_id':self.customer,'employee_id':row['employee_id'],'order_type':'TAKEAWAY','items':[{'menu_item_id':self.menu,'quantity':1}]},201)
        self.api('POST',f"/orders/{order['order_id']}/bill",{})
        data={'order_id':order['order_id'],'amount':'12.50','method':'CASH','payment_reference':self.tag+'-payment'}
        forged=client.post('/api/payments',json={**data,'employee_id':self.waiter},headers={'X-CSRF-Token':token})
        self.assertEqual(forged.status_code,403)
        result=client.post('/api/payments',json=data,headers={'X-CSRF-Token':token})
        self.assertEqual(result.status_code,201,result.json)
        payment=result.json['data'];self.assertEqual(payment['employee_id'],row['employee_id'])
        attr=self.api('GET',f"/payments/{payment['payment_id']}/attribution")
        self.assertEqual(attr['employee_id'],row['employee_id']);self.assertEqual(attr['username'],row['username'])

    def test_legacy_employee_deactivation_revokes_session_version(self):
        row,password=self.staff_account(existing=self.waiter);client,token,new=self.activate_password(row,password)
        # Keep a copy of a valid cookie without consuming it during inactivity.
        self.api('PATCH',f'/employees/{self.waiter}',{'is_active':False})
        self.api('PATCH',f'/employees/{self.waiter}',{'is_active':True})
        self.assertEqual(client.get('/api/auth/me').status_code,401)

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--allow-fixture-commit-and-cleanup',action='store_true')
    if not parser.parse_args().allow_fixture_commit_and_cleanup:parser.error('Owned fixture approval required')
    base.APP=base.create_app({'TESTING':True,'LOGIN_IP_LIMIT':1000})
    before=base.fingerprint();stream=io.StringIO()
    names=[n for n in AccountTests.__dict__ if n.startswith('test_')]
    result=unittest.TextTestRunner(stream=stream,verbosity=2).run(unittest.TestSuite(AccountTests(n) for n in names))
    after=base.fingerprint();target=base.ROOT/'docs/account_management_test_results';target.mkdir(exist_ok=True)
    (target/'tests.txt').write_text(stream.getvalue(),encoding='utf-8')
    (target/'summary.json').write_text(json.dumps({'tests':result.testsRun,'failures':len(result.failures),'errors':len(result.errors),'before_sha256':before,'after_sha256':after,'original_dataset_preserved':before==after,'mysql8_live_tested':False,'browser_tested':False},indent=2),encoding='utf-8')
    print(stream.getvalue());raise SystemExit(0 if result.wasSuccessful() and before==after else 1)
