# MariaDB 10.4.32 Compatibility Review

Date: 2026-10-10, Europe/Istanbul. Scope: read-only connection and static compatibility analysis. No database or database object was created, altered, populated, or deleted. The existing MySQL schema was not changed.

## Observed server

The running Apache and database processes use `C:/xampp3/`, rather than the standard `C:/xampp/` directory checked previously. The earlier environment inventory did not establish the absence of a custom XAMPP installation.

Connection succeeded through `C:/xampp3/mysql/bin/mysql.exe` over TCP to 127.0.0.1:3306 without selecting an application database. Only SELECT and SHOW metadata statements were executed.

| Observation | Actual result |
|---|---|
| VERSION() | 10.4.32-MariaDB |
| CURRENT_USER() | root@localhost |
| Server port | 3306 |
| Session foreign_key_checks | 1 |
| Session check_constraint_checks | 1 |
| Session sql_mode | NO_ZERO_IN_DATE,NO_ZERO_DATE,NO_ENGINE_SUBSTITUTION |
| SHOW COLLATION for utf8mb4_0900_ai_ci | No row; unavailable on this server |
| SHOW COLLATION for utf8mb4_unicode_ci | Available, utf8mb4, ID 224 |
| Metadata lookup for restaurant_management_db | No row; database does not exist |

Existing business database contents, account/password tables, and phpMyAdmin configuration were not inspected. No operations targeted `temizcik_burda`, `employee_db`, or any other existing application database.

## Required adaptations before importing

| Location in current file | Finding | Proposed change after approval |
|---|---|---|
| schema.sql database creation / USE | Targets restaurant_management, outside the user's newly specified database scope | Target only restaurant_management_db; fail if it already exists rather than implicitly adopting existing data |
| schema.sql database collation | utf8mb4_0900_ai_ci is unavailable on the actual 10.4.32 server | Use the observed available utf8mb4_unicode_ci for the MariaDB variant |
| bi_order_items_validate | MySQL's FOR SHARE locking-read syntax is not the MariaDB 10.4 syntax | Replace with LOCK IN SHARE MODE; retain explicit transaction boundaries |
| tests/sql/schema_smoke.sql | USE restaurant_management targets the old database name | Prepare a MariaDB test variant targeting only restaurant_management_db |

Collation is not just spelling: utf8mb4_unicode_ci and MySQL 8's utf8mb4_0900_ai_ci differ in Unicode weights and padding/comparison behavior. Verify email, item/employee codes, and receipt-reference uniqueness, including case/accent/trailing-space examples. Do not claim identical string semantics.

The observed current session does not enable STRICT_TRANS_TABLES or ONLY_FULL_GROUP_BY. The schema's proposed session sql_mode list is supported by MariaDB, but it has not been applied. After approval, set it only for the project's installation/test connection; do not change global server configuration or other applications' sessions. Preserve foreign_key_checks=1 and check_constraint_checks=1.

## Object-by-object assessment

The existing structural checker passed: 9 InnoDB table definitions, 11 type-compatible FKs in creation order, 3 view definitions, and 7 trigger definitions. This is not MariaDB installation/runtime evidence.

| Table | Static assessment on MariaDB 10.4 |
|---|---|
| Customers | Types, AUTO_INCREMENT, PK, nullable UNIQUE email, NOT NULL and CHECK supported |
| Restaurant_Tables | Types, unique number, capacity/boolean CHECKs supported |
| Employees | Types, code/email uniqueness, role/nonblank/boolean checks supported |
| Menu_Items | Types, DECIMAL price, availability/category/name checks supported |
| Reservations | DATETIME interval, two explicit FKs, RESTRICT, domain checks and indexes supported |
| Orders | Three explicit FKs, conditional table/type checks, DECIMAL cache and timestamp/status checks supported |
| Order_Items | Composite PK, two explicit FKs, quantity/price checks supported; insert behavior still needs adapted trigger testing |
| Payments | Two explicit FKs, unique reference, amount/method checks supported |
| Reservation_Orders | PK, UNIQUE NOT NULL alternate key, two explicit FKs supported |

All 11 FKs use full `CONSTRAINT ... FOREIGN KEY ... REFERENCES ...` syntax with matching BIGINT UNSIGNED keys and RESTRICT. No shorthand REFERENCES-only declaration or cascading trigger assumption is used. The specified CHAR_LENGTH, TRIM, IN, comparisons, BOOLEAN, and DATETIME defaults are supported constructs. Actual FK/CHECK/UNIQUE/NOT NULL rejection tests remain not run.

| View | Assessment |
|---|---|
| v_order_balances | Statically compatible; FROM-derived tables are supported since MariaDB 10.2.1 |
| v_daily_sales | GROUP BY DATE(closed_at), COUNT, SUM and SQL SECURITY INVOKER are statically compatible |
| v_order_total_audit | Statically compatible; FROM-derived tables are supported since MariaDB 10.2.1 |

Keep all three existing view definitions, including their independent derived-table sums. Joining raw Order_Items and Payments would multiply amounts. No helper view or correlated-subquery rewrite is required. Query performance will be measured after data exists.

The general CREATE VIEW documentation still lists an old FROM-subquery restriction. Version-specific official issue MDEV-3944 records its removal in 10.2.1, and the MariaDB 10.4 view implementation no longer contains that rejection. The initial assessment based on the general page was corrected before final delivery; no view files or database objects were changed.

| Trigger | Assessment |
|---|---|
| bi_orders_initialize_total | BEFORE INSERT, SET NEW.total_amount supported |
| bi_order_items_validate | Change FOR SHARE to LOCK IN SHARE MODE; DECLARE, SELECT INTO, FOR UPDATE and SIGNAL otherwise supported |
| bu_order_items_validate | OLD/NEW comparisons, SIGNAL and order locking statically supported |
| bd_order_items_validate | BEFORE DELETE, OLD values and order locking statically supported |
| ai_order_items_total | AFTER INSERT and atomic DECIMAL increment supported |
| au_order_items_total | AFTER UPDATE and old/new delta supported |
| ad_order_items_total | AFTER DELETE and decrement supported |

All seven are row triggers on base tables. No duplicate same-event timing is required. DELIMITER is a client directive rather than server SQL; use a suitable import client/parser and verify compound trigger bodies after import. Trigger totals, rollback, frozen-order checks, menu price snapshots, and concurrent locks have not been exercised.

## Effect on the course requirements

ER/EER, relational mapping, functional dependencies, 1NF/2NF/3NF, keys, and the core schema design are DBMS-independent. The instructor's minimum INSERT/UPDATE/DELETE/SELECT/JOIN/aggregate/subquery/view/trigger requirements can be implemented in MariaDB with the adaptations above. No numerical minimum needs to change.

The selected original technology target is MySQL 8 with Workbench. MariaDB execution cannot be reported as MySQL 8 validation. phpMyAdmin is an administration client for this server; it is not MySQL Workbench. If the instructor requires that exact product/version or Workbench evidence, MariaDB-only testing does not satisfy that requirement. The instructor document does not establish that MariaDB is approved as a replacement. Record the actual engine and retain the MySQL-targeted schema for possible later validation.

Other product differences include JSON representation, authentication/privilege features, optimizer/EXPLAIN behavior, and defaults. The present schema has no JSON columns, account DDL, or product-specific query-plan assertions, so those do not currently require table redesign. Later Flask driver selection and credentials must be validated against the actual server rather than assumed from a successful MySQL example.

Reservation overlap, payment bounds, valid lifecycle transitions, and booking/order match contracts remain separate pending semantic rules. Switching engines neither implements them nor removes their need for concurrency tests.

## Proposed approved execution scope

After explicit user approval only:

1. Keep the original MySQL-targeted schema unchanged and prepare `database/schema_mariadb.sql` with the localized adaptations above.
2. Recheck that restaurant_management_db is absent. If it exists, stop and report rather than drop, replace, or silently reuse it.
3. Create only restaurant_management_db, import adapted objects into it, and validate all object counts.
4. Prepare/run seed and query examples plus isolated rollback-based mutation/constraint tests only inside that database. Never run the current original script or smoke script unchanged, because their USE statements name a different database.
5. Record actual MariaDB results as MariaDB results. Do not claim MySQL 8 success. Make no global configuration/account changes and never disable integrity checks.

Historical review status: connection verified and analysis complete; execution was awaiting approval at that checkpoint.

## Approved Phase 2 execution

The user subsequently approved creation of restaurant_management_db. The MariaDB variant was imported successfully into that new database and its 9 tables, 11 foreign keys, 3 views, and 7 triggers were verified on MariaDB 10.4.32. Sample data and SQL examples were executed. The original MySQL schema was preserved. See [VALIDATION.md](VALIDATION.md) for actual results, corrected test-fixture failures, and business rules that remain unenforced. MySQL 8 execution remains unverified.

## Primary documentation

- [MariaDB CREATE VIEW](https://mariadb.com/docs/server/server-usage/views/create-view): SQL SECURITY syntax; its historical FROM-subquery restriction must be checked against the version-specific record below.
- [MDEV-3944: Allow derived tables in VIEWS](https://jira.mariadb.org/browse/MDEV-3944): fixed in MariaDB 10.2.1, so the existing derived-table view definitions are not a 10.4 incompatibility.
- [MariaDB LOCK IN SHARE MODE](https://mariadb.com/docs/server/reference/sql-statements/data-manipulation/selecting-data/lock-in-share-mode): shared locking-read syntax and transaction behavior.
- [MariaDB constraints](https://mariadb.com/docs/server/reference/sql-statements/data-definition/constraint): PK/FK/UNIQUE/CHECK constructs and enforcement controls.
- [MariaDB trigger overview](https://mariadb.com/docs/server/server-usage/triggers-events/triggers/trigger-overview): row events, compound statements and client delimiters.
- [MariaDB SQL_MODE](https://mariadb.com/docs/server/server-management/variables-and-modes/sql_mode): session/global modes and strict/grouping behavior.
- [MariaDB 10.4 versus MySQL 8.0](https://mariadb.com/docs/release-notes/community-server/about/compatibility-and-differences/incompatibilities-and-feature-differences-between-mariadb-and-mysql-unmaint/incompatibilities-and-feature-differences-between-mariadb-10-4-and-mysql-8): product differences.
