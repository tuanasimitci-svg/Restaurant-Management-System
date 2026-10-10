# Phase 2 SQL Demonstrations and Results

All executed examples target **restaurant_management_db on MariaDB 10.4.32**. They are not MySQL 8 validation. The instructor's counts refer to separately labelled statements, not rows. Only seed.sql commits the synthetic main dataset; update/delete examples create isolated fixtures and roll back.

| Requirement | Minimum | Delivered and executed | File |
|---|---:|---:|---|
| INSERT | 10 | 12 labelled I01-I12 | database/seed.sql |
| UPDATE | 5 | 5 labelled U01-U05 | database/queries/update_examples.sql |
| DELETE | 5 | 5 labelled D01-D05 | database/queries/delete_examples.sql |
| SELECT | 15 | 15 labelled Q01-Q15 | database/queries/select_queries.sql |
| JOIN | 5 | 5 labelled J01-J05 | database/queries/join_queries.sql |
| Aggregate | 3 | 3 labelled A01-A03, including HAVING | database/queries/aggregate_queries.sql |
| Subquery | 3 | 3 labelled S01-S03 | database/queries/subqueries.sql |
| Views | 2 | 3 created and queried | database/schema_mariadb.sql; queries/view_queries.sql |
| Triggers | 2 | 7 created; initialization, capture, rejection and delta events tested | schema_mariadb.sql; tests/sql/schema_smoke_mariadb.sql |

There are 26 independently labelled retrieval examples across Q/J/A/S plus three view retrievals. JOIN and aggregate/subquery examples also contain SELECT, but the dedicated fifteen SELECT demonstrations already satisfy that minimum without overlap counting. The extra lifecycle UPDATE statements in seed.sql are not needed for the five independent update demonstrations.

## Synthetic dataset

| Relation | Rows |
|---|---:|
| Customers | 6 |
| Restaurant_Tables | 5 |
| Employees | 6 |
| Menu_Items | 10 |
| Reservations | 6 |
| Orders | 6 |
| Order_Items | 12 |
| Payments | 5 |
| Reservation_Orders | 2 |
| Total | 58 |

IDs 1001 onward identify the committed demonstration dataset. Phone numbers, names, email addresses and receipt references are synthetic; example.test is reserved for examples. Fixed business dates make expected reports reproducible. There are closed, billed, open and cancelled orders; partial/split payments; anonymous dining; takeaway; cancelled/no-show/completed/seated/confirmed bookings; back-to-back bookings; inactive staff/table; and an unavailable unsold menu item.

## Verified output examples

- Q01 returns Deniz Yilmaz; Q02 returns tables 1-4; Q03 returns 9 available menu items; Q04 returns 3 available-priced main dishes in the selected range.
- Q05 returns 3 bookings on 2026-10-11; Q06 returns 2 confirmed future bookings; Q07 returns cancelled booking 1004; Q08 returns OPEN order 1004 for 180.00.
- Q09 shows order 1001's three lines (640.00 + 90.00 + 110.00 = 840.00); Q10 returns customer 1001's closed order; Q11 returns four orders handled by EMP-W01.
- Q12 returns the 400.00 and 440.00 split receipts; Q13 returns BILLED order 1003 with 490.00 due; Q14 returns two closed orders on 2026-10-10; Q15 returns inactive EMP-K02.
- J01 returns six customer/table bookings; J02 preserves all six orders including the anonymous one; J03 returns twelve readable bill lines; J04 returns five receipts; J05 returns two matching fulfillment links.
- A01 reports 840.00 on 2026-10-09 and 725.00 on 2026-10-10 (three closed orders, total 1,565.00).
- A02 reports Grilled Kebab as the highest-revenue item (3 sold portions, 960.00); totals use historical line prices and CLOSED orders.
- A03 returns EMP-W01 (2 closed orders, 1,200.00), using HAVING revenue >= 500.
- S01 returns Selin Celik with no orders; S02 returns order 1001 above the closed-bill average; S03 returns unsold SPECIAL-01.
- All six order caches match recomputed totals; the view audit difference query returns no rows.
- U01-U05 and D01-D05 each return PASS; full dataset fingerprints before/after the demonstrations are identical.

Raw executable input snapshots, outputs and machine-readable summaries are in docs/sql_results. The runner checks exit codes and expected error numbers; query outputs above were also inspected against the designed dataset. It does not imply all future operational inputs or concurrency scenarios were tested.

## Safe execution order

The initial schema and seed are already installed. **Do not rerun them to reset the database.** Query scripts are read-only. Fixture update/delete examples roll back, but reserve table_number 60000 for temporary tests; if that number is in use later, stop rather than remove its row. The test runner never resets/commits a database. No passwords are present in scripts or logs.

Original schema.sql and tests/sql/schema_smoke.sql remain MySQL-targeted archival artifacts and name the older restaurant_management database. They were not executed on this server. Use only the MariaDB variants and phase 2 scripts for this authorized database.

## Known limits

The successful seed integrity assertions prove this dataset is consistent; they do not prove the database rejects every inconsistent business operation. The rollback-only semantic probe demonstrates that overlapping/oversized reservations and an overpayment on an OPEN order are accepted by the initial DDL. These remain business-rule failures requiring the transaction layer described in DATABASE_DESIGN.md. Concurrency, privileges, authentication, gateway behavior and MySQL 8 execution remain unverified.
