# Employee account management

Date: 2026-10-14. Branch: feature/role-based-dashboard. No commit/push authorized.
The live account inventory contained zero accounts at the initial read-only check.
The six existing Employees rows, original 59-row dataset and payment history are
preserved. No real accounts were generated automatically.

## First ADMIN and private recovery

Run in your own project-root terminal (Windows):

```powershell
.venv/Scripts/python.exe backend/manage.py create-account --role ADMIN
```

Enter a unique lowercase username and a private 12–256 character password at the
hidden password/confirmation prompts. The account is created only after these
local inputs. No fixed default password, plaintext credential seed or chat-based
password collection is used. ADMIN may be an owner account without an employee
link; an optional linked employee must be an active MANAGER.

If a known account's password is lost:

```powershell
.venv/Scripts/python.exe backend/manage.py reset-password --username YOUR_USERNAME
```

The new password is entered privately, hashed with scrypt and never printed.
Reset revokes all sessions. STAFF resets additionally require first-login change.
On Mac replace the executable with .venv/bin/python; live MySQL remains untested.
CLI database access is a local trusted administration capability, not a public
password reset API or registration flow.

## Migration order and preservation

After base schema/seed on a fresh installation, apply migration 001, then 002.
Existing installations never rerun base schema/seed. Run 002_status.sql first;
if its column exists, skip ALTER and review SHOW CREATE TABLE. Migration 002 adds
only must_change_password (BOOLEAN NOT NULL DEFAULT FALSE) and its 0/1 CHECK.
Existing account hashes/identity/session fields remain unchanged. Existing accounts
retain the default FALSE; new STAFF accounts and STAFF temporary password resets
explicitly set TRUE. Do not retroactively force/change unrelated accounts.

The owner approved migration 002 separately after a private ignored project-only
backup. It was applied on MariaDB 10.4.32 and original content hashes matched.
The migration is common syntax for MariaDB 10.4.32 and MySQL 8.0.16+, but no live
MySQL compatibility claim is made. DDL commits independently; stop on partial
failure and review recovery rather than resetting/reseeding or blindly retrying.

## ADMIN employee panel

/employees lists garsons (WAITER) and cashiers (CASHIER) with optional linked
accounts. New Employee collects full name, job dropdown, unique username,
temporary password and active/inactive state. The server generates a unique
employee code and local hire date; employee+account are one transaction. Existing
employees can explicitly receive an account without recreating their employee
record. Other employee roles remain available through existing administration API;
the employee account panel deliberately handles WAITER/CASHIER only.

Edit supports name/job/username/state. Account reset asks for a new temporary
password, hashes it, revokes sessions and sets the first-login gate. Deactivation
sets both employee and account inactive and increments session_version. Reenabling
never resurrects old sessions. No account deletion endpoint or employee delete
button is supplied. Historical FK bindings remain unchanged. The legacy employee
PATCH also increments linked account version on activity/job changes, so it cannot
reactivate an old cookie later. All account management routes are ADMIN-only.

## STAFF password and payment behavior

Login returns must_change_password. If TRUE, protected HTML redirects to
/change-password and business APIs reject with 403/password_change_required.
Only identity, logout and password change remain available alongside login/CSRF.
POST /api/auth/change-password verifies the current password, requires a different
12–256 character new password and revokes all sessions after changing the hash.
The employee logs in again. This same page/link supports voluntary password
changes. Leading/trailing spaces are preserved in password forms and APIs.

STAFF cannot manage accounts/employees, change menu prices or access sales reports.
For payment POST the server derives employee_id from the authenticated linked
employee when omitted. A supplied different ID is rejected with 403; it is never
silently accepted. The payment receiver and Payment_Actors account remain atomic.
ADMIN sees both receiver and actor through attribution; historical actor NULL is
left intact. There is no invented historical backfill.

## Added API operations

| Method | Path | Access |
|---|---|---|
| GET | /api/staff-accounts | ADMIN, safe metadata only |
| POST | /api/staff-accounts | ADMIN; new employee+account or existing employee binding |
| PATCH | /api/staff-accounts/<employee_id> | ADMIN; edit/deactivate |
| POST | /api/staff-accounts/<employee_id>/password | ADMIN; temporary reset |
| POST | /api/auth/change-password | Authenticated account, including first-login gate |

Create JSON: username, temporary_password, optional is_active (JSON boolean),
and either full_name + role (WAITER/CASHIER) or employee_id for an existing
eligible employee. Never submit both modes. PATCH accepts full_name, role,
username, is_active. Reset accepts temporary_password only. Password change
accepts current_password and new_password. All mutations require X-CSRF-Token.
Passwords/hashes are never returned. Duplicate names return 409; invalid fields
422; inactive/expired login/session is denied; unauthorized roles return 403.

## Verification and remaining acceptance

Tests use only new UUID-owned accounts/employees/orders/payments and cleanup.
See docs/account_management_test_results and VALIDATION.md for actual results.
Browser visual/keyboard/form-click acceptance is still pending due the saved
browser access policy. HTTP/Flask client tests do not certify browser behavior.
No MySQL 8 live tests, commit, push or PR performed.

## Subsequent owner checkpoint

The owner has now provisioned one real ADMIN and one real STAFF locally. This
supersedes the initial zero-account checkpoint above; account data is not a team
seed or shared credential. Tests preserve these accounts and never read their
password hashes. Teams create their own private accounts after both migrations.
