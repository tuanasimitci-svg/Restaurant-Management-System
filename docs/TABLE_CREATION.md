# Creating a new table as ADMIN

The **Add table** action on the Tables screen is shown only to ADMIN.
The form takes the table number, the capacity and whether the table is active. The
capacity defaults to 4 and active defaults to on. After success, the current table
screen reloads. Cancel sends no request. While Save is in progress, the existing
shared form helper blocks a second submission; an error is shown in the form and
the controls become usable again. STAFF keeps using the existing table, order and
reservation actions.

## API contract

`POST /api/tables` requires a session and a valid `X-CSRF-Token`. Only ADMIN is
allowed; a direct STAFF request is also rejected with 403.

Example JSON (synthetic values):

```json
{"table_number": 12, "capacity": 4, "is_active": true}
```

| Field | Rule |
| --- | --- |
| `table_number` | Required integer, 1–65535; booleans and numeric strings are not accepted |
| `capacity` | Required integer, 1–100 |
| `is_active` | Optional JSON boolean; defaults to `true` |
| `table_id` | Not accepted in the request; the existing AUTO_INCREMENT generates it |

Success: 201 and `{"data": {"table_id": ..., "table_number": 12, "capacity": 4,
"is_active": 1}}`. In the response `is_active` may be the database's numeric
boolean value. Invalid, missing or unknown fields: 422 `validation_error`.
Duplicate table number: 409 `conflict`, with a user-facing message ("This table
number is already in use.", translated when the interface is in Turkish).
An anonymous business request gets 401 before the CSRF check. With a session, a
missing or invalid CSRF token gives 403; testing the STAFF role rejection needs a
valid CSRF token.

## Transaction and UNIQUE

The new endpoint uses the existing transaction decorator: authorization, the
INSERT, reading back the new record and the commit happen in the same transaction.
If the operation fails, a rollback runs. Success is never decided by a number
pre-check alone; the `uq_restaurant_tables_number` UNIQUE constraint is the
arbiter. The INSERT's 1062 error is turned into 409. Other database errors go
through the existing central error contract. Gaps in the AUTO_INCREMENT sequence
are possible after a rollback.

This feature needs no schema change or migration. The existing
`database/schema_mariadb.sql` it relies on has AUTO_INCREMENT for
`Restaurant_Tables.table_id` and UNIQUE for `table_number`. It must be verified
separately that the real installation has the same constraints; this document is
not an instruction to run a migration.

## Application account permissions

No database account's permissions are changed at this stage. The create flow
needs SELECT and INSERT on `Restaurant_Tables` for the application account. The
existing listing also uses read-only occupancy information from `Orders` and
`Reservations`; these existing SELECT requirements must be kept. The
`User_Accounts`/`Employees` permissions for session validation are not widened by
this feature.

Before deployment, the database administrator should check the correct target and
the real account/host match. Example of a read-only identity check:

```sql
SELECT CURRENT_USER(), USER(), DATABASE(), @@port;
```

If needed, only an authorized person should review the account's current grants;
full output that may contain an authentication hash must not be shared. A missing
INSERT permission should be granted by an authorized administrator, only to the
verified application account and only on the relevant table. Global privileges,
GRANT OPTION or a root application account are not recommended. This document
applies no GRANT, and no permission is granted automatically on a permission error.

## Validation scope

`tests/unit/test_table_creation.py` tests the API, authorization, validation, the
UNIQUE error mapping and the rollback flow with a fake connection. The frontend test
uses a synthetic DOM and fetch. These are not proof of real MariaDB
locking/concurrency, real account permissions or real browser behavior. Those
checks must be done separately in an approved, isolated test environment; no test
records should be added to existing business data.

## Team setup and regression

The current [team guide](TEAM_SETUP.md) separates new and existing installations.
This feature needs no new DDL; the AUTO_INCREMENT and UNIQUE in the base schema are
kept. The 003 menu image migration is not part of table creation; it is not applied
again to the existing image_path column. `git pull` does not update permissions or
the schema.

ADMIN and STAFF use the same table cards; only ADMIN sees the create/settings
actions. The daily green reservation label is separate from the current occupancy.
If ADMIN opens a new table or settings form while a table's reservation form is
still opening, the stale response cannot change that form. Acceptance in a real
browser and on MariaDB is still required separately.
