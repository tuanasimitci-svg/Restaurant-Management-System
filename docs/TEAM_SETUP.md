# Team setup and safe updates

This guide is based on the current source files; the commands were not run
while it was written. Database setup and account creation are write operations;
run them only against your own approved target. If an error or a partial
migration occurs, stop. Do not reset, reseed, DROP, or continue past the error.

## Tools and shared Python setup

MariaDB 10.4.32 is the reference version; a suitable server and the
`mariadb`/`mysql` client must be installed. Installing the server depends on the
operating system; Workbench is not a server. MySQL 8 needs separate validation:
`database/schema.sql` uses a different name, `restaurant_management`, while the
application only accepts `restaurant_management_db`. Do not mix the MySQL file into
the MariaDB setup path.

Python 3.13 is the recorded development version; use a Python 3 release that the
dependencies support. Node.js with its built-in test runner is needed for the
frontend tests (Node 24 in this environment); Node is not needed to run the
application. There is no npm/build step. Pull the correct team branch from
GitHub; keep any existing local changes and review them first with `git status`.
Updating the code with Git does not update the database.

In the project root, for a new virtual environment:

```powershell
# Windows PowerShell
py -3 -m venv .venv
.venv/Scripts/python.exe -m pip install -r backend/requirements.txt
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
```

```sh
# Linux/macOS
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
test -e backend/.env || cp backend/.env.example backend/.env
```

Do not recreate an existing virtual environment; review any dependency update
separately if one is needed. Requirements: Flask, PyMySQL, python-dotenv, Pillow
(versions are pinned in the file). Run the later `python` commands with the
virtual environment activated, or with `.venv/Scripts/python.exe` on Windows and
`.venv/bin/python` on Unix.

## A — New, empty MariaDB installation

1. On the administrator connection, confirm the real host/port, the version, and
   that the target does not exist yet. If `restaurant_management_db` already
   exists, do not use this path.
2. In the SQL client, run only `database/schema_mariadb.sql`, once; the client
   must support DELIMITER commands. The file contains CREATE DATABASE and USE.
   Stop at the first error; DDL as a whole cannot be rolled back in a transaction.
3. Basic check: 9 tables / 11 FKs / 3 views / 7 triggers; InnoDB,
   utf8mb4/utf8mb4_unicode_ci. `Menu_Items.image_path` already exists.
4. Use the migration gates below: 001 status/preflight, then 001 if needed;
   then 002 status, then 002 if needed. For 003, review column equivalence; the
   current base schema already contains an equivalent target, so ADD COLUMN is not
   run again.
5. Verify the final structure and constraints. `database/seed.sql` is optional;
   it contains demo/test records and no accounts. It may be considered once, only
   for a separate, explicitly approved empty demo installation; it is never
   applied to real team data.
6. Prepare the restricted working account and the private environment settings.
   Create the first ADMIN with the interactive tool; prepare employees and STAFF
   accounts through the ADMIN. There are no built-in default sign-in credentials.

## B — Updating while keeping existing data

1. Before the update, keep separate private backups of the application database
   and the uploaded images; if possible, verify an isolated restore of the SQL
   backup. Record the current table row counts/content summaries somewhere safe.
2. Run read-only status/definition checks on the correct server, port and
   database. Do not re-import the base schema or the seed. Do not copy earlier
   accounts.
3. In the order below, consider only the missing and approved migrations. If an
   existing object is not equivalent, apply no DDL and leave it for review.
4. Verify the final definitions, that rows were preserved, and the total audit.
   Deploying code and running DDL are separate operations; `git pull` and starting
   Flask do not run migrations automatically. Updating permissions is also a
   separate task for an authorized administrator.

## Migration gates and the 003 decision

The files are in `database/migrations/`; the list below is not a batch script.
In the client, explicitly select `restaurant_management_db` as the target.

| Order | Check and conditional action |
| --- | --- |
| 001 | `001_status.sql`: if the two account/actor objects are missing, run `001_preflight.sql`; if the parents are InnoDB/BIGINT UNSIGNED with the expected base structure, run `001_user_accounts_payment_actors.sql` once after a backup and approval; then `001_verify.sql` |
| 001 present | If both tables exist, do not repeat the DDL; compare the column, FK, UNIQUE and CHECK definitions. Stop if only part of it exists. |
| 002 | After 001 is verified, `002_status.sql`; if the column and CHECK are missing, run the approved `002_required_password_change.sql` once; if they exist, skip the ALTER and review the full definition. |
| 003 | `003_menu_item_image_path_status.sql` is only a presence/type/NULL pre-check. The full equivalence review is below. |

001 creates `User_Accounts` and `Payment_Actors` and adds three FKs in total. 002
adds `must_change_password BOOLEAN NOT NULL DEFAULT FALSE` and the
`ck_user_accounts_password_change` CHECK. The final User_Accounts has 11 columns
and 7 CHECKs. In total, 11 tables / 14 FKs / 3 views / 7 triggers are expected.

**The full forward action of 003:** it adds `image_path VARCHAR(255) NULL` to
`Menu_Items` after `category`; it does not run a row UPDATE or add an index or any
other constraint. It sets no explicit DEFAULT; for a nullable column the expected
effective default is NULL. The base MariaDB schema already contains the same
definition after `category`, with no dedicated index/CHECK/FK for this column. Do
not accept the server's definition based on presence alone:

```sql
SELECT DATABASE(), VERSION(), @@port, CURRENT_USER();
SHOW CREATE TABLE Menu_Items;
SELECT COLUMN_TYPE, CHARACTER_MAXIMUM_LENGTH, IS_NULLABLE, COLUMN_DEFAULT,
       CHARACTER_SET_NAME, COLLATION_NAME, ORDINAL_POSITION, EXTRA
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='Menu_Items' AND COLUMN_NAME='image_path';
SHOW INDEX FROM Menu_Items;
```

If the definition, including the table/column character set and constraints, is
equivalent, **003 is skipped**; it is not recorded as applied, and the note reads
"equivalent in the base schema, DDL skipped". If the column is missing, the forward
003 may be considered only after confirming the right target, a backup and
approval. Stop if the definition differs or anything is unclear.
`003_menu_item_image_path_rollback.sql` drops the column and loses the references;
it is not an installation or update step.

In the final check, review Restaurant_Tables, Customers, Reservations and the two
account tables with `SHOW CREATE TABLE`. IDs are AUTO_INCREMENT; table_number, the
customer email, and the account username/employee_id fields must keep their UNIQUE
constraints. Compare the FK/CHECK definitions with the sources. In
`v_order_total_audit`, the `difference <> 0` result must be empty. Counts alone
are not enough.

## Private environment, accounts and minimum permissions

`backend/.env` is kept only locally. DB_HOST/DB_PORT point explicitly at your own
server; DB_NAME is exactly `restaurant_management_db`. DB_USER/DB_PASSWORD must be
your own restricted account. Do not treat the template's root exception as the team
default: use a restricted account with `ALLOW_ROOT_DB=false`. FLASK_HOST is
loopback and FLASK_PORT a free local port; set DB_CONNECT_TIMEOUT/DB_LOCK_TIMEOUT
for local needs. OS environment variables take precedence over `.env` values;
check privately for old variables that point at the wrong target, and do not share
their values.

SECRET_KEY must be specific to the machine and at least 32 characters long. After
copying the template, `python backend/manage.py generate-secret` writes a key into
the private file if it is empty; an existing key is kept. This command writes
`.env`; it is a deliberate first-time setup step. SESSION_COOKIE_SECURE is false
only for loopback HTTP; set it to true for HTTPS.

With the real working account, review the results of
`SELECT CURRENT_USER(), USER(), DATABASE(), @@port;` and
`SHOW GRANTS FOR CURRENT_USER;` privately. CURRENT_USER is the authenticated
user/host match; looking only at the user name in the configuration is not enough.
Do not share grant output, hashes or credentials.

The following are **the minimum needs of these flows**, not a complete permission
matrix for the whole application. The same DB account serves both HTTP roles; Flask
enforces HTTP authorization.

| Table | Required operations and why |
| --- | --- |
| Restaurant_Tables | SELECT, INSERT (ADMIN creation), UPDATE (existing ADMIN settings); DELETE not needed |
| Customers | SELECT, INSERT (new-customer flow for both roles), UPDATE/DELETE only if the existing ADMIN management is used |
| Reservations | SELECT, INSERT, UPDATE (edit/cancel and the order life cycle); DELETE not needed |
| User_Accounts | SELECT, UPDATE (sign-in/session/password), INSERT (ADMIN account creation); DELETE not needed |
| Employees | SELECT (identity/role); INSERT/UPDATE, and DELETE only for the supported ADMIN deletion |

Listing/occupancy needs SELECT on Orders; the menu needs SELECT on Menu_Items.
The other table/view permissions for the order, payment, actor and report flows must
be derived separately from the relevant source code and the
[transaction guide](TRANSACTIONS.md). Check locking SELECTs and trigger/view
DEFINER permissions separately on the target server; a successful listing alone
does not prove that all write permissions are sufficient. If a permission is
missing, the administrator should grant it only on the verified table and to the
real account/host; global privileges, ALL PRIVILEGES, GRANT OPTION or DDL for the
working account are not recommended. This document does not apply any GRANT
command automatically.

For the first ADMIN, with prompts for a private username and a hidden password:

```sh
python backend/manage.py create-account --role ADMIN
```

The password must be 12–256 characters; it is hashed with scrypt. An ADMIN can be
created without an employee link. Then, on the ADMIN's staff screen, create an
active WAITER/CASHIER and set up a STAFF account from the account action; the
temporary password is changed at the first sign-in. Alternative CLI:
`python backend/manage.py create-account --role STAFF --employee-id <EMPLOYEE_ID>`
(replace the placeholder with a real active employee ID). An ADMIN linked to an
employee requires an active MANAGER. Details: [ACCOUNT_MANAGEMENT.md](ACCOUNT_MANAGEMENT.md).

## Start-up and delivery checklist

- The correct code/branch was pulled; local changes and private backups were kept.
- The new or existing installation path was chosen; the schema/migration
  definitions and the target were verified.
- Your own `.env`, private secret, DB account/host and table permissions were checked.
- `python backend/run.py` was started; ADMIN and STAFF sign-ins through `/login`
  were tried in separate sessions. `/api/health` requires a sign-in; review its
  server_version/database metadata and do not share sensitive values.
- STAFF can only open the Tables, Reservations, Orders and Payments pages; the
  dashboard, menu management, staff, customer management and reports are
  forbidden. The customer read/create and menu read APIs used by reservations are
  open to STAFF.
- Table cards, clearing the date and crossing midnight, the green label, passing
  the table/date into the form, and cancelling a stale response were checked with
  both roles.
- ADMIN table creation, STAFF 403, the customer rollback and the concurrency checks
  were done only with approved, isolated test data; business data was never used as
  a test fixture.
- The offline regressions were run (project root, active virtual environment):

```sh
python -B -m unittest discover -s tests/unit
node --test tests/frontend/*.test.mjs
git diff --check
```

Use a shell that expands the Node glob; if your shell does not expand it, list the
`.test.mjs` files explicitly. Node is not assumed to be installed for the tests.
The real integration suites need separate permission and are not run automatically
here. Fake-connection/DOM tests are not proof of real browser behavior, MariaDB
locks or an OS installation. Historical machine details in older DATABASE_SETUP or
migration notes are not assumptions about the current server; follow the
conditional gates in this guide.
