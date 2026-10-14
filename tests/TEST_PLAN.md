# Database Verification Plan

## Current result

Phase 1 has static design checks and a prepared SQL smoke script. MySQL execution has not occurred: no mysql/mysqld/docker command, MySQL service, or standard Program Files MySQL installation was detected during the initial environment check. This does not prove MySQL is absent everywhere; it means a usable test server was not located. Do not mark runtime cases passed from inspection.

`python tests/static_schema_check.py` checks expected table/column presence, PK/FK references, constraint-name uniqueness, FK creation ordering/type compatibility, diagram coverage, and expected views/triggers. It is a focused structural check, not a MySQL parser or server substitute. Actual static output is recorded in `docs/VALIDATION.md`.

## Running the smoke script later

1. Install schema.sql in a new disposable MySQL 8.0.16+ database using Workbench; execute the whole file and stop on the first error.
2. In the same connection, execute `tests/sql/schema_smoke.sql`. Each labelled result must be PASS. It ends with ROLLBACK so business fixture rows are not retained; AUTO_INCREMENT gaps are normal. It creates no routines or permanent objects.
3. On error, explicitly execute ROLLBACK in that same connection. Do not continue to the final statements and interpret partial output as success.
4. Record version, SQL mode, output, and screenshots. This fixture is not the instructor sample dataset.

## Cases and expected results

| ID | Case | Expected result | Phase 1 runtime status |
|---|---|---|---|
| T01 | Install all DDL on empty schema | 9 tables, 3 views, 7 triggers; no SQL errors | Not run |
| T02 | Insert line with quantity 2 at price 12.50 | Price snapshot 12.50, total 25.00 | Not run; smoke |
| T03 | Menu price changes to 20.00 | Earlier line stays 12.50; new line uses 20.00 | Not run; smoke |
| T04 | Update first line quantity to 3 | Total becomes 57.50 with two lines | Not run; smoke |
| T05 | Delete second line | Total becomes 37.50 | Not run; smoke |
| T06 | Roll back multi-line operation | Both item facts and total restored | Not run; smoke uses savepoint |
| T07 | Payments on frozen 57.50 bill: 10.00 then 47.50 | Balances 47.50 then 0.00; no line/payment multiplication | Not run; smoke |
| T08 | Close fully paid order | One closed order in applicable daily sales group | Not run; smoke |
| T09 | Total reconciliation | Fixture stored_total = computed_total; difference 0 | Not run; smoke |
| T10 | Two NULL customer emails; duplicate non-NULL email | NULLs allowed, duplicate non-NULL rejected | Not run |
| T11 | Duplicate table number / item code / employee code / payment reference | UNIQUE rejection | Not run |
| T12 | Orphan FK for reservation/order/item/payment/link | FK rejection | Not run |
| T13 | Quantity 0; price <=0; amount <=0; capacity 0; blank mandatory names | CHECK rejection | Not run |
| T14 | Reservation ends_at <= starts_at | CHECK rejection | Not run |
| T15 | Invalid status/method/role/type or boolean 2 | CHECK rejection | Not run |
| T16 | DINE_IN with no table; TAKEAWAY with table | CHECK rejection | Not run |
| T17 | CLOSED without valid closed_at; OPEN with closed_at | CHECK rejection | Not run |
| T18 | Delete referenced parent or update referenced ID | RESTRICT rejection | Not run |
| T19 | Insert unavailable/missing menu item; edit billed/closed/cancelled item | BEFORE trigger rejection | Not run |
| T20 | Change line PK, menu item, or price | BEFORE trigger rejection | Not run |
| T21 | Empty order | Total/audit 0; business layer rejects billing later | Not run; cache check in smoke |
| T22 | Back-to-back reservation intervals | Both allowed by transaction service | Pending service implementation |
| T23 | Overlap with different starts / capacity exceeded / inactive table | Transaction rejection | Pending service implementation |
| T24 | Link booking to different customer/table/takeaway order | Transaction rejection; second fulfillment also UNIQUE rejected | Pending service implementation |
| T25 | Two simultaneous overlapping bookings | Exactly one commits; second rechecks after shared table lock | Pending service; two sessions |
| T26 | Two simultaneous live orders for same table | At most one OPEN/BILLED occupancy | Pending service; two sessions |
| T27 | Two payments racing for last balance | At most bill amount committed; second rechecks current payment rows | Pending service; two sessions |
| T28 | Two concurrent item changes and billing | Serialized owner-order lock; correct cache; billed lines frozen | Not run; two sessions |
| T29 | Duplicate receipt retry with same/different payload | Same result for same request; reject different request | Pending service implementation |
| T30 | Cancel partly paid bill / reopen terminal order / edit payment | Transaction or privilege rejection | Pending service implementation |
| T31 | Table capacity reduction/deactivation with active commitments | Reject or explicitly resolve bookings/occupancy atomically | Pending service implementation |
| T32 | Deadlock / mid-transaction SQL failure | Full rollback; complete operation retry; no double payment | Pending service; two sessions |
| T33 | Runtime SQL injection attempts and forbidden cache writes | Parameters protect input; restricted user cannot write cache/payments destructively | Pending application/privileges |

Negative DDL tests should be executed one statement at a time inside a transaction/savepoint, with actual MySQL error output recorded. The schema intentionally does not claim T22-T27/T29-T33 are already enforced. Test that direct SQL can bypass the pending semantic rules, then verify the service closes those gaps before shipping.

Two-session tests must show ordering (session A holds the parent lock, session B waits, A commits, B rechecks and rejects or proceeds correctly). Single-session happy-path tests do not establish concurrency correctness.

## Phase 2 execution checkpoint

The table above preserves the original planning baseline. Current MariaDB execution results supersede its historical "Not run" entries where covered: see [VALIDATION.md](../docs/VALIDATION.md) and the actual transcripts in docs/sql_results. The smoke script verified cache initialization, insert/update/delete deltas, price snapshots, rollback, view balances, and closed sales. The negative suite exercised CHECK, foreign key, UNIQUE, NOT NULL, RESTRICT, and item trigger protection. These results do not establish two-session concurrency correctness or application-level rules. Direct SQL probes accepted overlapping/over-capacity reservations and an excessive payment; those business integrity expectations remain unmet until the transaction layer is implemented and tested.

## Phase 3 backend checkpoint

The real MariaDB suite tests/integration/test_backend.py executed 23 passing tests after explicit approval to commit and clean only new UUID fixtures; it refuses execution without --allow-fixture-commit-and-cleanup. It never creates/reimports/drops a schema or modifies seed rows. Full database contents are fingerprinted before/after. See docs/backend_test_results and VALIDATION.md for actual results, not only planned expectations.

API tests now cover T02–T09 totals/snapshots/payments/rollback; customer/employee/menu CRUD and structural rejection responses; T21 empty billing; T22 back-to-back windows; T23 interval/capacity/activity; T24 matching fulfillment/mismatch; T25 concurrent overlap; T27 competing payments; T28 concurrent lines/billing; T29 receipt replay/payload mismatch; T30 paid cancellation/terminal edit; T31 commitment administration; and T33 literal SQL-like input. T26 duplicate live occupancy is rejected in a sequential test, but a two-session live-order-creation race was not run. T32 full rollback is tested, but a forced deadlock/retry-exhaustion schedule was not run. Restricted account/authentication testing remains pending. Direct admin SQL protections have not changed.

Read-only tests/integration/http_smoke.py executed eight checks against the running loopback server. Tests use standard-library unittest and real PyMySQL connections, not SQLite or mocked SQL. Concurrency tests use independent request connections and an externally held parent lock; scenarios and response statuses are recorded.

## Account management regression suite

Run tests/integration/test_account_management.py with the explicit
--allow-fixture-commit-and-cleanup opt-in only after migration 002 and fixture
approval. Covers ADMIN private bootstrap/reset, separate waiter/cashier accounts,
username uniqueness/atomic rollback, first-login change, reset/deactivation session
revocation, role denial and authenticated payment attribution. Only UUID-owned
new fixtures are cleaned. Browser UI and live MySQL acceptance are separate.
