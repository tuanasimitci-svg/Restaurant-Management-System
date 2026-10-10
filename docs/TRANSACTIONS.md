# Phase 3 Transaction and Locking Design

## Textbook review

The supplied Elmasri/Navathe seventh-edition PDF was read directly for Chapter 20 sections 20.1.2, 20.2, 20.3, 20.5, 20.6 (selected printed pages 747, 753, 757–758, 763, 773–774) and Chapter 21 sections 21.1, 21.5 (selected printed pages 782–790, 800–801). Printed pages map to PDF pages +31. This is targeted reading, not exhaustive chapter reading. A terminal encoding error on the first contents extraction was corrected with UTF-8. Reference documents were unchanged.

| Concept | Implementation |
|---|---|
| 20.1/20.2 logical unit and commit/abort | Each API request explicitly begins and commits; exceptions roll back the complete request |
| 20.3 atomicity/consistency | Header/initial lines/trigger totals, booking fulfillment and settled payment/closure commit together |
| 20.3 isolation; 20.5 conflict schedules | Same-table bookings share a parent row lock; same-order edits/payments/billing share an order lock |
| 20.6 SQL isolation | Session READ COMMITTED, current locking reads for decisions; global settings unchanged |
| 21.1.1 lock modes | FOR UPDATE on parent/state rows; shared reads for referenced customer/employee/menu facts |
| 21.1.2 strict locking | Explicit exclusive locks held to commit/rollback, no manual business-operation unlock |
| 21.1.3 deadlock handling | Ascending table IDs for moves, table before order, bounded whole-transaction retry for 1205/1213 |
| 21.5 granularity | Affected parent row locks rather than whole-database/table locks |

Durability relies on MariaDB/InnoDB persistence. No crash/power-loss test or persistence-setting certification was performed. This is not a generic proof of global serializability at READ COMMITTED; resource-specific serialization assumes cooperating writers. Root SQL can bypass it.

## Protocols

**Reservation:** table row first; moves lock old/new tables in ascending ID order, then recheck reservation under lock. A concurrent move conflicts and requires caller retry. Validate active flag/capacity/customer/half-open interval. Current locking read checks blocking CONFIRMED/SEATED intervals and excludes the edited booking. Even an empty child result has the locked table as serialization point. Cancellation/table administration follow the same protocol; linked/terminal bookings cannot be edited independently.

**Order creation:** DINE_IN locks table before checking live occupancy/seated parties. Validate active waiter/manager and optional customer. A linked booking must be confirmed/unfulfilled and match customer/table. Header, link, seated status and optional initial lines form one transaction. TAKEAWAY has no table/link. Header identities/bindings are not API mutable.

**Items/billing:** table when applicable, then Orders FOR UPDATE; recheck table binding. OPEN-only edits allocate next line number under the order lock. Existing triggers capture historical price and maintain atomic deltas; application never writes total_amount/unit_price. Billing requires a positive reconciled total. Cancellation rejects terminal/paid bills.

**Payment:** table when applicable, then order. Current locking reads resolve receipt references and sum existing Decimal amounts. Matching receipt/payload returns original; changed payload conflicts. New receipt requires BILLED and active cashier/manager. Amount cannot exceed current locked balance. Insert, full-settlement closure and linked booking completion are atomic. Concurrent receipts cannot consume the same final balance. The existing UNIQUE constraint also protects reference collisions across orders; a racing loser may receive 409.

**Errors/retries:** validation/FK/CHECK/UNIQUE/trigger failures roll back the entire request. Only known lock-timeout/deadlock OperationalErrors retry, at most three attempts, each with a fresh connection and revalidated input/state. Connection failures/unknown commit outcomes are not blindly retried. Payment references support safe caller retries; other POST operations do not implement general HTTP idempotency keys.

## Product syntax sources

- [MariaDB FOR UPDATE](https://mariadb.com/docs/server/reference/sql-statements/data-manipulation/selecting-data/for-update): locking reads require an active transaction/autocommit off.
- [MariaDB SET TRANSACTION](https://mariadb.com/docs/server/reference/sql-statements/administrative-sql-statements/set-commands/set-transaction): isolation/current-read behavior.
- [PyMySQL cursor parameters](https://pymysql.readthedocs.io/en/latest/modules/cursors.html): parameterized execute calls.

The book informs transaction theory; these official sources support product syntax.
