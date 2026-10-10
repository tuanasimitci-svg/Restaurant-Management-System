# Team database and Flask setup

## Verified environment and limits

The existing Windows installation uses XAMPP MariaDB 10.4.32, Python 3.13 and Flask. Its database is `restaurant_management_db`: 9 tables, 11 foreign keys, 3 views, 7 triggers and 58 preserved sample rows. Do not initialize or seed this already running installation again. Every command below that creates objects is for a teammate's **fresh local installation**, after checking that the target database does not exist.

Never drop, reset, import over, or change another database. If the target already exists, stop and inspect it with the team; do not rerun schema or seed scripts. Do not disable foreign keys or constraints to resolve an import error. Backups and recovery require a separate reviewed procedure.

## Windows: XAMPP and MariaDB

1. Install XAMPP from the [official download page](https://www.apachefriends.org/download.html). Verify its bundled database version rather than assuming that the control panel's MySQL label means MySQL Server. The recorded installation is `C:\xampp3`; another machine may use a different path.
2. Start the database service in XAMPP. Apache is needed for phpMyAdmin, but not for Flask. Avoid starting a competing database service on the same port. Follow the [Windows FAQ](https://www.apachefriends.org/faq_windows.html) for installation troubleshooting.
3. Open phpMyAdmin or the bundled SQL client. Use your own local credentials. Never put a password in a command, repository, screenshot or report. The following client command prompts for a password; it does not specify one:

```powershell
& 'C:\xampp3\mysql\bin\mysql.exe' -h 127.0.0.1 -P 3306 -u root -p
```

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

## Mac: MySQL 8 preparation (not runtime-certified)

Install an appropriate MySQL **8.0** package for your macOS version and architecture using the [official native-package instructions](https://dev.mysql.com/doc/refman/8.0/en/macos-installation.html). Set credentials privately in the installer, start its service, and install MySQL Workbench if desired. Verify the actual version with `SELECT VERSION();`; do not substitute a different major version and claim the recorded tests cover it.

Use `database/schema.sql` as the MySQL 8 design source. **There are two known integration blockers:**

- That original script creates/uses `restaurant_management`, whereas the backend, seed and query scripts require `restaurant_management_db`. Preserve the original file. Before a fresh import, save a local copy under ignored `database/local/schema_mysql8_team.sql`, change only its CREATE DATABASE and USE target to `restaurant_management_db`, and review the diff. Check that this target is absent before executing the local copy. Do not run the unmodified script and then import seed into another database.
- The health endpoint currently reads `@@session.tx_isolation`; MySQL 8 removed that alias in favor of `transaction_isolation`. This requires a reviewed backend compatibility change and real MySQL tests before the Mac stack can be called ready. No such change was made in this documentation task. See the [MySQL removal worklog](https://dev.mysql.com/worklog/task/?id=9636).

In Workbench, connect with local credentials, run the version/existence checks above, then execute the reviewed local MySQL schema copy. Only after error-free creation should `seed.sql` be executed, once, against the intended fresh target. Do not execute MariaDB-specific DDL on MySQL. At this stage Mac setup is a preparation guide, **not a claim that the application runs successfully on MySQL 8**. Authentication-plugin/client dependencies also need verification with the chosen MySQL account; do not weaken server authentication to bypass a connection problem.

| Area | MariaDB path | MySQL 8 path and impact |
|---|---|---|
| Collation | `utf8mb4_unicode_ci` | `utf8mb4_0900_ai_ci`; equality/sorting must be checked, especially UNIQUE fields |
| Trigger locking syntax | MariaDB adaptation uses `LOCK IN SHARE MODE` | Original MySQL script uses `FOR SHARE`; use the correct engine's script |
| CHECK and trigger behavior | Actual MariaDB tests recorded | Object creation, negative constraints and trigger arithmetic still need real MySQL execution |
| Database name | Matches backend | Local reviewed name adaptation needed |
| Health isolation variable | Works in recorded environment | Removed alias is a current blocker |
| Existing tests | MariaDB-specific checks included | Version/metadata assertions need review before MySQL certification |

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

Edit `backend/.env` privately: local host/port/account/password, `DB_NAME=restaurant_management_db`, and loopback Flask host. The example has an empty password and an explicit local root exception; configure your own account. The app rejects root unless `ALLOW_ROOT_DB=true`. Restricted database grants and HTTP authentication are not implemented by this setup. Never expose the development server publicly.

Start on Windows with `.venv/Scripts/python.exe backend/run.py`; on Mac use `.venv/bin/python backend/run.py` **after resolving and validating the MySQL blockers**. Do not start another process if port 5000 already serves this application. Open `http://127.0.0.1:5000/` and `/api/health`. Node is optional for offline JavaScript tests, not required to run the UI.

Read-only checks on the verified MariaDB installation:

```powershell
.venv/Scripts/python.exe tests/integration/http_smoke.py
.venv/Scripts/python.exe tests/integration/test_frontend_http.py
.venv/Scripts/python.exe tests/static_schema_check.py
.venv/Scripts/python.exe tests/check_repository_safety.py
```

Replace the Python executable path on Mac, but expect the current MariaDB-specific assertions to require review. Mutating integration suites require explicit fixture approval and their `--allow-fixture-commit-and-cleanup` flag. They are not a setup/reset command. See `docs/VALIDATION.md` for actual results and `docs/MANUAL_FRONTEND_TESTS.md` for the pending browser checks.
