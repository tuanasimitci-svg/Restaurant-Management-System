# Phase 1 Validation Record

Date: 2026-10-10 (Europe/Istanbul). This record distinguishes executed structural checks from prepared MySQL runtime tests.

## Executed checks

The bundled Python runtime executed `tests/static_schema_check.py` successfully with exit code 0:

```text
PASS: 9 InnoDB tables; PKs and 11 ordered, type-compatible FKs
PASS: 50 uniquely named constraints; 3 views; 7 trigger definitions
PASS: ER entities/columns match SQL; required design/test files present
LIMITATION: structural inspection only; MySQL syntax/runtime/concurrency not tested
```

The 50 names include UNIQUE, FK, and CHECK constraints; this is not a claim that there are 50 CHECKs. The checker verifies design structure and expected objects, not SQL grammar or execution semantics.

Manual review confirmed:

- All eight assigned core tables are present; Reservation_Orders additionally represents the optional 1:1 link.
- ER attribute lists match the SQL columns; EER predicates match Orders type/table checks.
- Monetary source facts use DECIMAL; persisted line_total is omitted; unit_price is a historical snapshot.
- AFTER item triggers cover INSERT, UPDATE, and DELETE; key/price changes and non-OPEN line edits are rejected by BEFORE triggers. These are reviewed definitions, not verified runtime behavior.
- RESTRICT avoids silent historical cascades; item/payment aggregates are independent in views.
- Requirement counts are preserved and deferred work is explicitly labelled.
- No frontend/backend files, credentials, external-folder output, destructive reset script, or modification of source documents was performed.

## Not executed

MySQL installation, schema import, CHECK rejection tests, trigger arithmetic/rollback tests, Workbench reverse engineering, payment/reservation transaction services, privilege checks, concurrency tests, and application integration have not run.

The environment lookup found no mysql/mysqld/docker command, MySQL service, or standard `C:/Program Files/MySQL` installation. A server installed elsewhere or reachable remotely remains possible; no credentials were guessed and no server connection was claimed.

`tests/sql/schema_smoke.sql` and `tests/TEST_PLAN.md` provide expected runtime checks. All runtime results remain **Not run** or **Pending implementation**. A static PASS is not a MySQL compatibility certificate.

## Read-only source fingerprints

Fingerprints were recorded after the read-only review for future provenance checks. No before/after integrity comparison is claimed.

| Source | SHA-256 |
|---|---|
| Projects.docx | E0C10A395BD1F438E96980542C5774CAB1369E172B91F984E733CA6AE8C88F0C |
| Fundamentals of Database Systems .pdf ( PDFDrive ).pdf | 002ECEECDB5E47B050E61B30D13A8F207FB44CEA4F927B98D864308C026288A5 |

Both originals remain in the Desktop reference folder documented in REFERENCE_REVIEW.md; every output is in the active project workspace.

## Approval boundary

Phase 1 design artifacts are ready for review. The next phase must run MySQL verification and implement the remaining SQL demonstration set and semantic transaction rules before application development is presented as complete. Await the user's approval before beginning that phase.

## Phase 2 installation checkpoint

The user approved Phase 2 on 2026-10-10. This section supersedes the earlier Phase 1 approval boundary; Phase 3 application development is still not approved.

The existing design/schema were reviewed without schema changes. The structural checker was rerun successfully with the same output above. The initial service lookup encountered access denial; the same read-only Windows inventory was then repeated with elevated execution and completed successfully.

| Installation check | Observed result |
|---|---|
| Windows services matching MySQL | 0 |
| Registered MySQL applications in machine/user uninstall keys | 0 (no Server/Workbench entry found) |
| Listening TCP ports 3306 and 33060 | 0 |
| mysql / mysqld / mysqlsh on PATH | None found |
| C:/Program Files/MySQL | Absent |
| C:/Program Files (x86)/MySQL | Absent |
| C:/ProgramData/MySQL | Absent |
| User AppData/Local/Programs/MySQL | Absent |
| User AppData/Roaming/MySQL/Workbench | Absent |

No usable installation was located. Portable/custom installations and remote servers have not been exhaustively searched, so these observations do not prove no MySQL executable exists anywhere.

**Current state: waiting for user installation and connection verification, as explicitly requested.** Turkish setup instructions were supplied in chat using the official [Windows installation documentation](https://dev.mysql.com/doc/refman/8.0/en/windows-installation.html) and [Installer workflow](https://dev.mysql.com/doc/refman/8.0/en/mysql-installer-workflow.html). No installer, service, account, password, database, or server data was changed.

| Phase 2 runtime requirement | Result at this checkpoint |
|---|---|
| Import schema into MySQL 8 | Not run |
| Sample dataset / 10 INSERT demonstrations | Not prepared / not run |
| 5 UPDATE and 5 DELETE demonstrations on isolated fixtures | Not prepared / not run |
| 15 SELECT, 5 JOIN, 3 aggregate, 3 subquery demonstrations | Not prepared / not run |
| Execute 3 existing views | Not run |
| Test 7 existing triggers, including item INSERT/UPDATE/DELETE totals | Not run |
| FK, CHECK, UNIQUE, NOT NULL negative tests | Not run |

Resume Phase 2 after verifying a MySQL 8.0.16+ connection, server version, and enabled foreign key checks. No Phase 2 completion or Phase 3 approval is claimed.

## XAMPP MariaDB compatibility checkpoint

The user subsequently identified their XAMPP server and requested compatibility analysis before any database creation/import. The running installation was found at `C:/xampp3/`, outside the standard directories previously checked. The prior observations must not be read as proof that no custom XAMPP server exists.

Read-only TCP connection to 127.0.0.1:3306 succeeded through the XAMPP client. Actual version is 10.4.32-MariaDB; CURRENT_USER() is root@localhost; foreign_key_checks and check_constraint_checks are both 1. The observed session sql_mode is NO_ZERO_IN_DATE,NO_ZERO_DATE,NO_ENGINE_SUBSTITUTION. No global/session settings were changed.

Metadata confirms that utf8mb4_0900_ai_ci is unavailable, utf8mb4_unicode_ci is available, and restaurant_management_db does not exist. Only SELECT/SHOW metadata was executed, with no application database selected. Existing business database contents were not queried or modified.

The structural checker passed again. `docs/MARIADB_COMPATIBILITY.md` records table/FK/view/trigger analysis and proposed adaptations: database name, collation, and FOR SHARE. The historical FROM-derived-table view restriction was checked against official issue MDEV-3944 (removed in 10.2.1); no view rewrite is required for 10.4. The original schema and smoke script were left unchanged. MariaDB DDL/DML, constraint rejection tests, views, triggers, and seed/query tests remain **Not run**. MySQL 8 validation also remains **Not run**.

Current boundary: await explicit approval to create and work only in the new restaurant_management_db database. Do not modify temizcik_burda, employee_db, or any other existing database. No Phase 2 completion is claimed.

## Phase 2 executed results after MariaDB approval

The user explicitly approved creation/import and testing limited to restaurant_management_db. The database was absent at the preflight check and was created once using schema_mariadb.sql. No DROP, TRUNCATE, reset, global server setting, account change, integrity-check disabling or other application database operation was performed. The existing MySQL schema was preserved; its SHA-256 before/after is E483090304D1BE49448473ACA7C4E746A7F3E9327AA85A6C5BDD138455832300.

### Installed definitions

Actual information_schema inspection on MariaDB 10.4.32 reports:

| Object | Expected | Actual |
|---|---:|---:|
| Base tables | 9 | 9 |
| Foreign keys | 11 | 11 |
| Views | 3 | 3 |
| Triggers | 7 | 7 |
| Primary keys | 9 | 9 |
| UNIQUE constraints | 7 | 7 |
| CHECK constraints | 32 | 32 |

All CREATE TABLE, view and trigger statements completed without a server SQL error. The MariaDB variant changes the target name, collation and shared-lock syntax; it retains the original design and all view definitions. Strict/grouping SQL mode was set only in project execution sessions. foreign_key_checks and check_constraint_checks remained enabled.

### Executed checks and actual evidence

| Test group | Observed result |
|---|---|
| Smoke assertions | 13 PASS: initialization, insert/update/delete totals, historical/new price, savepoint total/quantity rollback, partial/full balance, independent sums, audit, daily sales, full rollback |
| Negative inputs | 61 cases produced their exact expected error code; no unexpected negative-case result in the final run |
| Nullable email and collation | Two NULL emails accepted; case/accent/padding equivalence observed under utf8mb4_unicode_ci |
| Sample-data invariants | 9 PASS: exact counts, caches, fully paid closed bills, no overpayments, capacity, no active overlaps, matching fulfillment, single live occupancy, expected sales |
| SQL demonstrations | 15 basic SELECT + 5 JOIN + 3 aggregate + 3 subqueries and 3 view queries executed; inspected results agree with SQL_QUERY_CATALOG |
| Fixture mutations | Five UPDATE and five DELETE examples each returned PASS; transaction-local fixtures only |
| Main-data preservation | Full ordered-row SHA-256 fingerprints before/after mutation/query examples are identical |

Preseed runner summary: 66 successful script outcomes, zero unexpected outcomes. One of those scripts is a **semantic-gap observation**, not a successful business-rule protection test. Thus do not report all 66 as integrity protections. Postseed runner summary: 11 successful script/check outcomes, zero unexpected outcomes; these include scripts with multiple assertions and two fingerprint reads, not eleven independent SQL statements. Details: docs/sql_results/preseed_summary.json and postseed_summary.json.

Expected negative error codes include 4025 (CHECK), 1452 (orphan FK), 1451 (referenced-parent deletion), 1062 (duplicate key), 1048 (NOT NULL), and 1644 (intentional trigger rejection). All eleven FK definitions are installed; the two Order_Items orphan cases are rejected by BEFORE triggers before a FK error is reached. Likewise, changing line identity or price is rejected by immutability triggers before their CHECK predicates; line_number=0 on INSERT separately reaches CHECK. The unit_price CHECK itself was installed, but a direct nonpositive snapshot test is masked by price capture/immutability guards. Do not claim a specific lower-level constraint fired when the trigger fired first.

The first negative test run had one test-fixture error: a 36-character UUID was used for a VARCHAR(30) employee_code, causing 1406 before the intended duplicate-email check. The fixture was corrected to a shorter generated code; the complete final negative run passed. No schema or server settings were changed to make the test pass. The original attempt to generate the compatibility files also had a local shell-quoting error before any schema file/DDL execution; the file generation helper replaced that command. Neither issue required database recreation.

### Business-rule failures and pending tests

A rollback-only probe inserted an overlapping reservation with party_size 10 for a capacity-4 table, and a payment of 100.00 against an OPEN order with total 25.00. Both were accepted by the current schema. The observation was recorded in docs/sql_results/semantic_gaps.txt and rolled back. Therefore **overlap prevention, capacity-vs-table enforcement, payment lifecycle and overpayment protection are not yet enforced**. These are known functional integrity gaps, not successful rejection tests.

Booking/order equality, legal lifecycle transitions, active employee/table requirements, append-only payments, idempotent retries and two-session concurrency scenarios still require the transaction/privilege implementation. They were not certified by the seeded data's correctness. No frontend or Flask backend was implemented in this phase.

### Dataset and approved scope

seed.sql committed 12 labelled INSERT statements and 58 synthetic rows across all nine relations. Bill totals are 840.00, 360.00, 790.00, 180.00, 365.00 and 0.00. The partially paid bill has 490.00 remaining. CLOSED-order revenue is 1,565.00 over two dates. The 5 UPDATE/5 DELETE demonstration files roll back their own freshly inserted fixtures; seeded row contents remain unchanged. AUTO_INCREMENT gaps caused by rolled-back tests are expected and are not lost committed data.

The SQL minima are fulfilled on **MariaDB**, with details in docs/SQL_QUERY_CATALOG.md. MySQL 8 and Workbench validation remain not run. Phase 2's schema/sample/query validation is delivered, with the above business-rule gaps explicitly unresolved. Await user approval before Phase 3; the transaction layer must address these gaps before claiming the complete restaurant system enforces all business rules.

## Phase 3: executed Flask backend validation

Date: 2026-10-10. User approved Flask backend development and separately approved committing and deleting **only newly created UUID-tagged test fixtures** for multi-connection tests. No other database, schema/account/global setting, source reference, or existing seeded business row was changed. No frontend was developed.

Python 3.13 was available. After informing the user, a project-local .venv was created and only Flask 3.1.3, PyMySQL 1.2.3 and python-dotenv 1.2.4 plus their required transitive dependencies were installed. Tests use standard-library unittest/threading/urllib rather than an additional test package. Private backend/.env is Git ignored; no database password is stored. Existing passwordless XAMPP root is an explicit local development exception, not proof of least privilege.

### Actual tests

Command: `.venv/Scripts/python.exe tests/integration/test_backend.py --allow-fixture-commit-and-cleanup`

Final run: **23 tests, 0 failures, 0 errors**, 22.203 seconds. An earlier 17-test run also passed; these are two successive suite versions, not 40 independent cases. Evidence: docs/backend_test_results/unittest.txt and summary.json. Integration tests invoke the actual Flask request stack and real MariaDB connections; no SQLite/mock database or test connection injection was used.

| Tested behavior | Result |
|---|---|
| Live connection and database scope | MariaDB 10.4.32, restaurant_management_db, READ-COMMITTED; another configured DB name refused |
| Customer CRUD / duplicate email / parameter binding | PASS; SQL-like name stored as literal data; FK-protected history deletion rejected |
| Menu/employee management, activity and attribution role | PASS; updates work, inactive/wrong-role actions rejected, referenced deletions rejected |
| Reservation create/reschedule/cancel | PASS; correct lifecycle, half-open back-to-back windows allowed |
| Overlap/capacity/inactive table | PASS through API; active conflicting bookings and oversized parties rejected |
| Table commitments | PASS; conflicting capacity reduction/deactivation rejected |
| Order creation and matching reservation fulfillment | PASS; matching table/customer link seats booking; mismatch rejected; close/cancel propagates booking state |
| Item insert/update/delete and historical price | PASS; totals 25.00 -> 37.50 -> 57.50 -> 20.00; earlier price remains 12.50 after menu price changes |
| Billing/terminal operations | PASS; empty billing rejected, BILLED/CANCELLED item mutations rejected, OPEN payment rejected |
| Partial/full payment and reference replay | PASS; overpayment/payload mismatch/paid cancellation rejected; full settlement closes bill |
| Full-request rollback after later item trigger failure | PASS; initial header and first valid line/cache are not committed when a later line fails |
| Rejected reservation update rollback | PASS; original interval retained |
| API error responses | PASS; malformed JSON 400, validation 422, missing 404, wrong method 405, business/structural conflicts 409 |
| Unavailable database | PASS; deliberately unreachable port returns sanitized 503 (expected failure response) |
| Daily/revenue/popular item reports | PASS; seeded closed revenue remains 1,565.00 |

Expected rejection/error responses are successful negative tests, not unexpected execution failures. There were no unexpected failures in either completed integration run. A documentation patch initially failed to match a README context line; it made no partial changes, and the corrected patch was applied. No SQL/schema repair was required in Phase 3.

### Multi-connection concurrency evidence

Each race used separate API connections/threads, a held parent row lock to make the overlap observable, and release of that lock before collecting results. Both requests remained unfinished while the parent lock was held. Actual schedules/statuses are recorded in summary.json.

| Concurrent scenario | Accepted/rejected result |
|---|---|
| Overlapping reservations with different starts | Exactly one 201, one 409 |
| Two 20.00 payments against 25.00 bill | Exactly one 201, one 409; paid sum 20.00 |
| Same receipt/payment retried concurrently | One 201, one 200; exactly one payment row |
| Two new lines on same order | Both 201, distinct line numbers 1/2, total 25.00 |
| Billing versus quantity update | Billing 200; quantity update either serialized before billing (200) or rejected after billing (409); final BILLED total matches lines |

These checks demonstrate tested workflow serialization, not exhaustive proof of every concurrency schedule. Forced deadlocks, timeout/retry exhaustion and crash durability were not exercised. Bounded full-request retry code exists but those branches are not certified by these runs.

### Preservation and live HTTP

The full ordered content of all nine base tables had identical hashes before/after the final integration suite:

`d8d2909316a680f08e1697e2d4265e2a5df94376ba0a485af278af460928b157`.

Only approved new fixtures were cleaned up. No database was recreated, FK/check enforcement was never disabled, and sequence gaps do not constitute modified seeded row content.

The Flask server was started on 127.0.0.1:5000 with debug disabled. `.venv/Scripts/python.exe tests/integration/http_smoke.py` made **8 real HTTP checks**, all passed: health, customers, tables, daily sales, revenue, top items, expected missing-route 404, expected invalid-pagination 422. Recorded in docs/backend_test_results/http_smoke.json. Metadata still shows 9 tables, 11 FKs, 3 views, 7 triggers; v_order_total_audit has zero mismatches. Existing schema.sql/schema_mariadb.sql/seed.sql hashes match their pre-development values exactly. The original static checker also passed again; its historical MySQL-runtime limitation remains correct.

### Current remaining work

The Phase 2 overlap/capacity/payment gaps are now enforced **through the API** with actual transaction/row-lock tests. Administrative direct SQL can still bypass cross-row rules; preserving the schema does not create new database-level constraints. A restricted runtime account, HTTP authentication/authorization, production deployment, refund workflow, generic POST idempotency, forced failure/retry/load testing, MySQL 8/Workbench validation and final frontend/submission artifacts remain unimplemented or unverified. No account/grant/global changes were attempted. Await Phase 4 approval before frontend development.

## Phase 4: frontend implementation and executed checks

Date: 2026-10-10 (Europe/Istanbul). User approved nine frontend views using Flask templates, CSS and Vanilla JavaScript. The app factory now registers a separate UI blueprint. No existing /api endpoint, business service, database schema, view, trigger or seed file changed. No new package or system setting was required. Only the project's Flask process was restarted to load the UI routes; other XAMPP projects were untouched.

| Executed suite | Actual result | Scope and evidence |
|---|---|---|
| Existing backend integration suite | 23 passed, 0 failures/errors, 31.022 s | Real MariaDB/API regression incl. concurrency; backend_test_results/summary.json and unittest.txt |
| Frontend HTTP delivery/contract checks | 5 passed, 0 failures/errors | Root plus all nine views return HTML over real HTTP; local assets served; 36 original API contracts/source hashes preserved; frontend_test_results/http_delivery.* |
| Offline JavaScript tests | 9 passed, 0 failed | Exact money, date bounds, payload types, API errors/204, mutation retry policy, pagination; frontend_test_results/javascript_unit.txt |
| Real HTTP form-compatible API workflows | 4 passed, 0 failures/errors, 5.656 s | Customer CRUD, reservation success/overlap/capacity, trigger item totals, payment rejection/replay/closure; frontend_test_results/api_http_workflows.* |
| Existing live HTTP smoke script | 8 passed | Health, reads, reports, expected error responses; metadata 9 tables/11 FKs/3 views/7 triggers, zero total mismatches |
| JavaScript syntax checks | core.js and dashboard.js passed | Node --check; no browser execution implied |

All mutation tests created and deleted only owned temporary records under the earlier explicit fixture approval. Full content fingerprints matched before/after both regression and HTTP workflow suites. The UI's schema.sql/schema_mariadb.sql/seed.sql preservation check passed. The HTTP workflow test reuses four backend cases through an actual HTTP client; it is not four additional browser workflows. Existing backend result files now reflect the Phase 4 regression run rather than its earlier run time.

Production UI records/statistics/chart values come from the live API. Offline unit tests use API response doubles only inside tests; these are never runtime dashboard data. Source checks found no innerHTML, insertAdjacentHTML or document.write; API text is rendered through text nodes/form values. Source includes accessible labels/native dialogs, busy guards and responsive breakpoints; source presence alone does not verify browser behavior.

### Browser tests: blocked, not passed

The first browser request was declined. The owner later approved local browser access in conversation, but the tool still rejected access because a saved user permission setting blocks the URL. No workaround, alternate browser surface or indirect browser automation was attempted. Browser checks remain unexecuted; the resumed review did not retry the blocked action.

**Not executed:** desktop/tablet/mobile visual rendering, actual JavaScript startup in a browser, click/keyboard form submission, screen-reader/focus behavior, DOM XSS probe, loading/error UI under browser network interruption, screenshots and full frontend/backend browser end-to-end scenarios. CSS media queries and HTTP page delivery must not be described as passed responsive tests. The browser acceptance checklist is in docs/FRONTEND_GUIDE.md.

Phase 4 implementation is delivered with passing non-browser checks, but full browser acceptance is incomplete because of the saved access block. Other remaining limits are unchanged: no authentication/restricted runtime account/refund workflow, no MySQL 8/Workbench certification. Phase 5 technical report/presentation work has not started and needs user approval.

## Resumed Phase A/B review — 2026-10-10

The existing `frontend_test_results/final_review_checkpoint.json` was found and preserved. No schema, backend, frontend or sample record was rewritten. The current live Flask server at `http://127.0.0.1:5000/` was reused; health confirms the scoped MariaDB connection. All checks in this resumed review were database-read-only.

| Newly executed check | Actual result | Evidence / scope |
|---|---|---|
| Frontend HTTP delivery | 5 passed, zero failures/errors | `frontend_test_results/http_delivery.json`; root and nine named screens served, assets/contracts checked; not browser rendering |
| Live HTTP smoke | 8 passed | `backend_test_results/http_smoke.json`; health, reads/reports and expected API errors |
| JavaScript unit tests | 9 passed, zero failures | Offline test runner; API doubles only within tests |
| Static schema checker | Passed | 9 tables, 11 FKs, 3 views, 7 triggers; static analysis does not certify MySQL execution |
| Metadata / row preservation | Passed | `frontend_test_results/team_readiness_checkpoint.json`; 58 rows, original content hash matches, zero cached-total mismatches |
| Source preservation | Passed | Original MySQL schema, MariaDB schema and seed hashes match previous baselines |
| Repository safety | Passed focused scan | `frontend_test_results/repository_safety.json`; example environment shareable, secret/reference paths ignored, no pattern findings |
| Browser visual/forms/responsive/keyboard/screenshots | NOT RUN | Saved permission block respected; `MANUAL_FRONTEND_TESTS.md` supplies pending owner checks |

The 36 API operations were verified by source/HTTP-contract inventory, not by performing 36 mutations. Previous 23 integration and 4 HTTP workflow tests were reviewed but **not rerun**: this review does not create, update or delete restaurant records. Their earlier results remain separately documented. No database was reset, seeded or created. No other XAMPP database or system setting was changed.

### Team readiness and remaining blockers

Local Git state: unborn `master`, no commits, zero tracked/staged files and no configured remote. The owner's private GitHub repository exists according to the owner; URL, visibility, collaborators and remote history have not been verified. No staging, commit, push, branch rename or history replacement occurred.

`.gitignore` now excludes reference PDF/DOCX files, real environment files, virtual environments, common credential/key files and ignored local schema variants. The focused audit cannot detect every possible secret format and does not replace reviewing the proposed staged diff. No real environment values were included in shared reports.

New team documents: `DATABASE_SETUP.md`, `CONTRIBUTING.md`, `GITHUB_UPLOAD_CHECKLIST.md` and `MANUAL_FRONTEND_TESTS.md`. Windows MariaDB setup is based on actual recorded execution; Mac installation instructions are not runtime certification. The original MySQL schema targets `restaurant_management`, while the application/seed require `restaurant_management_db`. The health query uses the removed MySQL 8 `tx_isolation` alias. These blockers are documented without changing the working MariaDB implementation or original schemas. MySQL 8 import, account authentication, constraints/triggers and backend tests must be verified before declaring Mac support.

Outstanding: manual browser acceptance and screenshots, approved initial GitHub integration/upload after obtaining its URL, and separately reviewed MySQL compatibility work. No technical report or presentation was started.

## Role-based redesign planning — 2026-10-10

Planning branch: `feature/role-based-dashboard`, based on `14a242e`. Before branching, a remote fetch showed main aligned with origin/main and the working tree was clean. This section records a later planning stage; prior Git preparation/upload status above is historical.

Created analysis, a complete 36-operation access matrix, additive migration/data-preservation plan and Turkish UI plan in `ROLE_BASED_REDESIGN_PLAN.md`, `ROLE_ACCESS_MATRIX.md`, `ROLE_MIGRATION_PLAN.md` and `ROLE_UI_PLAN.md`. The proposed two new tables and authentication/CSRF rules are **not implemented or applied**.

Executed one offline planning consistency check: constructing the existing Flask app without issuing any database request produced exactly the same 36 method/path operations as the stored endpoint inventory; the draft access matrix contains entries 1–36. Git inspection confirmed no backend, database or test-source changes. No package installation, database connection/mutation, fixture creation, migration execution or browser test occurred. No login/RBAC security tests can be reported as passed because that implementation does not yet exist.

The existing Payments.employee_id FK already represents the receiving employee. The plan reuses it, adds account linkage and separate authenticated actor attribution, and preserves legacy payments without fabricated login actors. Current waiter/cashier service eligibility differs from the proposed common STAFF workflow and is explicitly identified for approval/testing. Original schema/seed/trigger definitions and existing records are unchanged by this documentation stage.

Implementation, live migration execution, new account provisioning and fixture tests remain behind the owner's approval gate. No feature commit/push or technical report/presentation work was performed.

## PR #1 pre-merge validation — 2026-10-12

PR head `72dc3d997c1427c06b5582c602309f6064f6415a` was tested in an ignored isolated source snapshot, without replacing the feature/role-based-dashboard worktree. MariaDB 10.4.32 was running and reachable; PR health returned HTTP 200. Separate READ COMMITTED regression passed on two live application connections. It uses engine-specific session variables selected independently of the health response. Three selection unit tests passed; a MySQL selector unit test is not MySQL live validation.

Actual executed suites: 23 backend integration tests, 4 HTTP workflows, 5 frontend HTTP checks, 8 HTTP smoke checks, 9 JavaScript units and static schema validation all passed. Only previously approved new UUID fixtures were written/cleaned. The run-start and post-run dataset hashes matched exactly. **The existing dataset contained 59 rows at run start, including 11 menu items**, unlike the historical 58-row checkpoint. The additional pre-existing menu item was retained; no historical-match claim is made. Original schema hashes, nine tables/eleven FKs/three views/seven triggers and zero total-audit differences were verified by the smoke suite.

Evidence and limitations: [PR #1 validation record](pr1_validation/README.md) and its JSON/text artifacts. The standalone isolation test exists locally at tests/integration/test_transaction_isolation.py; it has not been committed/pushed into PR #1. It should be included before closing the remote test-coverage gap. MySQL 8 live tests and browser rendering were not run. No merge, commit, push, schema reset, other-database operation or ADMIN/STAFF application-source replacement occurred. Owner merge approval remains pending.

## Role-based delivery and migration review — 2026-10-12

Approved migration 001 executed on MariaDB 10.4.32 only: 11 tables, 14 FKs,
3 views, 7 triggers. Original nine-table dataset has 59 rows (fresh seed has 58);
before/after ordered-content SHA256 is unchanged:
38019f64859c5a0339fdff7af15cacab6e6c1d8c67107399786ab6b9b2d9cadd.
Private backup remains ignored under database/local; no existing row was removed.
Evidence: role_test_results/migration.json and final_recheck.json.

Executed results: 23 backend integration cases passed; 4 isolation cases passed;
18 distinct role/security cases passed (17-case suite plus added case/expanded
case rerun); 4 authenticated HTTP workflow cases passed; 5 HTML/asset/contract
cases passed; 10 JavaScript core tests passed. Only UUID-owned temporary fixtures
were committed/cleaned. Initial HTTP contract inventory expected only two added
operations and failed once; expectation was corrected to include four auth
operations and the final five-case rerun passed. Evidence is retained under
role_test_results, backend_test_results and the test source.

Migration uses common SQL for MariaDB 10.4.32 and MySQL 8.0.16+. Shared syntax
review is not a MySQL live pass. Read-only migration status distinguishes absent,
present-needing-definition-review and partial/mismatched objects; it never resets
or silently recreates objects. See DATABASE_SETUP.md for exact execution order.

Not executed: live MySQL 8 migration/constraint/application tests; browser DOM,
visual, responsive and keyboard acceptance (local browser policy blocks access);
new authenticated interactive http_smoke CLI. No browser screenshots are claimed.
No commit, push or PR performed. Existing role work and main integration preserved.

Migration follow-up: all three read-only status/preflight/verify scripts executed
successfully on existing MariaDB after migration. CHECK enforcement=1; accounts=0,
actors=0 after test cleanup. Evidence: role_test_results/migration_readonly_review.json.
Preflight's absence expectation intentionally does not hold on this already-applied
installation; its SELECTs were tested, not permission to rerun DDL. The absent and
partial-object status branches were not live-tested by removing any objects.
The first query-runner attempt split a semicolon inside a string literal and failed
with 1064; the message was changed to avoid that runner limitation and the rerun
passed. No database object or existing data was changed by these checks.

## Employee account lifecycle — 2026-10-14

Initial account read: zero User_Accounts, so there is no existing ADMIN username
or real employee login yet. No accounts were generated automatically. The owner
must create the first ADMIN through hidden local terminal input (ACCOUNT_MANAGEMENT.md).
The database service initially refused 127.0.0.1:3306; the owner started XAMPP,
then actual database checks succeeded. Flask was restarted with current code and
serves /login on loopback port 5000.

The owner separately approved migration 002 after a private ignored project-only
backup. Only must_change_password/default FALSE and a 0/1 CHECK were added to
User_Accounts. Existing accounts were absent; original 59 rows were preserved.
Final metadata: 11 tables, 14 FKs, 3 views, 7 triggers. Status SQL ran successfully
and reports COLUMN_PRESENT: skip ALTER. Do not rerun/reset/reseed this database.

| Executed suite | Result |
|---|---|
| Account lifecycle with real MariaDB | 10/10 passed |
| New account form payloads over actual HTTP | 3/3 passed |
| Existing backend integration/concurrency | 23/23 passed |
| Role/security regression | 18/18 passed on final rerun |
| Existing real HTTP restaurant workflows | 4/4 passed |
| HTTP pages/assets/contract inventory | 5/5 passed |
| Transaction isolation selector/live MariaDB | 4/4 passed |
| Offline JavaScript helpers | 11/11 passed |

The initial role regression had one expectation failure: deactivation now revokes
session_version and returns 401, whereas the prior test expected 403 for inactive
binding. The expectation was updated to revoked-session behavior and all 18 cases
passed. The initial result is retained in account_management_test_results/role_initial_failure.*.
Expected negative constraint tests emit 1062/1452 warnings; these are deliberate
rejections, not unexpected suite failures. UUID-owned fixtures only were cleaned.
Original dataset SHA256 remained unchanged through all runs:
38019f64859c5a0339fdff7af15cacab6e6c1d8c67107399786ab6b9b2d9cadd.
Final User_Accounts and Payment_Actors both contain zero records, matching the
pre-test account/actor state. No original employee/payment history was changed.

Implemented: ADMIN employee/account creation/edit/deactivate/reset, scrypt hashes,
forced first-login/voluntary password change, session revocation on reset and
activity/job changes, backend role denial and automatic authenticated STAFF payment
employee_id (different supplied IDs rejected). Turkish employee form uses full
name, job select, username, masked temporary password and status select; no delete
button. Existing Turkish JS text encoding defects were corrected. New API routes
keep the original 36 contracts; there are 47 operations including extensions.

Not tested: live MySQL 8, browser rendering/keyboard/responsive/form clicks. Saved
browser policy remains blocked; HTTP/source tests do not certify browser UX.
No real ADMIN/password was provisioned; private user terminal input remains.
No commit, push or PR performed. Evidence: account_management_test_results,
role_test_results/migration_002.json, backend_test_results and frontend_test_results.

## Final account/team handoff review — 2026-10-14

The owner now has two real active accounts (one ADMIN, one STAFF). Safe identity
fields and employee binding were inspected; real passwords/hashes were not read,
changed or exported. Real-account password login was not exercised by the agent;
temporary UUID-owned ADMIN/STAFF accounts tested the same login code instead.

Completed suites after provisioning: 11 account lifecycle tests, 18 role/security
regressions, 23 backend integration/concurrency tests, 3 actual HTTP account form
payload tests, 4 actual HTTP restaurant workflows, 5 HTTP page/asset/contract
checks and 11 offline JavaScript tests. All passed. Username validation accepts
orhan123456789.-_ (the underscore has no literal backslash); an isolated prefixed
username using those characters was created and authenticated. No production
code bug was found in this final test run; a focused username regression was added.

Final live preservation check after these tests: current original-table dataset
contains 62 rows (the owner's additions are retained, not reset to the historical
59-row checkpoint). Before/after content SHA256 is identical:
631e245f27bdefc854efb7f59ac77773366e6f30c40d35cf69b73bd7618def7f.
Real account public fields, employee identity fields and Payment_Actors rows match
the private pre-test snapshot. Two accounts remain; all temporary accounts were
cleaned. Metadata remains 11 tables / 14 FKs / 3 views / 7 triggers, and migration
002's column is present. No DDL, real account reset or restaurant mutation was
performed in this final review. Evidence: account_management_test_results/final_preservation.json.

The final connection check initially returned 2003/WinError 10061 because the
service was off; the owner started MariaDB, then the read-only checks succeeded.
An initial preservation harness compared an empty JSON list with an empty SQL
tuple and falsely flagged the actor comparison; normalizing both to lists passed.
This was a comparison-tool issue, not changed payment data.

Migrations 001/002 and their read-only gates reviewed for sharing. Windows/MariaDB
and Mac/MySQL 8.0.16+ setup now specifies schema -> seed once -> 001 -> 002 ->
private environment/secret/account provisioning. Existing installations use only
missing approved migrations and never reseed/reset. No separate engine migration
is necessary based on syntax review; MySQL live remains NOT TESTED. Browser
visual/keyboard/form-click acceptance remains NOT TESTED due saved access policy.

Source, migrations, tests and redacted evidence are prepared on the feature branch.
No real account rows, password hashes, .env, virtual environment, private backup
or reference PDF/DOCX are included. No commit, push, merge or PR performed.

Final upload selection: 74 changed/new files staged on feature/role-based-dashboard.
The full manifest is ROLE_RELEASE_FILES.md. Repository safety scan returned no
findings, ignore checks passed, template password/secret are blank, and candidate
files contain no real owner usernames or stored password-hash literals. Scope is
source/migrations/docs/tests/redacted evidence only. Older PR1 artifacts remain
outside this selection; private local snapshots/backups and actual .env remain
ignored. Flask was initially stopped (loopback HTTP connection refused); the same
application was started without code/database changes and /login then returned
HTTP 200. No new test rerun was needed after docs-only
handoff changes; previous actual suite evidence was reviewed and a fresh live
read-only preservation comparison was performed. No commit/push/PR/merge.

## Authorized publication recheck — 2026-10-14

Fetch succeeded; feature HEAD and origin/main both started at merged PR1 commit
8a5d30d0fb336294c72581670b111430c950a495. MySQL 8 compatibility changes are retained;
no main integration conflict exists. The reviewed 74-file selection excludes real
credentials/accounts, backups and reference files; the safety scan is clean.

Fresh offline JavaScript tests passed 11/11 and isolation tests passed 4/4.
The attempted account-suite rerun did NOT complete: INSERTs into Employees remained
in server Update state and client requests failed with database error code 0.
The suite was stopped rather than reported as passed. Six UUID-owned test
connections were cancelled, but MariaDB retained them in Killed/Update state;
fixture cleanup returned lock timeout 1205. The owner was asked to restart the
service normally so only this run's temporary accounts/customers can be cleaned.
This does not erase the earlier full successful suites, but it is an unresolved
local server/recheck blocker until a clean rerun. Do not certify MySQL live or
browser acceptance, or silently treat this publication recheck as all-pass.

GitHub CLI is not authenticated. The owner explicitly selected Git transport
commit/push plus a web compare link, with PR/merge performed manually if necessary.
No automatic main merge should be claimed. Friends may fetch the feature branch
before manual merge; git pull origin main gains these changes only after merge.

## Restart recovery and successful rerun — 2026-10-14

The owner restarted XAMPP MariaDB normally. Killed test connections disappeared.
Before cleanup, real identity metadata matched the private snapshot and all
pre-existing restaurant content matched after excluding the six exact fixture
customer IDs. Cleanup used an explicit six-account ID/UUID allowlist, matching
creation timestamps in this interrupted run and customer names/emails, checked
zero order/reservation/actor references, and committed only deletion of those
six temporary accounts and six temporary customers. No prefix-wide DELETE,
real account change, schema reset or reseed was used.

After restart, fresh executed suites passed: accounts 11/11, backend 23/23,
roles 18/18, real HTTP account workflows 3/3 and restaurant workflows 4/4.
The previous local server/recheck blocker was not reproduced. Its earlier failure
remains documented; this is observed recovery, not a proven permanent root-cause
fix. No production source or database schema change was needed.

After all reruns, restaurant content SHA256 remains
631e245f27bdefc854efb7f59ac77773366e6f30c40d35cf69b73bd7618def7f;
real identity/employee/actor metadata matches the pre-test snapshot, and no test
records remain. Real password hashes were not read/exported. Evidence:
account_management_test_results/restart_cleanup.json and updated suite outputs.
MySQL 8 live and browser acceptance remain untested. The publication follow-up
contains redacted cleanup/test evidence only; PR/merge remains a manual web step.

## 2026-12-07 — Bilingual UI and expanded Gaziantep menu

- Fresh release-branch validation: 132 Python unit tests and 217 JavaScript tests passed. The translation catalog consistency check and `git diff --check` passed.
- English/Turkish UI selection includes localized categories and currency formatting. Currency selection changes formatting only; it does not convert exchange rates.
- The order composer uses compact image cards and a separate action footer. Twenty-nine attributed menu photographs are included.
- Earlier validation of this feature recorded 88 real-database read-only checks and 29 successful HTTP image/hash checks. Those checks were not repeated as part of the Git push. The shared database then contained 11 tables, 133 rows, 3 views and 14 foreign keys.
- The previously approved menu updates added 9 and then 20 products in transactions; 29 products are active and 10 historical menu rows remain unavailable. Published SQL files are blocked reference records, not deployment scripts. Publishing code does not apply database updates.
- No live data was written during release preparation. Migration 004 and unfinished itemized-payment work are excluded.
- Visual browser acceptance and real-password login were not certified by these automated checks. Live MySQL 8/macOS compatibility remains unverified.
