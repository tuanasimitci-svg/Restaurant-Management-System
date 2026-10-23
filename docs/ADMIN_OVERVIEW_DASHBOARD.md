# Overview dashboard — feature/admin-sales-payments

## Current source and the 5001 distinction

The previous pie lived only on Reports, not Overview. Overview now delegates to
`admin-overview.js`, and uses ADMIN-only `/api/reports/dashboard`.

Checkout: `C:\Users\NK\Documents\Codex\TURQUOISE_Nisan_Development`.
Branch: `feature/admin-sales-payments`. Existing payment/report work is preserved.

The known old `Nisan-Baslat.cmd` starts the separate ZIP client in
`TURQUOISE_Nisan_Standalone\TURQUOISE_Shared_Client`; that folder has no Git branch.
The task checkout is served on local port 5001 using `tools/run_shared.py`.
Startup verified its shared database/SQL identity and HTTP 200 with the task
source/version headers. Only the verified task Flask process was restarted; the
ZIP client, local 5002 database and other services were preserved. These local
runtime checks do not constitute deployment to the team's shared host.

## New components and accounting

Overview has one shared date selector: Today, Last 7 Days (including today),
Month to Date, and Custom. Explicit end dates are inclusive; backend ranges are
[start, next-day midnight), Europe/Istanbul / UTC+03, matching existing sessions.

Four cards: recognized revenue, collected payments, completed order count and
average recognized order amount. Side-by-side charts on desktop: a solid SVG pie
(no hole) and daily bars. Legend and native hover titles show category, Turkish
currency with suffix `1.234,56 ₺`, and percentage. More than six categories are
reduced to at most five major slices and Other, preserving exact cents.

The lower tables show five top products and five recent payments (table, amount,
method, date/time); All Payments routes to `/payments`. Active tables and today's
reservations live in a separately labeled current-data panel and ignore the
historical financial period. Per-section loading and retry/error states never
replace a failed request with a successful-looking zero. Empty chart containers
remain with the explicit no-completed-sales message, without fabricated slices.

One CTE/UNION SELECT obtains every financial component in a single InnoDB
statement snapshot. Revenue uses fully paid CLOSED orders by closed_at; line
category revenue uses historical order-item unit prices. Payment collection uses
Payments.paid_at, including partial payments (and records outside recognized
sales); split payments do not multiply sales. The client checks category and
daily totals against the revenue card and refuses inconsistent charts.

Category labels are current menu categories, not historical category snapshots.
Refund/payment-status fields do not exist in this schema. No refund figures or
unsupported payment status metrics are invented. Payments amounts in the model
are positive; implementing refunds would require a separate reviewed model.
No migration is needed for this change.

## Local launch of the task checkout on 5001 (manual, no deployment performed)

Only if the existing 5001 process is YOUR local Flask client, stop it with Ctrl+C
in its own terminal. Do not stop another teammate's service, kill arbitrary PIDs,
or install these changes on a shared host. If ownership is uncertain, use the
source verification tool first and ask the service owner to review/restart.

Then run the supplied `Nisan-5001-Gorev-Branch-Baslat.cmd` from a normal Windows
terminal. It runs this checkout's `.venv` and `tools/run_shared.py`, using only
your existing private env path. It refuses a different branch, wrong shared
host/database/profile/SQL user, missing private values, or occupied 5001. It
never stops an existing server or provisions accounts. It performs a read-only
startup identity probe, then serves on local 127.0.0.1:5001. No env file is
modified. The local 5002 launcher now explicitly selects the local DB profile;
its database and accounts are untouched.

After startup open http://127.0.0.1:5001/dashboard and hard-refresh (Ctrl+F5).
The running response must have:

- X-Turquoise-Source: feature/admin-sales-payments
- X-Turquoise-Dashboard: pie-overview-v2

Run from the checkout:

```powershell
.\.venv\Scripts\python.exe tools/verify_dashboard_source.py
```

This GET-only tool reports the listener's executable/inferred checkout if
Windows permits it, checks the new source/version headers and module, and checks
anonymous dashboard API rejection (401). It never requests a password. Use the
normal browser form for your own authorized account. A successful anonymous
source check is not an authenticated financial API test.

## Verification and remaining acceptance

127 Python offline tests and 131 JavaScript tests passed. Tests use dedicated
SQLite memory fixtures, verify their local target before creating synthetic data,
and forbid real network DB connections. New checks cover one-query snapshot
reconciliation, partial/cancelled/unpaid exclusions from revenue, collection
separation, midnight bounds, no-table history, empty periods, ADMIN/STAFF/anonymous
access, presets/custom filter submission, Other grouping, full-pie rendering,
loading/error/malformed data states and source-profile guards. Existing payment,
order, reservation and menu suites still pass. Python compilation and git diff
whitespace checks passed. These are not MariaDB syntax/locking or browser-layout
certification.

A separate, newly initialized loopback MariaDB 10.4 instance on port 13419
reproduced the original mixed-collation UNION error 1271. The corrected query
normalizes text projections with CHAR casts and explicit utf8mb4_unicode_ci,
without changing any schema/column collation or source grouping. Real MariaDB
checks passed for Turkish text, revenue/category/daily reconciliation, partial
and split payments, midnight bounds and empty periods. The owned test server was
then stopped. See `tests/integration/test_dashboard_collation_mariadb.py`; it
requires an explicit owned-directory marker and --allow-fixtures, and refuses an
existing schema/server rather than resetting it.

The same corrected reporting SELECT ran successfully in READ ONLY transactions
on the shared database for an empty day and a period containing real sales.
No shared fixtures, account changes or application writes were used. SQL
collation errors now have a distinct sanitized response instead of being labeled
as connectivity failures. Shared-server row-locking and other write workflows
were not integration-tested by this task.

Authenticated live browser/API rendering and desktop/mobile layout remain
unverified because browser origin permission was denied. User screenshots showed
the new UI and the pre-fix query error; they are not post-fix visual certification.

Manual acceptance: at desktop width check four balanced cards, filled pie + daily
bars side-by-side and lower compact tables. At 390px width check stacked charts,
readable forms, and no page-level horizontal overflow (table contents may scroll
inside their own wrapper). On a period with sales compare the sum of pie legend
amounts to revenue card and daily table. On an empty period confirm the exact
no-sales message and no slices. Force one request failure in browser devtools and
confirm retry/errors, not zero cards. Check snapshots and test fixtures only in
an isolated local database; do not inject test records into the shared database.

Only necessary reporting SELECTs were run on shared data. No shared accounts,
passwords, schema, seed, scheduled jobs or application records were changed.
No main merge or remote deployment is part of this feature branch.

## Files changed for this overview revision

- New backend: backend/app/admin_dashboard.py (snapshot report),
  backend/app/database_scope.py (existing shared-client scope checks ported).
- Backend integration: backend/app/routes.py, auth.py, db.py, __init__.py.
- Frontend: new static/js/admin-overview.js; static/js/dashboard.js,
  static/js/admin-reporting.js (configurable pie format/empty state),
  static/css/dashboard.css.
- Runtime/source tools: new tools/run_shared.py, tools/verify_dashboard_source.py;
  tools/run_local.py explicitly keeps the local profile.
- Tests: new tests/frontend/admin-overview.test.mjs and
  tests/unit/test_dashboard_profiles.py; tests/unit/test_admin_reporting.py extended.
- Documentation: docs/ADMIN_OVERVIEW_DASHBOARD.md.

Earlier payment/report work remains on the same task branch. No files from the ZIP client were modified by this revision.

Collation regression files: `backend/app/errors.py`,
`tests/unit/test_reporting_errors.py`, and
`tests/integration/test_dashboard_collation_mariadb.py`.
