# TURQUOISE-BASE-1 — fresh team setup

This is a local release candidate on codex/common-baseline-release, not yet pushed.
Never use the owner's recovered database, credentials or SQL export for onboarding.
The shared dataset contains 78 fictional rows and no login accounts. Source main
4e8aacb includes PR4 menu/branding support and PR5 tables/reservations; this
candidate adds stable order editing, table-first legacy payment and ADMIN creator.
Item-based split payments (migration 005, Payment_Items) and the bilingual menu/exchange rate (004) are part of the base schemas.

## Before installation — mandatory stop conditions

- An existing restaurant_management_db means STOP. Do not seed, reset or run
  migrations automatically. Back up privately and request an upgrade review.
- Use a separate fresh local server/port if that database already exists; this
  installer never drops or overwrites a schema, even an empty/partial one.
- Local recovered port 3308 and remote servers are explicitly refused by the tool.
- The tool defaults to check-only. Actual creation requires --apply AND exact
  --confirm-fresh restaurant_management_db. Stop at the first error. DDL can commit
  partially; do not retry or delete the partial schema automatically.
- Existing .env and .venv must not be overwritten. The owner must never start old
  XAMPP MySQL 3306. A teammate's NEW healthy local XAMPP may use 3306.

Obtain this candidate only through the approved release after publication. Record
`git rev-parse HEAD` and compare it with the team's approved commit. Current main
alone does not yet contain these uncommitted candidate files.

## Windows — fresh MariaDB 10.4

Use a healthy local MariaDB 10.4–10.11 installation; validation used 10.4.32, and a fresh install was also verified on 10.11.20 (macOS steps: DATABASE_SETUP.md). The DB
server is separate from Flask and must already be running. No Apache is required.

```powershell
cd C:\path\to\Restaurant-Management-System
# Only if .venv does not exist:
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
if (Test-Path backend/.env) { throw 'Existing environment: review, do not overwrite' }
Copy-Item backend/.env.example backend/.env
```

Create a PRIVATE MySQL client INI outside the repository. In its [client] section,
set host=127.0.0.1, port to the intended fresh local server, user to a local schema
administrator and password to that administrator's private password. Do not send
this file to others or commit it. Restrict its Windows Security permissions to its
owner. No credentials are supplied or accepted on command-line arguments.

```powershell
.\.venv\Scripts\python.exe tools/install_baseline.py --engine mariadb --client-config C:\private\db-client.ini
# Only after CHECK_ONLY confirms the intended target is absent:
.\.venv\Scripts\python.exe tools/install_baseline.py --engine mariadb --client-config C:\private\db-client.ini --apply --confirm-fresh restaurant_management_db
```

## macOS — fresh MySQL 8

Use a locally installed MySQL 8 server. The version gate requires 8.0.16+ and major
8 (including 8.4); actual MySQL/macOS execution remains unverified. MariaDB results
must not be represented as a MySQL pass. Do not substitute schema_mariadb.sql.

```sh
cd /path/to/Restaurant-Management-System
# Only if .venv does not exist:
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
# Abort instead of replacing an existing environment:
if [ -e backend/.env ]; then echo 'Existing environment: STOP'; else cp backend/.env.example backend/.env; fi
```

Create the same PRIVATE [client] configuration outside Git, with local host/port
and your own DB admin credential, then restrict it with chmod 600.

```sh
.venv/bin/python tools/install_baseline.py --engine mysql8 --client-config /private/path/db-client.ini
# Only after target verification:
.venv/bin/python tools/install_baseline.py --engine mysql8 --client-config /private/path/db-client.ini --apply --confirm-fresh restaurant_management_db
```

## Exactly which SQL files run

The guarded installer first locks out concurrent installers and checks database
absence, BEFORE any CREATE/seed/migration. It then runs, stopping on error:

1. Windows: database/schema_mariadb.sql; Mac: database/schema.sql. Never both.
2. database/baseline/seed_demo.sql INSTEAD OF database/seed.sql. Never both seeds.
3. Migration 001_user_accounts_payment_actors.sql, on this newly created schema only.
4. Migration 002_required_password_change.sql, on this newly created schema only.
5. No 003 ALTER: both current base schemas already include nullable image_path.
6. No 004 or 005: both current base schemas already include them.

Existing-database updates are NOT supported by this installer. For an independently
approved upgrade, inspect 001_status/001_preflight, 002_status and 003 status first;
complete definitions mean skip, partial objects mean stop. No seed belongs in an
upgrade. Never restore a real dump or merge independent customer/payment IDs.

## Runtime, private accounts and acceptance

Using local administration tools, provision a separate runtime DB user with only
project table SELECT/INSERT/UPDATE/DELETE and view SELECT, no global/DDL/FILE/GRANT
privileges. Trigger/view deployers are separate from runtime users. Configure your
ignored backend/.env with DB_HOST=127.0.0.1, the healthy local DB_PORT, fixed
DB_NAME=restaurant_management_db, your runtime DB_USER/DB_PASSWORD and
ALLOW_ROOT_DB=false. Do not use or distribute another person's .env or SQL export.
Cloud TLS configuration is a future change; this local installer refuses remote
hosts. It never falls back to backend/.env for installation credentials.

Windows commands (Mac: replace the interpreter with .venv/bin/python):

```powershell
.\.venv\Scripts\python.exe backend/manage.py generate-secret
.\.venv\Scripts\python.exe backend/manage.py create-account --username dev_admin --role ADMIN --employee-id 1001
.\.venv\Scripts\python.exe backend/manage.py create-account --username dev_staff --role STAFF --employee-id 1002
.\.venv\Scripts\python.exe backend/run.py
```

Passwords are entered invisibly, never a shared default. STAFF must change its
initial password. Those two local accounts take the synthetic total from 78 to
80. No real account is copied. Open http://127.0.0.1:5000/login locally.

Checklist: 13 tables, 78 rows BEFORE account creation, 3 views, 9 triggers, 16 FKs,
44 CHECKs, 29 menu items, 21 relative image paths, 0 accounts; after bootstrap, two
local accounts. Verify ADMIN/STAFF permissions, reservations, table/order details,
partial/full amount payments, item-based payments, and denied overpayment/paid-order edits on demo only.
BAKLAVA and SPECIAL-01 show placeholders; uploaded image filenames must retain
exact case. Required approved images are already tracked in Git.

Run offline tests with `python -m unittest discover -s tests/unit` and
`node --test tests/frontend/*.test.mjs` (PowerShell: expand files via Get-ChildItem).
Real integration tests require the separately described isolated harness and never
use production credentials. See RELEASE_VALIDATION.md for actual results and
limitations. Publication still requires explicit owner approval.
