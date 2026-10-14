# Additive account migration and data preservation plan

Status: design draft only. **No executable migration has been created or applied.** No database has been modified. Original `schema.sql`, `schema_mariadb.sql`, `seed.sql`, views and triggers remain intact.

## Proposed new relations

### User_Accounts

| Column | Proposed type / constraint | Purpose |
|---|---|---|
| user_id | BIGINT UNSIGNED PK AUTO_INCREMENT | Authenticated identity |
| username | VARCHAR(80), NOT NULL UNIQUE, nonempty | Canonical lowercase ASCII login name; backend validates allowed characters |
| password_hash | VARCHAR(512), NOT NULL, nonempty | Salted Werkzeug scrypt representation |
| account_role | VARCHAR(10), NOT NULL CHECK ADMIN/STAFF | Application authorization role |
| employee_id | BIGINT UNSIGNED NULL UNIQUE FK Employees, RESTRICT | At most one login per employee; owner admin may have none |
| is_active | BOOLEAN NOT NULL DEFAULT TRUE, CHECK 0/1 | Account disable |
| session_version | BIGINT UNSIGNED NOT NULL DEFAULT 1, CHECK >0 | Revoke all issued sessions |
| failed_login_attempts | SMALLINT UNSIGNED NOT NULL DEFAULT 0 | Throttling state |
| locked_until | DATETIME NULL | Temporary lock expiry |
| created_at | DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP | Account creation time |

CHECK requires employee_id for STAFF. Cross-table job/activity compatibility is enforced transactionally in account provisioning and every protected operation, because a CHECK cannot validate Employees rows. The account employee binding is immutable through supported tools; deactivation/recreation is used for reassignment. Nullable UNIQUE allows multiple unlinked owner/admin accounts; this behavior must be tested on both engines.

### Payment_Actors

| Column | Proposed type / constraint | Purpose |
|---|---|---|
| payment_id | BIGINT UNSIGNED PK/FK Payments, RESTRICT | At most one authenticated actor for a payment |
| user_id | BIGINT UNSIGNED NOT NULL FK User_Accounts, RESTRICT, indexed | Account that executed the original payment |

Do not copy the receiver's name/ID into this table: `Payments.employee_id` already stores the receiver. The event time already exists as `Payments.paid_at`. The actor and receiver are different facts when ADMIN records on behalf of another employee. This keeps the extension normalized: employee personal/job facts remain in Employees, login facts in User_Accounts, payment facts in Payments and execution identity in Payment_Actors. Payment actor rows are immutable under supported application operations; no ordinary user API can delete/rewrite them.

Expected additive footprint: two tables, three new FKs, total eleven base tables and fourteen FKs. Existing nine tables/eleven FKs/three views/seven triggers are independently preserved. Auth controls do not prevent an administrative database account from bypassing API enforcement.

## Legacy and atomic payment rules

Do not backfill fabricated login actors for the five existing payments. Their valid Employees receiver links remain authoritative; the absence of a Payment_Actors row means `Legacy record — authenticated account not recorded`, rendered in Turkish. Join actor history with LEFT JOIN so legacy payments are never hidden.

For each new payment, verify the session/account/receiver in the same transaction as existing order locking, overpayment validation, payment insert and closure. Insert Payment_Actors before COMMIT. A failed actor insert must roll back payment/order/reservation changes. STAFF cannot substitute a different employee; ADMIN on-behalf selection is limited to eligible active employees and audited with the ADMIN account ID.

Idempotent receipt replay must not add/replace an actor row. ADMIN may retrieve a matching historical replay; STAFF replay additionally requires the original actor/account binding and identical receiver/payload, otherwise 409. Return sanitized per-bill receiver details, never account hashes. Test race conditions with simultaneous receipt retry and account deactivation.

Keep paid-order cancellation prohibited, including partial payments. No refund/delete/reopen migration is proposed. A separate future financial workflow is required for reversals.

## Planned migration artifacts after approval

- `database/migrations/001_user_accounts_payment_actors.sql`: additive DDL against restaurant_management_db only; InnoDB, portable utf8mb4_unicode_ci, named CHECK/FK/UNIQUE definitions and type-matched BIGINT keys. Target MySQL 8.0.16+ and MariaDB 10.4.32; compatibility remains untested until executed on each engine.
- `database/migrations/001_preflight.sql`: read-only database/version/base-object/column/constraint/audit checks and absence checks for new objects.
- `database/migrations/001_verify.sql`: read-only metadata, original-row fingerprints, FK/null/UNIQUE checks and legacy preservation checks.
- `database/migrations/README.md`: order, reviewed SHA-256, execution record and partial-failure handling. No automatic startup DDL, no unconditional DROP, CREATE OR REPLACE, schema reimport or seed rerun.

The file paths above are planned, not existing scripts. Preserve versioned originals; use migrations for already-installed databases and document fresh installation order separately. Apply once after preflight. Do not hide mismatched existing objects with CREATE IF NOT EXISTS. Since DDL can commit independently, stop on first error and inspect partial state; do not claim full DDL rollback. No automatic destructive down migration: remove no accounts/audit history to revert application code. Restore procedures or table removal need separate owner approval.

## Preservation gate before migration execution

1. Confirm Git branch, server engine/version and `SELECT DATABASE()` exactly restaurant_management_db; no other database is a target.
2. Make an owner-approved backup only of this project database to a private location excluded from Git; no credentials in commands or logs. Check restoration instructions without restoring over the running database.
3. Record all nine original table counts and ordered-row content hashes, metadata and source-file hashes; compare to the previous 58-row fingerprint if no authorized operational writes occurred meanwhile. If counts differ, investigate rather than overwrite legitimate new records.
4. Establish a short write pause, verify no unexpected migration objects and execute only reviewed additive DDL. Capture version, script hash and actual errors.
5. Verify original rows and totals unchanged, old FKs/views/triggers unchanged and new constraints correct. Keep old schema/seed SQL hashes exact. Provision accounts separately using an interactive password prompt and hidden confirmation, never a fixed seed password or command-line password argument.
6. Reopen application access only after auth and fixtures pass. A missing migration/auth key must fail closed with clear setup guidance rather than exposing the old unauthenticated shell.

## Bootstrap and fixture plan

An interactive local Flask CLI prompts for username, role, optional eligible employee and hidden password/confirmation; creates only reviewed accounts using parameterized SQL/transaction. Generate SECRET_KEY privately into an ignored local environment file; no common default. No account hashes/passwords belong in shared seed/examples/reports. Password resets prompt interactively and bump session_version.

For future tests, create unique temporary accounts/employees/customers/menu/orders/payments only with fixture lifecycle approval. Cleanup owned Payment_Actors before owned Payments, then owned dependent orders/reservations, User_Accounts and Employees as appropriate to FKs. Record exact IDs, never broad delete predicates or a reset. Preserve existing fixture race/locking tests and original sample content checks. No fixture/migration test was run during this plan.
