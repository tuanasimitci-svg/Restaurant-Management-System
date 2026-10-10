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
