# Account migration 001

This additive migration creates User_Accounts and Payment_Actors only. Existing schemas,
seed, nine base tables, relationships, three views and seven triggers are unchanged.
Existing payments keep their employee_id and have no fabricated account actor.

Before execution obtain the owner's live migration approval, make a project-only private
backup outside Git, and capture ordered-row hashes of the nine original tables. Run
001_preflight.sql and check no account/audit tables exist. Execute migration 001 once,
stopping on error; DDL is not a single rollback-safe transaction. Do not use DROP,
reset, reimport or reseed to handle an error. An interrupted migration needs inspection
and separate recovery approval. Never import into another database.

Run 001_verify.sql afterward: expected totals are 11 tables, 14 FKs, 3 views and 7
triggers, zero order total mismatches. Recheck original-row hashes. Provision real
accounts through the interactive Flask CLI; no seed usernames/passwords are supplied.

SQL targets MySQL 8.0.16+ and MariaDB 10.4.32. Runtime compatibility must be recorded
for each engine separately. A MariaDB pass never certifies MySQL 8. No automated
application startup migration or destructive down migration is provided.

First run 001_status.sql. Existing objects must be verified, never blindly
recreated. Partial presence requires review. Full fresh/existing installation
order and private account bootstrap are in ../../DATABASE_SETUP.md.
The migration has been applied on the owner's MariaDB database; do not rerun it.

Migration 002 follows 001 and adds only must_change_password plus its CHECK.
Run 002_status.sql first; skip ALTER if already present. Private backup and owner
approval are required for live application. The owner approved and applied it on
2026-10-14. Existing rows/hashes remain. MySQL runtime remains untested.

## Menu image path migration 003

`003_menu_item_image_path.sql` adds one nullable `VARCHAR(255)` column to `Menu_Items`.
It does not update or remove existing product rows; existing image paths remain `NULL`.
`003_menu_item_image_path_status.sql` reports whether the column exists. Inspect that
result before deciding whether to apply the forward migration; never rerun blindly.

Migration 003 was applied on 2026-10-15 to the local `restaurant_management_db` after the
database dump was verified as non-empty and structurally plausible. The server reported
version `26.7.0`. Verification confirmed a nullable `VARCHAR(255)` column and matching
before/after fingerprints for all 10 existing `Menu_Items` rows. This was not a restore
test, and the server's vendor/version-family compatibility has not been independently
certified. A separate temporary schema test also passed both forward and rollback SQL.

Before production use, back up both the database and `backend/app/static/uploads/menu/`.
The rollback SQL drops the image path column and therefore loses stored image references;
it does not delete image files. Restore the database and upload directory together when
restoring a backup. Check the status query before applying the migration to any other
database; never rerun it blindly.

The statements use common MySQL/MariaDB syntax: `ADD COLUMN ... AFTER`, `DROP COLUMN`,
and a status query against `INFORMATION_SCHEMA.COLUMNS`. The status query checks the
connection's current schema (`DATABASE()`), so select `restaurant_management_db` first.
The scripts contain no engine-specific clauses. That does not certify runtime behavior:
`ALTER TABLE` may block writes or rebuild the table depending on engine version and table
properties. No `ALGORITHM` or `LOCK` option is forced because supported online-DDL options
differ by engine/version. Validate separately on disposable MySQL 8.0.16+ and MariaDB
10.4.32 schemas, and plan for a maintenance window on the live database. DDL implicitly
commits on these engines; do not treat a client transaction as a rollback mechanism.

## Bilingual menu and exchange rate migration 004

`004_bilingual_menu_exchange_rate.sql` adds `Menu_Items.item_name_tr` (nullable Turkish name;
`item_name` stays the English name) and the `Exchange_Rates` table with one `TRY` row (default
51.0000 TRY per USD). All prices and payments remain US dollars; the rate only drives the Turkish
display and the conversion of a lira amount typed by a cashier into dollars before it is saved.

Order: `004_status.sql` (both objects absent), private backup, `004_preflight.sql`, the migration,
`004_verify.sql` (one more table, three more CHECKs, unchanged menu row count, no audit
differences). `004_rollback.sql` drops both objects and loses Turkish names and the stored rate.
Fresh installs need no 004: both base schemas already include it.

## Item-based payments migration 005

`005_payment_items.sql` adds `Payment_Items` (which order lines, and how many of each, a payment
covered) with two triggers. `bi_payment_items_validate` locks the order, payment and line and refuses
an allocation when the order is not BILLED, the line belongs to another order, the amount is not
quantity x the line's unit price, the line would be paid beyond its quantity, or the payment's
items would exceed the payment amount. `bu_payment_items_validate` makes allocations immutable.
`Payments.amount` stays the amount of record; a payment without items (every earlier payment, and
Full bill / Custom amount) lowers the balance only. The order total and overpayment rules are unchanged.

Order: `005_status.sql` (all three objects absent), private backup, `005_preflight.sql`, the
migration, `005_verify.sql` (+1 table, +2 triggers, +2 FKs, +2 CHECKs; payments and their total
unchanged; no over-allocated line or payment). `005_rollback.sql` drops the triggers and the table:
which items each payment covered is lost, amounts and balances are not. Fresh installs need no 005.
