# Role-based redesign: analysis and approval plan

Status: **PLANNING ONLY — NOT IMPLEMENTED**. Date: 2026-10-10.

Work branch: `feature/role-based-dashboard`, created from the clean `main` commit `14a242eae6382e834894e965a568202e6e3e25c7`. A fetch showed local main and remote main aligned before branching. No teammate changes were overwritten; no commit/push is part of this planning stage.

## Existing system inspected

Sources reviewed: app factory, database connection/transaction wrapper, all API route definitions, UI routes/template/JavaScript, employee/order/payment services, existing integration fixtures, original schema files and stored validation evidence. The 36-operation inventory matches the current application routes. The nine application screens currently share one unprotected shell. There is no login, account table, session secret configuration, CSRF protection or HTTP role enforcement. `Employees.role` describes business jobs (`MANAGER`, `WAITER`, `CASHIER`, `CHEF`), not authenticated identities.

The preserved schema has nine tables, eleven FKs, three views and seven triggers. `Orders.employee_id` records the order employee; `Payments.employee_id` already records the receiving employee. A second receiver column would duplicate that relationship. FK RESTRICT and current paid-order cancellation rejection protect historical records. Item totals and immutable historical unit prices remain trigger-maintained.

Historical validation evidence contains 58 base-table rows and their matching preservation fingerprint. No fresh database read/write or integration run was needed for this documentation task; the old results are not new tests. Browser acceptance remains blocked by the saved permission setting and was not retried. Mac/MySQL 8 runtime compatibility is still unverified, including the known database-name and health-variable blockers.

## Proposed decisions for approval

- One Flask application and one login page with Turkish choices `Yönetici Girişi` and `Garson / Kasiyer Girişi`. Both require individual username/password. Choosing a card never assigns a role: the backend checks the stored account role and denies a mismatched entry path.
- Two authentication roles, `ADMIN` and `STAFF`, distinct from employee job labels. STAFF accounts must have one active linked employee whose job is WAITER or CASHIER. An owner ADMIN may have no employee record; employee-linked ADMIN accounts require an active MANAGER. CHEF has no operational login in this scope.
- All operational STAFF accounts may create orders and receive cash/card payments, matching the requested combined waiter/cashier workflow. Consequently, extend current service eligibility narrowly from MANAGER/WAITER for orders and MANAGER/CASHIER for payments to MANAGER/WAITER/CASHIER, coupled with authenticated account checks. This is a deliberate behavior change requiring regression tests; no change has been made yet.
- STAFF order and payment employee IDs are server-derived from the account. A supplied different ID is rejected, not silently accepted. ADMIN may select an active eligible employee. A separate payment-actor record identifies the ADMIN/STAFF account that executed the action, including an admin recording on behalf of another employee.
- Preserve all 36 existing route paths and transaction/business protections. Protect them with an explicit backend allowlist; unmapped new endpoints fail closed. Authentication/CSRF/lookup endpoints are additions, not replacements. STAFF gets minimal lookup data without access to full employee records or sales reports.
- ADMIN customer management remains available as a secondary action inside reservations rather than an extra primary menu item. STAFF can find/create customers needed for bookings; only ADMIN can edit/delete existing customer records.
- No refund feature is introduced. Orders with any recorded payment cannot be cancelled; CLOSED/CANCELLED orders cannot be edited. Explain this in Turkish. A future refund design must add auditable accounting entries rather than deleting payments or reopening settled history.

Detailed deliverables: [access matrix](ROLE_ACCESS_MATRIX.md), [migration and preservation plan](ROLE_MIGRATION_PLAN.md), [Turkish interface plan](ROLE_UI_PLAN.md).

## Authentication and security implementation plan

Use Werkzeug salted `scrypt` password hashes and verification; never reversible encryption or plaintext credentials. The existing Flask dependency already brings Werkzeug, so no package installation is proposed. Confirm installed versions before implementation. See [Werkzeug hashing utilities](https://werkzeug.palletsprojects.com/en/stable/utils/).

Use Flask signed-cookie sessions containing only account ID, session version, issued/expiry timestamps and a CSRF token; no password/hash/DB secrets or trusted role claims. Resolve account role, active status and employee binding from the database on every protected request. Use a randomly generated local environment `SECRET_KEY`, fail startup if missing rather than introducing a shared fallback. Planned session defaults: 30-minute absolute lifetime, HttpOnly, SameSite=Lax, host-only cookie; Secure=true for HTTPS deployments and an explicit loopback-only HTTP development exception. Clear session on login and rotate the CSRF token. Do not expose cookie/session data in logs. Flask cookies are signed, not encrypted; see [Flask configuration](https://flask.palletsprojects.com/en/stable/config/).

Use `session_version` in the account row to reject revoked cookies. Logout must be CSRF-protected POST, increment this version transactionally and clear the cookie; this deliberately logs out **all sessions of that account**, including copied cookies. Password changes, role changes and deactivation also revoke all sessions. Keep the employee binding immutable after account creation; disable/recreate an account to reassign a person. Authenticate inside each write transaction before the existing table/order locks; lock actor identity rows consistently so concurrent deactivation cannot race a payment commit. Design and test the corresponding account-management lock order before implementation.

Synchronizer CSRF tokens protect login, logout and every POST/PATCH/DELETE. A pre-login token endpoint and same-origin request header support JSON forms; use constant-time comparison and reject missing/stale tokens. SameSite alone is not CSRF protection. Add an Origin check where present, no permissive CORS, no state-changing GET routes. Preserve parameter binding and safe text rendering. See [Flask security considerations](https://flask.palletsprojects.com/en/stable/web-security/).

Rate-limit login attempts using persistent per-account failed-attempt/temporary-lock data and the same account row lock (proposed threshold: 5 failures, 5-minute lock). Use generic Turkish invalid-credentials messages and equivalent dummy hash verification for nonexistent users. Add bounded process-local source throttling for this single-process local application; explicitly do not claim distributed throttling or internet deployment readiness. Validate username/password lengths before hashing and never print submitted credentials.

Protected APIs return JSON 401 (no valid session), 403 (role or CSRF rejection), 422 (invalid fields), 409 (business conflicts), 429 (login throttling) and existing sanitized 503/500 errors. Protected pages redirect anonymous users to login; wrong-role pages return a Turkish forbidden screen. Translate every UI message, including form labels, native-dialog descriptions, validation/business errors, loading/empty states and accessibility labels; keep stable English API error codes.

## Controlled implementation sequence after approval

1. Review and approve this matrix, employee attribution policy and additive migration scope.
2. Finalize versioned migration SQL and read-only preflight/verification; obtain migration execution approval and preserve original-row fingerprints.
3. Apply only the approved additive migration; create first ADMIN through an interactive local CLI, never source-code/seed passwords. Build login/logout/session/CSRF and backend enforcement before role navigation.
4. Update tests to log in real temporary accounts and supply CSRF tokens; do not disable security or discard the old 23 behavioral cases to make them pass.
5. Build Turkish ADMIN and STAFF shells, selective operational forms and reliable payment attribution.
6. Execute approved isolated fixtures and concurrency/negative tests; compare all original-row fingerprints, constraints, views, triggers and SQL source hashes.
7. Update README/API/design/validation docs, review the feature diff and seek separate GitHub commit/push or PR authorization when required. No direct main edits or force push.

## Planned acceptance tests (all pending)

Admin/staff login and role-choice mismatch; generic wrong-password/lockout; anonymous access to every operation; STAFF denial of all admin writes/reports/full employee records; direct URL and raw API denial; CSRF on every mutating route including login/logout; session expiry/tamper/replay after logout and password/role/deactivation; active employee/account bindings and concurrent revocation; successful STAFF order/cash/card workflows; unpaid cancellation versus paid/terminal rejection; admin on-behalf receiver and authenticated-actor history; idempotent payment replay with no duplicate attribution; bookings/capacity/concurrency; rollback and trigger totals; existing 23 backend cases plus HTTP/unit suites adapted without bypass; Turkish forms and role navigation at desktop/tablet/mobile and keyboard access.

Do not run committed fixture tests before approving their new account/actor cleanup plan. Existing tests that inspect exactly nine tables or eleven FKs need version-aware assertions for additive objects; old object definitions/counts remain independently checked. Browser tests remain pending unless the tool policy permits them, otherwise use an updated manual checklist. No new security feature or migration has been tested or claimed working at this stage.
