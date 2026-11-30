# Team database and Flask setup

## Verified environment and limits

The verified Windows installation uses XAMPP MariaDB 10.4.32, Python 3.13 and Flask. Its database is `restaurant_management_db`: after migrations 001 and 002 it has 11 tables, 14 foreign keys, 3 views and 7 triggers. Fresh seed.sql contains 58 rows; the owner's additional live records and real accounts are local data and are not shipped. Do not initialize or seed this existing installation again. Base schema/seed commands below are for fresh local installations only; existing databases follow the reviewed additive migration procedure.

Never drop, reset, import over, or change another database. If the target already exists, stop and inspect it with the team; do not rerun schema or seed scripts. Do not disable foreign keys or constraints to resolve an import error. Backups and recovery require a separate reviewed procedure.

## Windows: XAMPP and MariaDB

1. Install XAMPP from the [official download page](https://www.apachefriends.org/download.html). Verify its bundled database version rather than assuming that the control panel's MySQL label means MySQL Server. The recorded installation is `C:\xampp3`; another machine may use a different path.
2. Start the database service in XAMPP. Apache is needed for phpMyAdmin, but not for Flask. Avoid starting a competing database service on the same port. Follow the [Windows FAQ](https://www.apachefriends.org/faq_windows.html) for installation troubleshooting.
3. Open phpMyAdmin or the bundled SQL client. Use your own local credentials. Never put a password in a command, repository, screenshot or report. The following client command prompts for a password; it does not specify one:

```powershell
& 'C:\xampp3\mysql\bin\mysql.exe' -h 127.0.0.1 -P 3306 -u root -p --default-character-set=utf8mb4
```

Always pass `--default-character-set=utf8mb4` when a SQL file is loaded with the command-line client. The SQL files do not set the connection character set themselves. Without it, some clients send the file as latin1, and Turkish letters are stored double-encoded (for example "GÃ¼lÅŸen" instead of "Gülşen"). Check after loading: `SELECT HEX(first_name) FROM Customers WHERE customer_id=1001;` must return `47C3BC6CC59F656E`. `tools/install_baseline.py` always connects with utf8mb4.

4. Run these read-only statements first:

```sql
SELECT VERSION();
SHOW DATABASES LIKE 'restaurant_management_db';
```

If the second query returns a row, **stop initialization**. On a fresh machine, use the project's absolute path with forward slashes in the client:

```sql
SOURCE C:/path/to/project/database/schema_mariadb.sql;
SOURCE C:/path/to/project/database/seed.sql;
```

Run the seed only once and only after schema creation succeeds without errors. If an import fails, record the error and stop; do not reset the database or blindly repeat the import. The seed uses a transaction, but schema DDL is not a single rollback-safe transaction.

5. Verify database scope and metadata:

```sql
USE restaurant_management_db;
SELECT DATABASE(), VERSION();
SELECT COUNT(*) FROM information_schema.tables
 WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE';
SELECT COUNT(*) FROM information_schema.referential_constraints
 WHERE constraint_schema = DATABASE();
SELECT COUNT(*) FROM information_schema.views WHERE table_schema = DATABASE();
SELECT COUNT(*) FROM information_schema.triggers WHERE trigger_schema = DATABASE();
SELECT * FROM v_order_total_audit;
```

Expected object counts: 9 / 11 / 3 / 7. Inspect the audit view's computed and stored totals; object counts alone do not validate behavior. SQL exercises are in `database/queries`; UPDATE/DELETE examples must use their isolated test fixtures, never existing restaurant records.

## Mac: MariaDB 10.11 with Homebrew (fresh install)

Homebrew no longer provides MariaDB 10.4, and `mariadb@10.5` is disabled. The guarded installer, `tools/install_baseline.py`, accepts MariaDB **10.4 to 10.11**; 11.x is refused because it has not been checked. On 10.11.20 a fresh `--apply` passed the installer's own verification (11 tables, 59 rows, 3 views, 7 triggers, 14 foreign keys, 39 CHECK constraints, 0 accounts), and a second run was refused. The integration test suite has not been run on 10.11.

The steps below keep the project's database in its own data directory and port, outside the repository. They do not touch a MariaDB/MySQL server you may already run. They also do not use `brew services`, so nothing starts automatically at login.

```sh
brew install mariadb@10.11
mkdir -p ~/turquoise-local && chmod 700 ~/turquoise-local
/opt/homebrew/opt/mariadb@10.11/bin/mariadb-install-db --no-defaults --datadir="$HOME/turquoise-local/data" --auth-root-authentication-method=socket
/opt/homebrew/opt/mariadb@10.11/bin/mysqld_safe --no-defaults --datadir="$HOME/turquoise-local/data" --port=13417 --bind-address=127.0.0.1 --socket="$HOME/turquoise-local/mysql.sock" --pid-file="$HOME/turquoise-local/mysqld.pid" --log-error="$HOME/turquoise-local/mariadb.log" > /dev/null 2>&1 &
```

The installer connects over TCP with a password, so create a private schema-administrator account for it. Then write its PRIVATE client file outside Git, readable only by you:

```sh
ADMIN_PW=$(openssl rand -hex 24)
/opt/homebrew/opt/mariadb@10.11/bin/mariadb --no-defaults --socket="$HOME/turquoise-local/mysql.sock" -u "$USER" -e "CREATE USER 'rms_installer'@'127.0.0.1' IDENTIFIED BY '$ADMIN_PW'; GRANT ALL ON *.* TO 'rms_installer'@'127.0.0.1';"
(umask 077; printf '[client]\nhost=127.0.0.1\nport=13417\nuser=rms_installer\npassword=%s\n' "$ADMIN_PW" > ~/turquoise-local/admin-client.ini); unset ADMIN_PW
.venv/bin/python tools/install_baseline.py --engine mariadb --client-config ~/turquoise-local/admin-client.ini
# Only after CHECK_ONLY confirms the target is absent:
.venv/bin/python tools/install_baseline.py --engine mariadb --client-config ~/turquoise-local/admin-client.ini --apply --confirm-fresh restaurant_management_db
```

Next, provision the runtime user with only SELECT/INSERT/UPDATE/DELETE on `restaurant_management_db.*`, as described in docs/TEAM_BASELINE_SETUP.md. Keep its settings in a private file outside the repository, for example `~/turquoise-local/app.env` (chmod 600), with `DB_HOST=127.0.0.1`, `DB_PORT=13417`, `DB_NAME=restaurant_management_db`, the runtime `DB_USER`/`DB_PASSWORD`, a random `SECRET_KEY` of at least 32 characters, `LOCAL_DB_DATA_DIR=$HOME/turquoise-local/data` (written out as an absolute path) and `FLASK_PORT=5002`. On macOS, port 5000 is used by AirPlay Receiver. Start the app with the guarded local launcher, which first checks the port and data directory:

```sh
.venv/bin/python tools/run_local.py --env-file ~/turquoise-local/app.env
```

Stop the database with `/opt/homebrew/opt/mariadb@10.11/bin/mariadb-admin --no-defaults --socket="$HOME/turquoise-local/mysql.sock" -u "$USER" shutdown`.

## Mac: MySQL 8 preparation (not runtime-certified)

Install an appropriate MySQL **8.0** package for your macOS version and architecture using the [official native-package instructions](https://dev.mysql.com/doc/refman/8.0/en/macos-installation.html). Set credentials privately in the installer, start its service, and install MySQL Workbench if desired. Verify the actual version with `SELECT VERSION();`; do not substitute a different major version and claim the recorded tests cover it.

Use `database/schema.sql` as the MySQL 8 design source. **One known setup blocker remains:**

- That original script creates/uses `restaurant_management`, whereas the backend, seed and query scripts require `restaurant_management_db`. Preserve the original file. Before a fresh import, save a local copy under ignored `database/local/schema_mysql8_team.sql`, change only its CREATE DATABASE and USE target to `restaurant_management_db`, and review the diff. Check that this target is absent before executing the local copy. Do not run the unmodified script and then import seed into another database.
- The health endpoint reads `DATABASE()` and `VERSION()` without querying an engine-specific transaction-isolation variable. This verifies connection metadata only; MySQL schema, query, trigger, and workflow behavior still needs real MySQL testing.

In Workbench, connect with local credentials, run the version/existence checks above, then execute the reviewed local MySQL schema copy. Only after error-free creation should `seed.sql` be executed, once, against the intended fresh target. Do not execute MariaDB-specific DDL on MySQL. At this stage Mac setup is a preparation guide, **not a claim that the application runs successfully on MySQL 8**. Authentication-plugin/client dependencies also need verification with the chosen MySQL account; do not weaken server authentication to bypass a connection problem.

| Area | MariaDB path | MySQL 8 path and impact |
|---|---|---|
| Collation | `utf8mb4_unicode_ci` | `utf8mb4_0900_ai_ci`; equality/sorting must be checked, especially UNIQUE fields |
| Trigger locking syntax | MariaDB adaptation uses `LOCK IN SHARE MODE` | Original MySQL script uses `FOR SHARE`; use the correct engine's script |
| CHECK and trigger behavior | Actual MariaDB tests recorded | Object creation, negative constraints and trigger arithmetic still need real MySQL execution |
| Database name | Matches backend | Local reviewed name adaptation needed |
| Health endpoint | Returns database and server version without an engine-specific isolation variable | Same metadata query; this alone does not certify runtime compatibility |
| Existing tests | MariaDB-specific checks included | Broader integration tests still need MySQL-specific validation |

The logical relational design and instructor query minima remain the same. Passing MariaDB tests does not certify MySQL 8 or Workbench. Compatibility differences are also documented in the [MariaDB 10.4/MySQL 8 comparison](https://mariadb.com/docs/release-notes/community-server/about/compatibility-and-differences/incompatibilities-and-feature-differences-between-mariadb-and-mysql-unmaint/incompatibilities-and-feature-differences-between-mariadb-10-4-and-mysql-8).

## Python and Flask on both platforms

Use a supported Python 3 installation; Python 3.13 is the recorded version. Work from the project root. A virtual environment is machine-specific and must not be copied or committed.

Windows PowerShell, first setup only:

```powershell
py -3 -m venv .venv
.venv/Scripts/python.exe -m pip install -r backend/requirements.txt
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
```

Mac terminal, first setup only (copy the example only if `.env` is absent):

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
test -e backend/.env || cp backend/.env.example backend/.env
```

Edit `backend/.env` privately: local host/port/account/password, `DB_NAME=restaurant_management_db`, and loopback Flask host. The example has an empty password and an explicit local root exception; configure your own account. The app rejects root unless `ALLOW_ROOT_DB=true`. Restricted database grants are not provisioned by this setup. HTTP session authentication now requires migration 001, a private SECRET_KEY and a locally provisioned account. Never expose the development server publicly.

Start on Windows with `.venv/Scripts/python.exe backend/run.py`; on Mac use `.venv/bin/python backend/run.py` **after resolving and validating the MySQL blockers**. Do not start another process if port 5000 already serves this application. Open `http://127.0.0.1:5000/` and `/api/health`. Node is optional for offline JavaScript tests, not required to run the UI.

Read-only checks on the verified MariaDB installation:

```powershell
.venv/Scripts/python.exe tests/integration/http_smoke.py --username YOUR_ADMIN_USERNAME
.venv/Scripts/python.exe tests/integration/test_frontend_http.py
.venv/Scripts/python.exe tests/static_schema_check.py
.venv/Scripts/python.exe tests/check_repository_safety.py
```

Replace the Python executable path on Mac, but expect the current MariaDB-specific assertions to require review. Mutating integration suites require explicit fixture approval and their `--allow-fixture-commit-and-cleanup` flag. They are not a setup/reset command. See `docs/VALIDATION.md` for actual results and `docs/MANUAL_FRONTEND_TESTS.md` for the pending browser checks.

## Account migration 001: existing and fresh installations

The same `database/migrations/001_user_accounts_payment_actors.sql` targets MariaDB
10.4.32 and MySQL **8.0.16+**. It uses shared InnoDB, explicit foreign keys, CHECK,
BOOLEAN, DATETIME and `utf8mb4_unicode_ci` syntax. No separate engine migration is
necessary. MySQL before 8.0.16 does not enforce these CHECK constraints and is not
supported for this migration. MySQL live execution remains **not tested**; Mac
teammates must record their own creation/constraint/application results. See
[MySQL CHECK enforcement](https://dev.mysql.com/blog-archive/mysql-8-0-16-introducing-check-constraint/).
Do not disable CHECK or foreign-key enforcement. On MariaDB confirm
`SELECT @@SESSION.check_constraint_checks;` returns 1 before applying/testing.

For a **fresh** installation, run the appropriate reviewed base schema first
(Windows: schema_mariadb.sql; Mac: the name-adjusted local copy of schema.sql
explained above), then seed.sql once, then follow the migration procedure below.
The base checkpoint remains 9 tables / 11 FKs / 3 views / 7 triggers. Do not seed
accounts or invent actors for historical payments.

For an **existing** installation, never run base schema or seed again. Use your
own SQL client connection and only the existing restaurant_management_db:

1. Preserve a private project-only backup outside Git and record original-table
   row counts/content hashes. Verify the target name, server version and backup.
2. Execute `database/migrations/001_status.sql` (read-only). NOT_APPLIED permits
   preflight; OBJECTS_PRESENT means **skip migration DDL** and verify definitions;
   PARTIAL_OR_MISMATCH means stop for reviewed recovery. Existence alone is not
   success: inspect metadata and SHOW CREATE output against the migration source.
3. If not applied, execute `001_preflight.sql`. Expect both new names absent,
   nine original InnoDB tables, 11 FKs, 7 triggers, no order-total differences.
   Employees.employee_id and Payments.payment_id must be BIGINT UNSIGNED.
4. Execute `001_user_accounts_payment_actors.sql` **once**, stopping on the first
   error. It creates User_Accounts before Payment_Actors. DDL is not one atomic
   rollback-safe transaction. Never use force/continue-on-error, reset, DROP,
   reseed, or blind retries. Partial creation needs inspection, not a rerun.
5. Execute `001_status.sql` and `001_verify.sql`. Compare SHOW CREATE against the
   reviewed source: User_Accounts has 10 columns, two UNIQUE constraints, six
   CHECK constraints and one FK; Payment_Actors has two columns, one PK and two
   FKs. Total expected objects: 11 tables / 14 FKs / 3 views / 7 triggers.
   Recompare the original row hashes and order-total audit. Historical payments
   with NULL actor are expected; do not backfill them with guessed identities.

Client example (use your absolute local path; same SOURCE order on both systems):

```sql
SOURCE C:/path/to/project/database/migrations/001_status.sql;
-- Only after manually reviewing NOT_APPLIED and preserving a backup:
SOURCE C:/path/to/project/database/migrations/001_preflight.sql;
SOURCE C:/path/to/project/database/migrations/001_user_accounts_payment_actors.sql;
SOURCE C:/path/to/project/database/migrations/001_verify.sql;
```

On Mac replace the SOURCE paths with `/path/to/project/...`. These commands do not
install/reset a database. Do not run the migration again on the owner's Windows
installation: it has already been applied and verified.

## Private account bootstrap after migration

After completing migrations 001 and 002 and filling your ignored backend/.env, generate a machine-specific secret and
create an ADMIN account through hidden password prompts:

```powershell
.venv/Scripts/python.exe backend/manage.py generate-secret
.venv/Scripts/python.exe backend/manage.py create-account --role ADMIN
```

On Mac use `.venv/bin/python` with the same arguments. Choose your own username
and 12–256 character password locally. Neither passwords nor hashes are printed
or shipped in seed/example files. STAFF provisioning additionally requires
`--employee-id` referring to an active WAITER/CASHIER employee. Never reuse another
machine's .env or SECRET_KEY. Keep SESSION_COOKIE_SECURE=false only for local
loopback HTTP; HTTPS deployments require true. Login is at `/login`; protected
API requests require a session and mutation requests require the CSRF header.
See docs/ROLE_AUTH_GUIDE.md. Do not expose Flask's development server publicly.

## Migration 002: required password change

Follow migration 001 with `database/migrations/002_status.sql`. If the column is
absent, preserve a private project-only backup and obtain approval before applying
`002_required_password_change.sql` once. If present, skip ALTER and compare SHOW
CREATE TABLE. Only User_Accounts gains must_change_password (default FALSE) and
a CHECK; old rows/hashes are preserved. The owner's MariaDB has already applied
it after explicit approval; do not repeat. User_Accounts now has 11 columns and
7 CHECK constraints (the preceding 001 checkpoint had 10 and 6). Total objects
remain 11 tables, 14 FKs, 3 views, 7 triggers. Fresh installations run their proper
base schema, seed once, migration 001, then 002, then secret/account bootstrap.
Shared syntax targets MariaDB 10.4.32/MySQL 8.0.16+; MySQL live is untested.
Full account instructions and private recovery: docs/ACCOUNT_MANAGEMENT.md.

## Team handoff checklist (2026-10-14)

| Installation | Exact order |
|---|---|
| Fresh Windows/XAMPP MariaDB | Version/target absence check -> schema_mariadb.sql -> seed.sql once -> 001 status/preflight -> 001 migration/verify -> 002 status -> 002 migration/definition review -> private environment/secret -> your own ADMIN |
| Fresh Mac/MySQL 8.0.16+ | Version/target absence check -> ignored name-adjusted copy of schema.sql -> seed.sql once -> the same reviewed 001 and 002 sequence -> private environment/secret -> your own ADMIN -> record real MySQL results |
| Existing team database | Backup -> status/definition checks -> only missing, approved migrations in 001 then 002 order; never schema/seed reimport |
| Owner installation | Both migrations already applied; inspect read-only status only, retain real accounts and restaurant history |

SQL client paths differ by OS. After 001 succeeds, use the following 002 gate:

```sql
SOURCE /absolute/project/path/database/migrations/002_status.sql;
-- Only if absent, with a reviewed private backup and approval:
SOURCE /absolute/project/path/database/migrations/002_required_password_change.sql;
SOURCE /absolute/project/path/database/migrations/002_status.sql;
```

Use forward-slash Windows paths such as C:/project/... instead on Windows.
COLUMN_PRESENT means skip ALTER, compare SHOW CREATE with both migrations and
confirm the named ck_user_accounts_password_change constraint. Partial/mismatched
objects require review; do not suppress errors, remove constraints or reset.

Each teammate configures backend/.env privately: DB_HOST, DB_PORT, DB_NAME
(restaurant_management_db), DB_USER, DB_PASSWORD, ALLOW_ROOT_DB, local FLASK_HOST/
FLASK_PORT and generated SECRET_KEY. The shareable example has blank password and
secret. No owner's username, account row, password hash, session key or database
dump is distributed. Create local accounts yourself; do not copy the owner's
User_Accounts or Payment_Actors data. Windows remains runtime-tested; Mac/MySQL 8
setup, authentication plugin, CHECK enforcement and workflows remain unverified
until a teammate records a real MySQL execution. See docs/ACCOUNT_MANAGEMENT.md
and docs/VALIDATION.md for account behavior and honest verification limits.
