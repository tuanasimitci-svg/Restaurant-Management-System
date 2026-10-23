# Admin reports and payment history

Work on `feature/admin-sales-payments`, based on `origin/main`. No migration is
needed. Do not deploy to shared infrastructure without the team's review.

## Behavior

- `/api/reports/revenue`, `daily-sales`, `top-items`, `category-revenue` use the
  same eligibility rule: CLOSED orders, full payment sum >= order total, closing
  timestamp within [start,end). Partial, BILLED, OPEN and CANCELLED orders are
  excluded. Split payments cannot multiply sales totals. Decimal SQL sums use
  historical line prices. Category labels are the current menu categories.
- Revenue cards show total, completed orders and rounded average order amount.
  Category SVG pie has a text table with amounts/percentages; daily bars retain
  their accessible data table. No sample data is shown on an empty period.
- New ADMIN-only `GET /api/reports/payments` accepts optional `table_number`,
  `start_date`, `end_date`, `limit` (1–500), `offset` (0–1000000).
  Dates are local UTC+03 values. End date becomes the next midnight, exclusive;
  a one-sided range is supported. Invalid input returns the project's 422 error.
- The UI uses 50-row limit/offset pages, plus one lookahead row. All filters
  compose and reset pagination; Clear removes all filters. Missing table/actor
  joins are retained with LEFT JOIN. All history reads are SELECTs.
- STAFF payment collection and its existing order-scoped history are unchanged.
  Global filtered history and all report APIs are protected by the existing
  database-backed ADMIN policy, independent of navigation/UI visibility.
- This schema has no refund or payment-status field. The UI explicitly labels
  *order* status. Supporting refunds would need a separately reviewed business
  model/migration; these reports do not pretend to support unmodeled refunds.

## Safe local environment

Do not reuse tailnet configs or any existing XAMPP data directory. Use a new
MariaDB 10.4 instance, bound to 127.0.0.1, with its own data directory and port
(e.g. 13417). The fixed schema name is required by existing application guards;
it is isolated by the new server instance. Never start/reconfigure system MySQL.

On this workstation, the independently initialized data directory is:
`C:\Users\NK\Documents\Codex\TURQUOISE_Nisan_LocalDev\data`.
The original sandbox-started process was not reachable from the user shell.
The local setup was subsequently reported working by the user; full local
acceptance remains a separate check. Do not reinstall over that directory.
Start that instance from a normal local terminal if its port is free:

```powershell
& 'C:\xampp\mysql\bin\mysqld.exe' --no-defaults --basedir=C:\xampp\mysql --datadir=C:\Users\NK\Documents\Codex\TURQUOISE_Nisan_LocalDev\data --port=13417 --bind-address=127.0.0.1 --skip-name-resolve --console
```

For repeatable setup/startup, use `tools/setup_local_dev.py`. It checks an owned
marker, refuses unmarked existing data, validates actual server port/datadir
BEFORE installation, and uses the guarded baseline installer only if the schema
is absent. It generates a separate runtime user and local synthetic ADMIN,
saves its login privately in `web-login.txt`, and never prints secrets. Existing
private environments are preserved; partial schemas stop instead of being reset.

```powershell
.\.venv\Scripts\python.exe tools/setup_local_dev.py --mysql-bin C:\xampp\mysql\bin --private-dir C:\Users\NK\Documents\Codex\TURQUOISE_Nisan_LocalDev
```

For a brand-new private directory only, add `--initialize`. Do not use an old
system/recovered directory. The one-click launcher supplied with this handoff
runs this command then `run_local.py`. Account creation is ONLY local synthetic
development work; this is never a shared-server provisioning tool.

Keep local settings in ignored `backend/.env.local`, separate from any `.env` or
`env.tailnet`. It must contain DB_HOST=127.0.0.1, DB_PORT=13417,
DB_NAME=restaurant_management_db, your private non-root DB_USER/DB_PASSWORD,
a new random SECRET_KEY (32+ chars), LOCAL_DB_DATA_DIR (absolute expected data
directory), and FLASK_PORT=5002. No actual credentials belong in documentation.

```powershell
.\.venv\Scripts\python.exe tools/run_local.py --env-file backend/.env.local --check
.\.venv\Scripts\python.exe tools/run_local.py --env-file backend/.env.local
```

Open http://127.0.0.1:5002/login and use your **local** synthetic ADMIN account.
The launcher refuses existing/shared default ports, remote hosts and mismatched
server identity; it never falls back to tailnet. No shared env file is modified.

## Offline verification

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests/unit
$tests = Get-ChildItem tests/frontend/*.test.mjs | ForEach-Object FullName
node --test $tests
.\.venv\Scripts\python.exe tests/check_repository_safety.py
```

Reporting tests explicitly verify a local in-memory SQLite target before creating
fixtures and patch network DB connections to fail. They exercise real routes,
server authorization, historical prices, full-payment eligibility, day boundaries,
combined filters, pagination, empty results and no data mutation. They are not a
MariaDB runtime/locking certification. Frontend tests use production components
with an offline DOM/API double; real browser appearance remains separate.

## Latest dashboard validation

See ADMIN_OVERVIEW_DASHBOARD.md for the final dashboard implementation and the
MariaDB 10.4 collation regression fix. The reporting SELECT was also checked
read-only on shared data. Offline suites: 127 Python and 131 JavaScript tests
passed; no shared fixtures, migrations or account/password changes were used.
