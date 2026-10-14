# Role authentication and migration delivery

Status: implemented on feature/role-based-dashboard; no commit/push/PR yet.
The approved additive migration creates User_Accounts and Payment_Actors only.
The original nine tables, rows, views, triggers and schema/seed sources remain.
See DATABASE_SETUP.md for safe first-run, rerun-gate and hidden-password bootstrap.

ADMIN manages revenue/reports, employees, menu, tables and customers and can
perform restaurant workflows. STAFF uses tables, orders, reservations and payments;
it can read/create customers and read menu items, but cannot access administration
or reports. Authorization is enforced on the server, not just hidden navigation.
STAFF orders/payments use its own active linked employee; cash/card only.
Payment employee receiver and authenticated account actor are separate fields.
Historical payments legitimately have no actor; no invented history is backfilled.

Passwords use Werkzeug scrypt hashes. Signed HttpOnly SameSite=Lax cookies carry
account ID, session version and an absolute 30-minute lifetime. Each business
transaction revalidates the active account/employee using shared row locks before
locking reservation tables or orders. Reservations/payments retain READ COMMITTED,
parent-row serialization, trigger totals and rollback on failure. An inactive
employee/account, expired session or changed session_version invalidates access.
Logout and CLI password reset increment session_version, revoking all sessions for
that account. Repeated login failures cause a persisted account lockout; an
additional process-local IP throttle supplements it. This is a local course
application, not a certified production identity service.

GET /api/auth/csrf supplies the prelogin token; POST /api/auth/login accepts
username, password and role. GET /api/auth/me returns the current identity;
POST /api/auth/logout revokes sessions. Send X-CSRF-Token on mutations including
login/logout. Login rotates the token. No public account registration or default
credentials are provided. The original 36 API contracts are retained; employee
options and payment attribution add two business reads, plus four auth operations.
Anonymous API access returns 401, forbidden role/missing CSRF returns 403.

Turkish server-rendered login/navigation and safe DOM rendering are implemented.
ADMIN pages: dashboard, tables, reservations (customer management linked here),
menu, orders, payments, employees, reports. STAFF navigation has four workflows.
Native forms, selectors, menu/table cards and trigger-returned balances are used.
Actual browser visual/responsive/keyboard acceptance remains pending because the
saved browser access policy blocks the local address; do not bypass it.
MySQL 8 runtime is not tested. MariaDB test results are in VALIDATION.md.

## Employee lifecycle extension

Migration 002, panel account administration, first-login/voluntary password change
and automatic STAFF payment receiver are documented in ACCOUNT_MANAGEMENT.md.
That guide supersedes the earlier account-provisioning-only description.
