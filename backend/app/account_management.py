"""ADMIN-only employee/account workflows; no destructive account endpoint."""
from uuid import uuid4

from flask import jsonify
from werkzeug.security import generate_password_hash

from .auth import new_password, username
from .db import all_rows, one, transaction
from .errors import APIError, public
from .validation import body, boolean, choice, integer, text

PUBLIC_COLUMNS = '''e.employee_id,e.first_name,e.last_name,e.role,e.is_active,
 u.user_id,u.username,u.is_active AS account_active,u.must_change_password'''


def split_name(value):
    value = text(value, 161)
    parts = value.rsplit(None, 1)
    if len(parts) != 2 or any(len(p) > 80 for p in parts):
        raise ValueError(public('Enter a first and last name of at most 80 characters each.'))
    return parts


def staff_identity(c, employee_id):
    # Same account -> employee lock order as login/business authorization.
    account = one(c, 'SELECT user_id,account_role FROM User_Accounts WHERE employee_id=%s FOR UPDATE', (employee_id,))
    employee = one(c, 'SELECT employee_id,role FROM Employees WHERE employee_id=%s FOR UPDATE', (employee_id,))
    if not employee:
        raise APIError(public('Staff member not found.'), 404)
    if employee['role'] not in ('WAITER', 'CASHIER') or account and account['account_role'] != 'STAFF':
        raise APIError(public('This section only manages waiter and cashier accounts.'), 409)
    return account


def public_employee(c, employee_id):
    return one(c, 'SELECT ' + PUBLIC_COLUMNS + ''' FROM Employees e
      LEFT JOIN User_Accounts u ON u.employee_id=e.employee_id WHERE e.employee_id=%s''', (employee_id,))


def register_account_routes(api):
    @api.get('/staff-accounts', endpoint='staff_accounts_list')
    @transaction
    def listing(c):
        return jsonify(data=all_rows(c, 'SELECT ' + PUBLIC_COLUMNS + ''' FROM Employees e
          LEFT JOIN User_Accounts u ON u.employee_id=e.employee_id
          WHERE e.role IN ('WAITER','CASHIER') ORDER BY e.employee_id'''))

    @api.post('/staff-accounts', endpoint='staff_account_create')
    @transaction
    def create(c):
        fields = {'employee_id': integer, 'full_name': split_name, 'role': choice('WAITER','CASHIER'),
                  'username': username, 'temporary_password': new_password, 'is_active': boolean}
        data = body(fields, ('username','temporary_password'), {'is_active': True})
        password_hash = generate_password_hash(data['temporary_password'], method='scrypt')
        employee_id = data.get('employee_id')
        if employee_id is not None:
            if 'full_name' in data or 'role' in data:
                raise APIError(public('For an existing staff member, enter only the account details.'))
            if staff_identity(c, employee_id):
                raise APIError(public('This staff member already has an account.'), 409, 'account_exists')
        else:
            if 'full_name' not in data or 'role' not in data:
                raise APIError(public('Enter a name and choose a role.'))
            first, last = data['full_name']
            c.execute('''INSERT INTO Employees
              (employee_code,first_name,last_name,role,hired_on,is_active)
              VALUES (%s,%s,%s,%s,CURRENT_DATE,%s)''',
              ('EMP-'+uuid4().hex[:24], first, last, data['role'], data['is_active']))
            employee_id = c.lastrowid
        c.execute('''INSERT INTO User_Accounts
          (username,password_hash,account_role,employee_id,is_active,must_change_password)
          VALUES (%s,%s,'STAFF',%s,%s,1)''',
          (data['username'], password_hash, employee_id, data['is_active']))
        return jsonify(data=public_employee(c, employee_id)), 201

    @api.patch('/staff-accounts/<int:employee_id>', endpoint='staff_account_update')
    @transaction
    def update(c, employee_id):
        data = body({'full_name': split_name, 'role': choice('WAITER','CASHIER'),
                     'username': username, 'is_active': boolean}, partial=True)
        account = staff_identity(c, employee_id)
        if 'username' in data and not account:
            raise APIError(public('Create an account for this staff member first.'), 409)
        if 'full_name' in data:
            c.execute('UPDATE Employees SET first_name=%s,last_name=%s WHERE employee_id=%s', (*data['full_name'], employee_id))
        for field in ('role','is_active'):
            if field in data:
                c.execute(f'UPDATE Employees SET {field}=%s WHERE employee_id=%s', (data[field], employee_id))
        if account:
            if 'username' in data:
                c.execute('UPDATE User_Accounts SET username=%s WHERE user_id=%s', (data['username'], account['user_id']))
            if 'is_active' in data:
                c.execute('UPDATE User_Accounts SET is_active=%s WHERE user_id=%s', (data['is_active'], account['user_id']))
            c.execute('UPDATE User_Accounts SET session_version=session_version+1 WHERE user_id=%s', (account['user_id'],))
        return jsonify(data=public_employee(c, employee_id))

    @api.post('/staff-accounts/<int:employee_id>/password', endpoint='staff_account_reset')
    @transaction
    def reset(c, employee_id):
        data = body({'temporary_password': new_password}, ('temporary_password',))
        account = staff_identity(c, employee_id)
        if not account:
            raise APIError(public('Account not found for this staff member.'), 404)
        c.execute('''UPDATE User_Accounts SET password_hash=%s,must_change_password=1,
          session_version=session_version+1,failed_login_attempts=0,locked_until=NULL WHERE user_id=%s''',
          (generate_password_hash(data['temporary_password'], method='scrypt'), account['user_id']))
        return jsonify(data={'message': public('Temporary password saved. It must be changed at next sign-in.')})
