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
