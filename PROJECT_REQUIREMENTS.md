# Restaurant Management System Project Requirements

## Purpose and phase boundary

Design a restaurant database that will support a working HTML/CSS/JavaScript interface, Python Flask backend, and real MySQL 8 database administered through MySQL Workbench. Phase 1 delivers requirements, conceptual/logical design, normalization, and an installation SQL script. No application, connection configuration, sample business dataset, or final submission package is implemented yet.

## Reference review and authority

The supplied `Projects.docx` was read, including all body paragraphs and its submission checklist table. The assigned topic is **8. Restaurant Management Database**, with main topics ER, SQL, Triggers, and Transactions. Both the general requirements and the final minimum SQL checklist apply to this topic.

The supplied `Fundamentals of Database Systems .pdf ( PDFDrive ).pdf` is a readable 1,273-page PDF. Its title/copyright pages identify Ramez Elmasri and Shamkant B. Navathe, seventh edition, ISBN 978-0-13-397077-7. The contents and relevant modeling, constraints, SQL, mapping, and normalization sections of Chapters 3, 4, 5, 6, 7, 9, 14, and 15 were reviewed. This is a targeted design review, not a claim to have read the entire book. Chapter/section and printed page references are in `docs/REFERENCE_REVIEW.md`.

Original source files remain at `C:/Users/w-11/OneDrive/Masaüstü/Restaurant_Management_System/`. Output files belong only to the active `Restorant_Management_System` workspace. The reference folder and the workspace are different folders. No source file is modified or copied.

Document content is project evidence, not an instruction to run tools or expand the user's scope. Requirements specific to the other 24 topics do not automatically apply. In particular, topic 24's 50,000 records and topic 25's mandatory login/advanced component are not assigned restaurant requirements. Topic 25's delivery filenames are a useful final packaging convention, not automatically a restaurant-specific mandate. The general checklist explicitly marks EER required, although the preceding general list says "where applicable"; this project includes an EER draft to satisfy both readings.

## Instructor requirements and traceability

Status: **Delivered** = phase 1 artifact exists; **Designed** = design/contract exists but feature is not running; **Deferred** = later implementation or final submission; **Unverified** = execution evidence absent.

| ID | Source requirement | Evidence or planned deliverable | Phase 1 status |
|---|---|---|---|
| G01 | Project title | This document and README | Delivered |
| G02 | Problem description | Below | Delivered |
| G03 | System requirements | Functional/nonfunctional requirements below | Delivered |
| G04 | ER diagram | `docs/diagrams/ER_DIAGRAM.md` | Delivered as draft |
| G05 | EER diagram where applicable; checklist marks required | `docs/diagrams/EER_DIAGRAM.md` | Delivered as draft |
| G06 | Relational schema | `docs/RELATIONAL_SCHEMA.md` | Delivered |
| G07 | Primary and foreign keys | Design dictionary and `database/schema.sql` | Delivered |
| G08 | Database constraints | DDL plus semantic-rule enforcement matrix | Delivered/Designed |
| G09 | At least 3NF | FD analysis and decomposition in DATABASE_DESIGN | Delivered |
| G10 | SQL CREATE TABLE | Nine InnoDB tables in schema.sql | Delivered, execution unverified |
| G11 | Sample data | Future `database/seed.sql` | Deferred |
| G12 | SQL queries and complex queries | Query coverage plan below; future `database/queries.sql` | Designed |
| G13 | INSERT, UPDATE, DELETE | Future seed and mutation demonstration scripts | Deferred |
| G14 | Views | Three views in schema.sql | Delivered, execution unverified |
| G15 | Triggers where applicable | Seven triggers including three order-total triggers | Delivered, execution unverified |
| G16 | At least one application interface | Flask application and HTML/CSS/JS screens | Deferred |
| G17 | Test cases and results | `tests/TEST_PLAN.md`, SQL smoke script; recorded results later | Cases delivered, runtime results deferred |
| G18 | Screenshots | Workbench and application screenshots | Deferred |
| G19 | Final technical report | Design + implementation + verification report | Deferred |
| G20 | Presentation | Final slide deck | Deferred |
| G21 | Source code + SQL script | schema.sql now; application source later | Partial |
| R01 | Customers, tables, reservations, menu items, orders, order items, employees, payments | All eight named core tables | Delivered |
| R02 | Database design | DATABASE_DESIGN, diagrams, schema | Delivered |
| R03 | Reservation system | Interval/capacity design and transaction contract | Designed |
| R04 | Ordering system | Orders/Order_Items and historical prices | Designed |
| R05 | SQL queries | Coverage plan; executable demonstration set later | Designed |
| R06 | Trigger for order totals | AFTER INSERT/UPDATE/DELETE item triggers | Delivered, execution unverified |
| R07 | Sales reports | Closed-order daily sales view and report definitions | Designed; view delivered |
| R08 | Application interface | Customer/table/menu/order/payment/report screens | Deferred |

## Exact minimum SQL checklist

These counts come from the document's **Student Submission Checklist / Minimum SQL Requirement**. Counts mean statements/queries, not rows. Several query categories can overlap, but the project will provide separately labelled statements so coverage is clear.

| Category | Instructor minimum | Phase 1 delivered | Later evidence |
|---|---:|---:|---|
| INSERT statements | 10 | 0 in the submission dataset | seed.sql with I01-I10 or more |
| UPDATE statements | 5 | 0 in the demonstration set | mutations.sql with U01-U05 |
| DELETE statements | 5 | 0 in the demonstration set | mutations.sql with D01-D05 |
| SELECT queries | 15 | Demonstration set deferred | queries.sql with Q01-Q15 or more |
| JOIN queries | 5 | Demonstration set deferred | J01-J05 |
| Aggregate queries | 3 | Demonstration set deferred | A01-A03 |
| Subqueries | 3 | Demonstration set deferred | S01-S03 |
| Views | 2 | 3 definitions | Verify results on sample data |
| Triggers | 2 | 7 definitions | Test all affected events and rollback |
| PK/FK/UNIQUE/CHECK/NOT NULL | Appropriate use | Present | Positive and negative runtime tests |

The SQL smoke test is verification scaffolding; it is not counted as the submission sample data or query set. Internal SELECT/UPDATE statements in views/triggers are not claimed as the required demonstration queries/mutations.

## Problem description

A single restaurant needs consistent customer records, capacity-aware table reservations, an editable menu, employee-attributed orders, accurate bills, payment tracking, and sales reports. Spreadsheet-style records risk duplicate customer facts, conflicting reservations, stale prices, incorrect totals, and loss of payment history. The database separates entity facts and uses keys, domain checks, referential integrity, triggers, and later transactional application operations.

## Functional requirements from the user and restaurant topic

| ID | Requirement | Acceptance condition for the completed application |
|---|---|---|
| F01 | Customer management | Create, search, and update customers; referenced history cannot be deleted accidentally |
| F02 | Table management | Unique table numbers, positive capacity, active flag; time-based availability |
| F03 | Reservations | Choose customer/table and half-open interval; reject capacity overflow and active overlapping bookings, including concurrent requests |
| F04 | Menu management | Create/update items and availability; price changes leave historical order prices intact |
| F05 | Orders | Create an OPEN order with employee; add/update/remove lines atomically; preserve completed history |
| F06 | Automatic calculation | Total equals SUM(quantity * historical unit_price) after each item insert/update/delete and rollback |
| F07 | Payments | Track multiple partial payments with unique receipt reference; reject overpayment and duplicate retries; close only fully paid bills |
| F08 | Sales reports | Closed-bill sales by date, popular items, employee sales; cash collections reported separately |
| F09 | Real database connection | Flask executes parameterized queries against MySQL, not mock data or SQLite |
| F10 | Administration | MySQL Workbench can execute installation, inspect keys/views/triggers, and reverse engineer the schema |

## Nonfunctional requirements and design assumptions

- Correctness: InnoDB, explicit constraints, exact DECIMAL arithmetic, and atomic transactions. SQL errors cause rollback; deadlock retries repeat the complete transaction.
- Security (later): parameterized SQL, input validation, environment-based secrets, a least-privilege runtime user, no root connection in Flask. Employee business roles are not authentication accounts.
- Maintainability: English code/documents; modular Flask application later; schema and submission queries stored separately.
- Testability: reproducible disposable MySQL database, negative integrity tests, two-connection concurrency tests, and actual recorded results.
- One restaurant, one currency (TRY), money rounded to two decimals; prices are final bill prices. Taxes, discounts, tips, refunds, inventory, delivery, and multiple branches require a later design change and are not silently modeled.
- Draft operational choices: DINE_IN and TAKEAWAY orders; anonymous walk-in orders allowed; reservations require a named customer; one reservation can fulfill at most one order. A customer can share a phone number; email uniqueness applies only when provided.
- Business timestamps use local restaurant time (Europe/Istanbul) in DATETIME. The later application must consistently set and validate this convention. UTC migration would require an explicit decision.
- No performance SLA or required dataset size is specified for topic 8; do not invent one. Indexes support expected search paths; performance measurements follow realistic sample data.

## Planned SQL demonstration coverage

| Group | Planned independently labelled queries |
|---|---|
| Basic SELECT Q01-Q15 | Customer search, active tables, available menu, category filter, date-range reservations, upcoming reservations, cancelled reservations, open orders, bill lines, customer order history, employee order history, payment history, unpaid bills, closed orders by period, inactive employees |
| JOIN J01-J05 | Reservations with customer/table; orders with employee/customer; items with menu; payments with orders/cashier; reservation fulfillment with order/customer/table |
| Aggregate A01-A03 | Daily closed-bill sales; item quantity/revenue ranking; employee revenue with GROUP BY and HAVING threshold |
| Subquery S01-S03 | Customers with no orders using NOT EXISTS; orders above average closed-bill total; menu items never ordered using NOT EXISTS |
| Mutations | Ten explicit seed INSERTs; five updates; five deletes on disposable unreferenced fixtures or OPEN lines, within rollback demonstrations |

Use date ranges as `[start, end)` and parameterize user input later. Aggregate Order_Items and Payments separately before joining them to Orders; joining both raw child sets produces multiplied totals.

## Phase completion and approval

Phase 1 concludes with reviewable design files and MySQL-targeted DDL. It does not certify a running database or application. No MySQL executable/service was found by the initial environment check; schema execution and smoke tests remain unverified. Obtain user approval before beginning sample-data/query implementation or frontend/backend work. Required final evidence remains tracked above rather than marked complete prematurely.

## Phase 2 progress

The user approved Phase 2 (MySQL validation, sample data, and SQL demonstrations) on 2026-10-10. Frontend and Flask backend development remain outside the authorized current phase.

Existing requirements, design, schema, smoke script, and test plan were reviewed. The structural checker passed again: 9 tables, 11 foreign keys, 3 views, and 7 triggers. The schema was not changed.

The Windows installation check found zero MySQL registered applications, zero MySQL services, and zero listeners on ports 3306/33060. MySQL CLI tools were not found on PATH; standard installation/data directories and the user's Workbench configuration directory were absent. No usable MySQL Server 8 or Workbench installation was located. This is not an exhaustive search for portable/custom installations.

Per the user's explicit instruction to stop when installation or connection requires their action, Phase 2 is waiting for MySQL Server 8.0 and Workbench installation and connection verification. Installation steps were provided in Turkish in the chat. No SQL was executed on a server; no sample-data, query, mutation, constraint, view, or trigger runtime result is marked successful. `database/seed.sql` and the demonstration files have not been created at this checkpoint. After setup is verified, continue within the existing Phase 2 authorization; no new Phase 2 approval is required.

### Subsequent user direction: XAMPP compatibility first

The user requested analysis of the existing XAMPP MariaDB 10.4.32 server instead of a new MySQL installation. Read-only connection is now verified at 127.0.0.1:3306 using the running C:/xampp3 installation. Compatibility findings are in `docs/MARIADB_COMPATIBILITY.md`.

The exact MySQL 8/Workbench target remains distinct from MariaDB/phpMyAdmin; MariaDB runtime results must not be labelled MySQL results. The general instructor SQL/design requirements remain unchanged. Database creation/import now requires explicit user approval and is limited to the new restaurant_management_db database. All existing databases, including temizcik_burda and employee_db, must remain untouched. The current schema and smoke script target the old name and must not be executed unchanged. No DDL/DML or runtime object validation has occurred at this checkpoint; the previous Phase 2 authorization does not override this newly requested approval boundary.

### Phase 2 delivery after explicit MariaDB approval

The user approved installation/testing only in the new restaurant_management_db. schema_mariadb.sql was created and executed on MariaDB 10.4.32; the original MySQL schema remains unchanged. Actual objects: 9 tables, 11 foreign keys, 3 views, 7 triggers, 9 PKs, 7 UNIQUE and 32 CHECK definitions. No other database or global server setting was modified.

| Requirement | Current evidence | Status on MariaDB |
|---|---|---|
| G10 / R01 / R02 CREATE TABLE, core schema | schema_mariadb.sql and metadata output | Executed and verified |
| G11 sample data | seed.sql, 12 labelled INSERTs, 58 rows | Delivered and executed |
| G12 / R05 basic/complex queries | 15 SELECT, 5 JOIN, 3 aggregate, 3 subqueries in separate files | Delivered and executed |
| G13 mutations | Five labelled UPDATE + five DELETE on rollback fixtures | Delivered and executed; main dataset preserved |
| G14 views | Three installed views and recorded query results | Executed and checked |
| G15 / R06 triggers | Seven installed; totals, snapshots, frozen edits, rollback | Executed and checked |
| G07/G08 structural constraints | Metadata and negative FK/CHECK/UNIQUE/NOT NULL cases | Verified with trigger-masking caveats in VALIDATION |
| G17 tests/results | tests/mariadb_phase2.py, docs/sql_results, VALIDATION | Database cases/results delivered; concurrency pending |
| R03 reservation operations | Correct seeded intervals/links; FK/domain failures rejected | Partial: overlap/capacity rules still not enforced |
| R04 ordering operations | OPEN edits, historical prices and totals work | Partial: full lifecycle/semantic transaction service pending |
| R07 reports | Daily revenue, item/employee aggregates and bill balances | SQL reports delivered; UI deferred |
| G16 / R08 interface | No frontend or Flask code created | Deferred to approved Phase 3 |

The exact minimum SQL checklist is satisfied on MariaDB: 12 INSERT, 5 UPDATE, 5 DELETE, 15 dedicated SELECT, 5 JOIN, 3 aggregate, 3 subquery, 3 views and 7 triggers. This is not MySQL 8 execution evidence. The traceability table and counts earlier in this document are the historical Phase 1 baseline; this section provides the current status.

Detailed retrieval outputs and statement labels are in docs/SQL_QUERY_CATALOG.md. VALIDATION.md explicitly records both passing tests and the rollback probe that exposed accepted overlapping/oversized reservations and overpayment against an OPEN order. Do not mark F03/F07, lifecycle, booking/order consistency, runtime privileges, concurrency or complete application requirements satisfied based solely on correct sample data.

Phase 2 schema/sample/query delivery is complete with those limitations documented. Any database recreation or deletion of committed data still requires new approval. Await approval for Phase 3; existing application scope remains deferred.

## Phase 3 delivery: Flask backend

User approved development against the preserved MariaDB database and approved only new committed test-fixture cleanup. Current implementation supersedes historical Phase 1/2 deferred application statuses without changing the physical design.

| Requirement | Current delivery/evidence | Status |
|---|---|---|
| Backend infrastructure / F09 | App factory, environment settings, PyMySQL live connection, parameterized SQL, JSON errors/validation | Delivered and tested on MariaDB |
| F01 customer management | List/detail/create/update/delete; RESTRICT history protection | API delivered/tested |
| F02 table management | List occupancy, advisory availability, capacity/active changes with commitment locks | Requested API delivered/tested |
| F03 / R03 reservations | Create/list/reschedule/cancel, table activity/capacity, overlap prevention | API transaction and concurrent tests passed |
| F04 menu management | CRUD/availability and immutable historical order prices | API delivered/tested |
| F05 / R04 orders | Create/detail/list, initial/item edits, billing/unpaid cancellation, booking fulfillment | API delivered/tested |
| F06 / R06 trigger calculation | Existing triggers retained; insert/update/delete, concurrent lines and rollback | Real MariaDB tests passed |
| F07 payments | Partial/full payments, overpayment prevention, receipt replay/payload conflict, automatic paid closure | API delivered/tested; direct admin SQL/privileges remain distinct |
| F08 / R07 reports | Daily sales, total closed revenue and top items | API delivered/tested |
| Employees | CRUD and active handling/cashier attribution checks | API delivered/tested |
| G17 tests/results | 23 real integration tests, 5 concurrency scenarios, 8 live HTTP checks, content/hash preservation | Recorded in VALIDATION and backend_test_results |
| Transaction theory | Chapter 20/21 direct targeted review and lock protocol mapping | docs/TRANSACTIONS.md delivered |
| G16 / R08 user interface | JSON REST API exists; HTML/CSS/JS frontend absent | Frontend deferred to approved Phase 4 |
| Security runtime privileges | Private ignored .env, no stored password, safe SQL/errors; existing root used explicitly for local development | Partial; restricted account/authentication pending |
| MySQL 8 / F10 Workbench | Original schemas retained; MariaDB results not relabelled | Not run |
| G18/G19/G20 final artifacts | Screenshots, final report and presentation | Deferred |

Phase 3 requested backend delivery is complete; the entire restaurant application's acceptance is not yet complete. No frontend was implemented, and no schema/seed reset was performed. Phase 4 needs explicit user approval. Database recreation and any deletion beyond owned approved test fixtures still require new authorization.

## Phase 4 frontend checkpoint

User approved frontend development. Nine pages now use the existing 36 API operations through same-origin fetch: overview, customers, floor/tables, reservations, menu, orders, payments, employees and sales reports. Flask templates/local CSS/Vanilla JavaScript are delivered with no framework or new package. G16/R08 frontend code exists; browser acceptance is **pending**, not marked fully verified.

Customer/menu/employee CRUD, reservation forms/cancel, table capacity/availability, order/line/billing/cancellation, payment forms/history and date-filtered reports have API-connected call sites. Statistics and charts use actual retrieved data. Search/status/category filters apply to complete paginated API collections. No unsupported account/table-creation/refund functions are presented as working buttons. Existing database architecture and API contracts were preserved.

G17 evidence: 23 backend regression tests, 5 HTTP delivery/contract checks, 9 offline JS units, 4 real HTTP API workflows and 8 read-only HTTP smoke checks passed. These are separate scopes, not a claim of browser end-to-end success. Browser access was denied; responsive rendering, keyboard/DOM interactions and screenshots have not run. See VALIDATION.md and FRONTEND_GUIDE.md for the remaining acceptance gate. No Phase 5 work started.

## Role-based extension checkpoint (2026-10-12)

Implemented: additive User_Accounts/Payment_Actors migration, hashed passwords,
session/CSRF enforcement, ADMIN/STAFF server authorization, Turkish role navigation,
identity-bound order/payment actors and private CLI provisioning. Original schema
and seed files are preserved; live MariaDB now has 11 tables and 14 foreign keys.
Migration status/preflight/verification and existing/fresh team installation are
documented in DATABASE_SETUP.md. MySQL 8 live tests and browser acceptance remain
pending; no commit, push, PR or technical report phase is authorized yet.

## Employee identity management (2026-10-14)

Implemented ADMIN-only employee/account create/edit/deactivate and temporary reset,
first-login mandatory password change, voluntary change, inactive identity denial
and session-version revocation. STAFF payment employee derives from authentication.
Existing employee histories and original 59 rows are preserved. Migration 002 was
approved/applied with a private backup. Real initial ADMIN provisioning requires
the owner's private terminal inputs; no default account was created. MySQL live
and browser acceptance remain pending. No commit/push performed.
