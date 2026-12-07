"""Session authentication and explicit, database-backed API authorization."""
import secrets
import time
from collections import deque
from threading import Lock

from flask import Blueprint, current_app, g, jsonify, request, session
from werkzeug.security import check_password_hash, generate_password_hash

from .db import one, transaction
from .errors import APIError, public
from .validation import body, choice

auth = Blueprint("auth", __name__, url_prefix="/api/auth")
ADMIN = {"ADMIN"}
BOTH = {"ADMIN", "STAFF"}
POLICY = {"health": BOTH, "tables": BOTH, "table_create": ADMIN, "table_change": ADMIN, "availability": BOTH,
          "reservations": BOTH, "reservation_create": BOTH, "reservation_change": BOTH,
          "reservation_cancel": BOTH, "orders": BOTH, "order_create": BOTH, "order_get": BOTH,
          "item_create": BOTH, "item_change": BOTH, "item_delete": BOTH, "items_replace": BOTH, "table_orders": BOTH,
          "order_bill": BOTH, "order_cancel": BOTH, "payment_create": BOTH, "payments": BOTH,
          "daily_sales": ADMIN, "revenue": ADMIN, "top_items": ADMIN, "dashboard_report": ADMIN, "category_revenue": ADMIN, "payment_history": ADMIN,
          "employee_options": BOTH, "payment_attribution": BOTH,
          "exchange_rate": BOTH, "exchange_rate_change": ADMIN}
for operation in ('staff_accounts_list', 'staff_account_create', 'staff_account_update', 'staff_account_reset'):
    POLICY[operation] = ADMIN
POLICY["menu_item_image"] = ADMIN
for entity in ("customers", "menu-items", "employees"):
    for action in ("list", "get", "create", "update", "delete"):
        POLICY[entity + "_" + action] = (
            BOTH if entity == "customers" and action in ("list", "get", "create")
            or entity == "menu-items" and action in ("list", "get") else ADMIN)

_attempts = {}
_attempt_lock = Lock()
_dummy_hash = generate_password_hash(secrets.token_urlsafe(32), method="scrypt")


def csrf_token():
    if "csrf_token" not in session:
        session["csrf_token"] = secrets.token_urlsafe(32)
    return session["csrf_token"]


def username(value):
    import re
    if not isinstance(value, str) or not re.fullmatch(r"[a-z0-9][a-z0-9_.-]{2,79}", value):
        raise ValueError(public("Username must be 3–80 lowercase ASCII letters, digits, dots, hyphens or underscores."))
    return value


def password_input(value):
    if not isinstance(value, str) or not 1 <= len(value) <= 256:
        raise ValueError(public("Invalid password field."))
    return value


def new_password(value):
    value = password_input(value)
    if len(value) < 12:
        raise ValueError(public("The new password must be at least 12 characters."))
    return value


def resolve_account(c, write_lock=False):
    uid = session.get("user_id")
    issued, expires = session.get("issued_at"), session.get("expires_at")
    now = int(time.time())
    if not isinstance(uid, int) or not isinstance(issued, int) or not isinstance(expires, int) or issued > now or expires <= now:
        session.clear()
        raise APIError(public("Please sign in."), 401, "authentication_required")
    row = one(c, "SELECT * FROM User_Accounts WHERE user_id=%s" +
              (" FOR UPDATE" if write_lock else " LOCK IN SHARE MODE"), (uid,))
    if not row or not row["is_active"] or row["session_version"] != session.get("session_version"):
        session.clear()
        raise APIError(public("Your session has ended. Sign in again."), 401, "session_expired")
    employee = None
    if row["employee_id"] is not None:
        employee = one(c, "SELECT employee_id,first_name,last_name,role,is_active FROM Employees WHERE employee_id=%s LOCK IN SHARE MODE", (row["employee_id"],))
    valid = row["account_role"] in ("ADMIN", "STAFF")
    if row["account_role"] == "STAFF":
        valid = valid and employee is not None and employee["is_active"] and employee["role"] in ("WAITER", "CASHIER")
    elif employee is not None:
        valid = valid and employee["is_active"] and employee["role"] == "MANAGER"
    elif row["employee_id"] is not None:
        valid = False
    if not valid:
        session.clear()
        raise APIError(public("This account's staff link is invalid or inactive."), 403, "inactive_identity")
    g.principal = row
    g.employee = employee
    return row


def authorize(c):
    if request.blueprint != "api":
        return
    account = resolve_account(c)
    if account.get('must_change_password'):
        raise APIError(public("Change your temporary password before continuing."), 403, "password_change_required")
    roles = POLICY.get(request.endpoint.removeprefix("api."), set())
    if account["account_role"] not in roles:
        raise APIError(public("You do not have permission for this action."), 403, "forbidden")


def identity():
    row = g.principal
    employee = g.employee
    return {"user_id": row["user_id"], "username": row["username"], "role": row["account_role"],
            "employee_id": row["employee_id"],
            "must_change_password": bool(row.get("must_change_password", False)),
            "display_name": (employee["first_name"] + " " + employee["last_name"]) if employee else row["username"]}


def attributed_employee(identifier):
    if g.principal["account_role"] == "STAFF" and identifier != g.principal["employee_id"]:
        raise APIError(public("You can only act with your own staff identity."), 403, "employee_mismatch")
    return identifier


def register_security(app):
    @app.before_request
    def session_and_csrf_gate():
        if request.blueprint == "api" and not session.get("user_id"):
            raise APIError(public("Please sign in."), 401, "authentication_required")
        if request.method in ("POST", "PATCH", "PUT", "DELETE") and request.blueprint in ("api", "auth"):
            expected = session.get("csrf_token", "")
            supplied = request.headers.get("X-CSRF-Token", "")
            if not expected or not secrets.compare_digest(expected, supplied):
                raise APIError(public("Security check failed. Refresh the page."), 403, "csrf_failed")
            origin = request.headers.get("Origin")
            if origin and origin.rstrip("/") != request.host_url.rstrip("/"):
                raise APIError(public("Invalid request origin."), 403, "csrf_failed")

    @app.after_request
    def security_headers(response):
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "same-origin"
        response.headers["Content-Security-Policy"] = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
        if request.blueprint in ("api", "auth", "ui"):
            response.headers["Cache-Control"] = "no-store"
        return response

    app.register_blueprint(auth)


@auth.get("/csrf")
def prelogin_csrf():
    return jsonify(data={"csrf_token": csrf_token()})


@auth.post("/login")
@transaction
def login(c):
    data = body({"username": username, "password": password_input, "role": choice("ADMIN", "STAFF")},
                ("username", "password", "role"))
    address = request.remote_addr or "unknown"
    now = time.monotonic()
    with _attempt_lock:
        for key in list(_attempts):
            if not _attempts[key] or now - _attempts[key][-1] > 300:
                del _attempts[key]
        if address not in _attempts and len(_attempts) >= 4096:
            return jsonify(error={"code": "login_throttled", "message": public("Sign-in is busy. Try again later.")}), 429
        attempts = _attempts.setdefault(address, deque())
        while attempts and now - attempts[0] > 300:
            attempts.popleft()
        if len(attempts) >= current_app.config["LOGIN_IP_LIMIT"]:
            return jsonify(error={"code": "login_throttled", "message": public("Too many sign-in attempts. Wait a few minutes.")}), 429
        attempts.append(now)
    row = one(c, "SELECT * FROM User_Accounts WHERE username=%s FOR UPDATE", (data["username"],))
    db_now = one(c, "SELECT CURRENT_TIMESTAMP AS now")["now"]
    verified = check_password_hash(row["password_hash"] if row else _dummy_hash, data["password"])
    locked = row and row["locked_until"] and row["locked_until"] > db_now
    employee = None
    if row and row["employee_id"] is not None:
        employee = one(c, "SELECT employee_id,first_name,last_name,role,is_active FROM Employees WHERE employee_id=%s LOCK IN SHARE MODE", (row["employee_id"],))
    binding = row and ((row["account_role"] == "ADMIN" and row["employee_id"] is None)
                      or employee and employee["is_active"] and employee["role"] in
                      (("WAITER", "CASHIER") if row["account_role"] == "STAFF" else ("MANAGER",)))
    if not row or not verified or not row["is_active"] or locked or not binding or row["account_role"] != data["role"]:
        if row and not locked:
            failures = 1 if row["locked_until"] and row["locked_until"] <= db_now else min(row["failed_login_attempts"] + 1, 5)
            c.execute("UPDATE User_Accounts SET failed_login_attempts=%s, locked_until=CASE WHEN %s >= 5 THEN DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 5 MINUTE) ELSE NULL END WHERE user_id=%s", (failures, failures, row["user_id"]))
        # Return a failure response normally so persistent failed-attempt updates commit.
        return jsonify(error={"code": "invalid_credentials", "message": public("Invalid username, password or account type.")}), 401
    c.execute("UPDATE User_Accounts SET failed_login_attempts=0,locked_until=NULL WHERE user_id=%s", (row["user_id"],))
    session.clear()
    session.update(user_id=row["user_id"], session_version=row["session_version"], issued_at=int(time.time()),
                   expires_at=int(time.time()) + current_app.config["SESSION_LIFETIME_SECONDS"])
    g.principal, g.employee = row, employee
    return jsonify(data={**identity(), "csrf_token": csrf_token()})


@auth.get("/me")
@transaction
def me(c):
    resolve_account(c)
    return jsonify(data={**identity(), "csrf_token": csrf_token()})


@auth.post("/logout")
@transaction
def logout(c):
    row = resolve_account(c, True)
    c.execute("UPDATE User_Accounts SET session_version=session_version+1 WHERE user_id=%s", (row["user_id"],))
    session.clear()
    return "", 204


@auth.post('/change-password')
@transaction
def change_password(c):
    row = resolve_account(c, True)
    data = body({'current_password': password_input, 'new_password': new_password},
                ('current_password', 'new_password'))
    if not check_password_hash(row['password_hash'], data['current_password']):
        raise APIError(public('The current password is incorrect.'), 400, 'invalid_current_password')
    if check_password_hash(row['password_hash'], data['new_password']):
        raise APIError(public('The new password must differ from the current one.'), 400, 'password_reused')
    c.execute('''UPDATE User_Accounts SET password_hash=%s,must_change_password=0,
      session_version=session_version+1,failed_login_attempts=0,locked_until=NULL
      WHERE user_id=%s''', (generate_password_hash(data['new_password'], method='scrypt'), row['user_id']))
    session.clear()
    return jsonify(data={'message': public('Password changed. Sign in with your new password.')})
