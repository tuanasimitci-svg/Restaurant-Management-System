# Restaurant Management System

Current delivery: database design, tested XAMPP MariaDB dataset/SQL examples, Python Flask REST backend, and nine frontend views using HTML/CSS/Vanilla JavaScript. Sections labelled Phase 1/2/3 preserve historical checkpoints; Phase 4 below describes the UI and its pending browser acceptance gate. MySQL 8/Workbench execution remains unverified.

## Read the design

1. `PROJECT_REQUIREMENTS.md`: instructor/user requirements, exact SQL minima, current coverage, and remaining work.
2. `DATABASE_DESIGN.md`: column dictionary, cardinalities, constraints, 1NF/2NF/3NF, candidate keys/FDs, and transaction contracts.
3. `docs/diagrams/ER_DIAGRAM.md` and `EER_DIAGRAM.md`: editable Mermaid drafts.
4. `docs/RELATIONAL_SCHEMA.md`: mapped relations and keys.
5. `docs/REFERENCE_REVIEW.md`: source provenance and book chapter/section mapping.
6. `database/schema.sql`: tables, constraints, price/total triggers, and reporting views.
7. `tests/TEST_PLAN.md` and `docs/VALIDATION.md`: expected tests and actual validation status.

## Current folder structure

```text
Restorant_Management_System/
  README.md
  PROJECT_REQUIREMENTS.md
  DATABASE_DESIGN.md
  database/
    schema.sql
  docs/
    REFERENCE_REVIEW.md
    RELATIONAL_SCHEMA.md
    VALIDATION.md
    diagrams/
      ER_DIAGRAM.md
      EER_DIAGRAM.md
    screenshots/
      .gitkeep
    reports/
      .gitkeep
    presentation/
      .gitkeep
  tests/
    TEST_PLAN.md
    static_schema_check.py
    sql/
      schema_smoke.sql
```

The workspace name is `Restorant_Management_System`; the reference documents are in a separate Desktop folder named `Restaurant_Management_System`. References remain untouched. No empty application scaffold is presented as implemented software.

## Install the schema later in MySQL Workbench

Prerequisites: a running **MySQL 8.0.16+** server and MySQL Workbench connected to it. Workbench is an administration client, not the database server. A local test server was not located during phase 1; see VALIDATION.md. Do not use MariaDB/SQLite results to claim MySQL compatibility.

1. Connect to a development server using an installation account permitted to create the database, tables, views, and triggers. Avoid an existing populated `restaurant_management` database; inspect it first.
2. Run `SELECT VERSION(), @@sql_mode, @@foreign_key_checks;` and confirm the version and enabled FK checks. The script sets strict SQL mode for its session; configure the future application's sessions equivalently.
3. Open `database/schema.sql` through Workbench's **Open SQL Script** command and execute the entire file, including DELIMITER changes. It creates `restaurant_management` and selects it with USE.
4. Stop at the first error. The script is intentionally a first-install script, not an idempotent migration: existing table/object names cause errors. It contains no database deletion or automatic reset. MySQL DDL has implicit commit behavior; the whole installation cannot be undone by one ROLLBACK.
5. Refresh schemas and inspect Tables, Views, and Triggers. Expect **9 tables, 3 views, and 7 triggers**. Use SHOW CREATE TABLE / SHOW TRIGGERS for evidence of constraints and event coverage.
6. Run `tests/sql/schema_smoke.sql` in a disposable development database and confirm every labelled result is PASS; roll back explicitly if any statement fails. Record actual results and run the negative cases in TEST_PLAN.
7. Reverse engineer the schema through Workbench's Database menu, arrange the model, and save an EER model/screenshots during the next phase. The Mermaid documents are initial design drafts; no .mwb file is included yet.

Never put real database credentials in repository files. Schema installation does not create users or grant runtime permissions. Direct administrative SQL can bypass the semantic rules listed as pending in DATABASE_DESIGN. Implement those rules and runtime privileges before treating the system as operational.

## Development sequence after approval

| Phase | Work | Completion gate |
|---|---|---|
| 1 - Current | Reference review, requirements, ER/EER, relational mapping, normalization, DDL | User reviews design; static results documented; runtime limitation explicit |
| 2 - Database validation | Locate/configure MySQL; execute schema; sample dataset; >=10 INSERT, 5 UPDATE, 5 DELETE, 15 SELECT, 5 JOIN, 3 aggregate, 3 subquery demonstrations; transaction/privilege implementation | All SQL minima counted explicitly, semantic rules enforced, positive/negative and concurrency tests recorded |
| 3 - Flask backend | App factory, configuration, MySQL connections, parameterized data access, transaction services, validation, customer/reservation/menu/order/payment/report endpoints | Actual MySQL integration tests; no mock-only database |
| 4 - Frontend | HTML templates, CSS, JavaScript; management forms, availability, order editor, bill/payment tracking, report screens | End-to-end flows succeed against Flask and MySQL |
| 5 - Final submission | Tests/results, screenshots, technical report, presentation, source + consolidated SQL | General checklist and restaurant-specific requirements all satisfied |

Proposed later application layout: `backend/app/` for Flask configuration/routes/services/data access, `backend/app/templates/` for HTML, `backend/app/static/css/` and `js/` for assets, and `tests/integration/` for real MySQL tests. These folders and their code are not created during phase 1.

The next database phase must implement table-lock reservation checks, booking/order consistency, order lifecycle, append-only payments, overpayment protection, fully paid closure, idempotent receipts, and least-privilege access. The initial schema enforces structural integrity and item totals but does not claim all application business rules already enforced.

Final filenames can follow the instructor's comprehensive-project packaging example (`Project_Report.pdf`, `Database.sql`, `Source_Code`, diagrams/schema, `Test_Cases`, `Screenshots`, `Presentation.pptx`, `README.pdf`) when preparing the final restaurant submission. Export/package at the end; these are not phase 1 deliverables.

## Validation and current approval boundary

Run the standard-library structural checker with `python tests/static_schema_check.py` (Python 3). It does not require Flask or a database, and it does not execute SQL. The bundled Python runtime was used for the recorded check.

Phase 1 ends here. Sample-data/query development and frontend/backend implementation require the user's approval to proceed. Until then, review the database design and the listed assumptions.

## Phase 2 current delivery on XAMPP MariaDB

The user approved MariaDB execution and restaurant_management_db now exists on the running C:/xampp3 server (127.0.0.1:3306, MariaDB 10.4.32). Do not execute the original MySQL schema/smoke script unchanged on XAMPP: they name another database. The MySQL source is retained for future MySQL 8 validation, which has not occurred.

Installed variant: database/schema_mariadb.sql (9 tables, 11 FKs, 3 views, 7 triggers). Seeded dataset: database/seed.sql (58 synthetic rows, 12 labelled INSERTs). Both are first-run scripts and have already been executed. **Do not rerun them to reset or replace existing data.** Recreating the database or deleting committed data requires the user's approval.

The independently labelled demonstrations live in database/queries/: select_queries.sql, join_queries.sql, aggregate_queries.sql, subqueries.sql, view_queries.sql, update_examples.sql and delete_examples.sql. The last two create their own temporary transaction fixtures and ROLLBACK; they do not target seeded rows. Run a whole fixture script in one connection; stop on error and roll back. Table number 60000 is reserved for these test fixtures.

Actual recorded results and remaining integrity gaps are in docs/VALIDATION.md; query counts and expected outputs are in docs/SQL_QUERY_CATALOG.md; raw input/output and JSON summaries are in docs/sql_results. The Python standard-library runner tests/mariadb_phase2.py uses the local XAMPP CLI and no stored passwords. `preseed` denotes the initial integrity-test suite, and `postseed` runs dataset assertions/demonstrations. It never creates/resets a database or commits test fixtures.

Totals and structural constraints passed real MariaDB tests. The initial DDL still accepts cross-row business-rule violations (overlap, capacity overflow and overpayment); the pending transaction layer must enforce those before the application is considered complete. Multi-connection concurrency and least-privilege tests have not run. No frontend/backend implementation was started; Phase 3 requires approval.

## Phase 3 Flask backend: current setup

Phase 3 was approved and implemented against the existing restaurant_management_db. No schema/seed import or migration is necessary. Do not rerun first-install SQL scripts. The local Flask server was started with debug disabled on 127.0.0.1:5000; GET /api/health confirms the actual MariaDB connection.

```text
backend/
  .env.example                 # Public configuration template, no password
  .env                         # Local configuration, Git ignored
  requirements.txt             # Three pinned direct dependencies
  run.py                       # Local development entry point
  app/
    __init__.py                # App factory, config and exact JSON serialization
    db.py                      # Scoped connections and transaction retry wrapper
    errors.py                  # Consistent JSON API errors
    validation.py              # Whitelisted fields, types, money/time validation
    routes.py                  # 36 API operations
    services.py                # Locking and business workflows
tests/integration/
  test_backend.py              # Real MariaDB API/concurrency integration tests
  http_smoke.py                # Read-only checks against a running HTTP server
API_DOCUMENTATION.md
docs/TRANSACTIONS.md
docs/backend_test_results/
  summary.json
  unittest.txt
  http_smoke.json
```

From the project root in PowerShell, for a fresh checkout:

```powershell
python -m venv .venv
.venv/Scripts/python.exe -m pip install -r backend/requirements.txt
Copy-Item backend/.env.example backend/.env
```

The current workspace already has the virtual environment, packages and local .env. Do not overwrite an existing .env when following setup instructions. Edit it privately for the intended local database account. DB_NAME must remain restaurant_management_db; the application refuses another name. Never commit a real password or print the .env. OS environment settings override .env values. No database account is created by the application.

The user's existing passwordless XAMPP root connection was used with explicit ALLOW_ROOT_DB=true for local development. The .env contains no database password. This is an explicit exception to the design's future restricted-runtime-user goal; least-privilege grants/account creation and HTTP authentication have not been implemented. Bind only to the configured loopback host for this development delivery. Employee roles are business attribution, not HTTP access control.

Start the backend (Apache is not needed by Flask; XAMPP MariaDB must be running):

```powershell
.venv/Scripts/python.exe backend/run.py
```

Open http://127.0.0.1:5000/api/health to verify connection; root / now serves the Phase 4 dashboard. Stop a foreground server with Ctrl+C. If a server is already running on port 5000, use it or stop it before starting another. FLASK_HOST/FLASK_PORT and DB_HOST/DB_PORT/DB_USER/DB_PASSWORD/DB_CONNECT_TIMEOUT/DB_LOCK_TIMEOUT are managed through backend/.env. Debug/reloader are disabled. Flask's development server is not a production deployment.

API bodies, responses, errors, pagination and examples are in API_DOCUMENTATION.md. Every database session uses READ COMMITTED, strict SQL mode and local +03:00 DATETIME convention. Transaction/locking decisions and Chapter 20/21 mapping are in docs/TRANSACTIONS.md.

Run the real integration tests **only after approving commit and cleanup of their newly created fixtures**:

```powershell
.venv/Scripts/python.exe tests/integration/test_backend.py --allow-fixture-commit-and-cleanup
```

The user approved this fixture lifecycle for the recorded run. The flag is deliberate: tests refuse to run without it. Tests create UUID-tagged customers/employees/menu items and free table numbers in 55000–55998 only within restaurant_management_db. Every method registers cleanup; only its newly created IDs are deleted. Terminal fixture orders are locally reopened solely to allow existing item deletion triggers during cleanup. This is not a public API capability or a reset of sample data. Full ordered-row SHA-256 before/after must match. AUTO_INCREMENT gaps from tests are expected. Do not run concurrently with other writers if relying on a whole-dataset preservation assertion. If interrupted during committed fixture work, review exact fixture ownership before cleanup; never reset the database.

With the local server running, read-only HTTP smoke checks:

```powershell
.venv/Scripts/python.exe tests/integration/http_smoke.py
```

Recorded results: 23 integration tests passed, 8 live HTTP checks passed, sample contents unchanged, both schema files and seed.sql unchanged. Concurrency includes overlapping bookings, excess competing payments, duplicate receipt retries, simultaneous line inserts, and billing versus line changes. No forced deadlock/retry exhaustion, crash recovery, load benchmark, restricted account, MySQL 8 runtime or frontend end-to-end test is claimed. See docs/VALIDATION.md for evidence and limits. Phase 4 requires user approval.

## Phase 4 frontend: current delivery

Start XAMPP MariaDB, then run the existing backend from the project root:

```powershell
.venv/Scripts/python.exe backend/run.py
```

Open http://127.0.0.1:5000/ in your browser. The root now serves the dashboard. Other directly reloadable pages are /dashboard, /customers, /tables, /reservations, /menu, /orders, /payments, /employees and /reports. The Flask process must be restarted after adding Python UI routes; CSS/JS/template edits need a browser reload. A local server was restarted for the recorded HTTP tests. No new packages/build command are required and Apache does not serve this Flask interface.

Frontend source: backend/app/templates/dashboard.html, backend/app/static/css/dashboard.css, backend/app/static/js/core.js and dashboard.js. backend/app/ui.py serves page routes; app factory only registers that blueprint. Existing 36 API operations and business services remain unchanged. All data comes from API calls to restaurant_management_db, without frontend-only records. See docs/FRONTEND_GUIDE.md for screen/API mapping, data semantics, supported limits and browser acceptance checklist.

Read-only HTTP delivery checks:

```powershell
.venv/Scripts/python.exe tests/integration/test_frontend_http.py
```

Real HTTP API workflow tests, using only the already approved temporary fixture lifecycle:

```powershell
.venv/Scripts/python.exe tests/integration/test_frontend_api_http.py --allow-fixture-commit-and-cleanup
```

Offline JavaScript unit checks use Node.js's built-in test runner (Node is test-only, not a frontend runtime/build dependency):

```powershell
node --test tests/frontend/core.test.mjs
```

Node need not be installed to run the app. The recorded unit run used the Codex bundled Node executable. Existing backend regression command remains the Phase 3 command above. Actual result artifacts are in docs/frontend_test_results and backend_test_results; all recorded automated suites passed and fixture content hashes matched.

Browser access remains blocked by a saved tool permission setting, even after the owner subsequently approved access in conversation. Browser screenshots, visual responsive acceptance, keyboard checks and actual DOM form-submit tests are **not yet executed**. HTTP/source/unit checks are documented separately and do not certify browser rendering. Follow [the manual acceptance list](docs/MANUAL_FRONTEND_TESTS.md). Phase 4 code delivery is ready, but its full browser verification gate remains pending. Do not start Phase 5 without user approval.

## Local environment variables for teammates

The shared template is [backend/.env.example](backend/.env.example). Its `DB_PASSWORD` is empty and contains no real password. Each teammate creates their own **local** `backend/.env`; never share or commit that file. The application reads this exact location, and existing operating-system environment variables take precedence over its values. Changing environment settings requires restarting Flask.

From the project root, copy the template only when no local file exists:

Windows PowerShell:

```powershell
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
```

Mac terminal:

```sh
test -e backend/.env || cp backend/.env.example backend/.env
```

Edit the resulting file privately using the following settings. Do not paste credentials into terminal commands, issues, screenshots or documentation.

| Variable | Windows XAMPP / MariaDB | Mac MySQL 8 preparation |
|---|---|---|
| `DB_HOST` | Usually `127.0.0.1` for local XAMPP | Usually `127.0.0.1` for local MySQL |
| `DB_PORT` | Actual XAMPP database TCP port; example `3306` | Actual MySQL TCP port; example `3306` |
| `DB_NAME` | Keep `restaurant_management_db` | Must also be `restaurant_management_db`; see the schema-name blocker below |
| `DB_USER` | Your local database account; example uses `root` | Your local MySQL account; do not assume the Windows account exists |
| `DB_PASSWORD` | Enter that account's password locally; leave empty only if the actual local account has no password | Enter the password set for your MySQL account locally; the template's blank value does not configure MySQL authentication |
| `ALLOW_ROOT_DB` | Keep `true` only when deliberately using `root` for local development; set `false` for another account | Same rule; the app rejects `root` unless this is `true` |
| `DB_CONNECT_TIMEOUT` | Connection timeout in seconds; keep `5` unless needed | Same, default `5` |
| `DB_LOCK_TIMEOUT` | InnoDB lock-wait timeout for application sessions in seconds; default `5` | Same intended configuration; MySQL runtime verification pending |
| `FLASK_HOST` | Keep `127.0.0.1` for local development | Keep `127.0.0.1` |
| `FLASK_PORT` | Keep `5000` if free, otherwise choose a free port | Same; use the selected port in browser URLs |

The template's root exception reflects the existing local XAMPP setup; it is not a production account policy. Copying `.env.example` does not create a database/account or grant permissions. Use [DATABASE_SETUP.md](DATABASE_SETUP.md) for first installation, Python packages and server startup. Do not import schemas or seed again into an existing database.

**Mac / MySQL 8 compatibility is not yet fully validated.** Filling in these variables alone does not make that stack ready: the original `database/schema.sql` targets `restaurant_management`, while the backend requires `restaurant_management_db`. The health endpoint now returns database and server-version metadata without an engine-specific isolation variable; a successful health check does not validate MySQL schema, query, trigger, or workflow behavior. Follow the documented local schema-copy preparation and run actual MySQL compatibility tests before treating the Mac stack as ready. Neither working Windows behavior nor a successful connection alone certifies MySQL constraints, triggers or workflows.

Before sharing changes, confirm `git check-ignore backend/.env` reports the file as ignored and `git ls-files -- backend/.env` returns nothing. Only the empty-password `.env.example` belongs in Git. Never change `.gitignore` to publish a real environment file.

## Team setup and GitHub preparation

Read [DATABASE_SETUP.md](DATABASE_SETUP.md) for Windows XAMPP/MariaDB and Mac MySQL 8 preparation, [CONTRIBUTING.md](CONTRIBUTING.md) for branch/review rules and [the upload checklist](docs/GITHUB_UPLOAD_CHECKLIST.md) for shared/excluded files. The Mac path has known database-name and health-variable blockers; MySQL 8 runtime compatibility has not been certified. Existing database initialization must not be repeated.

The resumed read-only review passed 5 frontend HTTP tests, 8 HTTP smoke checks, 9 JavaScript unit tests and the static schema check. Nine screen routes and 36 API operation contracts exist. Historical 23 backend integration and 4 HTTP workflow passes remain historical: they were not rerun with database writes during this review. The 58-row content fingerprint is unchanged. See [VALIDATION.md](docs/VALIDATION.md) for exact evidence.

The first implementation was committed and pushed to [the team's repository](https://github.com/tuanasimitci-svg/Restaurant-Management-System) on branch `main`, tracking `origin/main`. Initial commit: `e19dd43aaacd0c3fb0b57aaf6b8e049b089ac0a1`. Remote retrieval confirmed 223 files and matching commit identity. The owner confirmed private visibility. [The preparation record](docs/GITHUB_PREPARATION.md) describes the earlier pre-commit stage.

`.gitignore` excludes real environment files, virtual environments, references and local secrets. The focused repository safety checker complements a manual staged-diff review and does not guarantee detection of every secret. This subsequent README clarification has not been committed or pushed.

## Current feature branch: ADMIN/STAFF accounts

Migration 001 and Turkish role-aware Flask UI are implemented on
feature/role-based-dashboard. Existing installations must not reimport schema or
seed. Follow DATABASE_SETUP.md's read-only status gate, reviewed additive migration
and private SECRET_KEY/account bootstrap. See docs/ROLE_AUTH_GUIDE.md.
Protected /api/health now requires login; HTTP smoke uses --username and a hidden
password prompt. MySQL 8 runtime and browser acceptance remain pending.

## Employee accounts and first ADMIN (2026-10-14)

See docs/ACCOUNT_MANAGEMENT.md for private terminal bootstrap/recovery, simple
Turkish employee/account forms, first-login password change and session revocation.
After migration 001, migration 002 is required before new account management.
The owner's approved migration is already applied; never rerun it. Real accounts
are not seeded. Run `python backend/manage.py create-account --role ADMIN` using
your virtual environment and enter your own username/password privately.
