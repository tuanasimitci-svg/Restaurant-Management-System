# Restaurant Management REST API

Base URL: `http://127.0.0.1:5000/api`. Python 3.13, Flask 3.1.3, PyMySQL 1.2.3, MariaDB 10.4.32. This local development API uses session authentication and ADMIN/STAFF authorization. Mutations require X-CSRF-Token; employee attribution and caller identity are separate checks.

## Conventions

Send Content-Type: application/json; commands without fields require `{}`. Responses use `{"data": ...}`. Creation returns 201, reads/updates 200, entity deletion 204 without a body. Errors use `{"error":{"code":"business_conflict","message":"..."}}`.

Money is an exact decimal **string**, e.g. `"12.50"`; JSON floats are rejected. IDs/quantities are integers and input flags are JSON booleans. Timestamps use whole-second local Europe/Istanbul ISO format without an offset, e.g. `2026-10-11T18:00:00`. Database sessions set strict SQL mode, READ COMMITTED and `time_zone='+03:00'`; no global settings change. Response monetary values are two-decimal strings; dates/times use ISO strings. Database boolean columns are returned as 0/1.

Unknown fields, invalid types/lengths, malformed emails, blank required text and out-of-range values are rejected. PATCH requires at least one permitted field. Generated IDs, created/closed timestamps, arbitrary statuses, order totals and historical prices are not client writable; reservation start/end and referenced IDs are accepted only in the documented fields. Optional text accepts null; provided text must be nonblank. Lists accept limit (1–500, default 100) and offset (0–1,000,000, default 0); arrays are ordered and do not include a total-count wrapper.

| HTTP | Meaning |
|---|---|
| 401 | No session, the session has expired, or the credentials are invalid |
| 403 | Role not permitted, invalid CSRF token, or a required password change is pending |
| 400 / 415 | Malformed JSON / unsupported content type |
| 404 / 405 | Missing resource or route / unsupported method |
| 409 | Business conflict, duplicate key or referenced entity deletion |
| 413 | Body exceeds 64 KiB |
| 422 | Validation or database domain/FK/trigger rejection |
| 503 | Database unavailable or transaction busy after bounded retries |
| 500 | Unexpected error; internal details omitted |

Each route executes within one transaction. Failure rolls back the complete request. SQL values use PyMySQL `%s` parameters; identifiers come only from server constants/whitelisted fields. No multi-statement connection flag or local infile is enabled. Passwords are not returned or logged.

## Business endpoint inventory

| Module | Methods and path | Behavior |
|---|---|---|
| Health | GET `/health` | Live database name and server version |
| Customers | GET / POST `/customers` | List / create |
| Customers | GET / PATCH / DELETE `/customers/{id}` | Detail / update / delete unreferenced record |
| Employees | GET / POST `/employees` | List / create |
| Employees | GET / PATCH / DELETE `/employees/{id}` | Detail / update / delete unreferenced record |
| Menu | GET / POST `/menu-items` | List / create |
| Menu | GET / PATCH / DELETE `/menu-items/{id}` | Detail / update / delete unreferenced record |
| Tables | GET `/tables` | Attributes, live occupancy and seated-party flag |
| Tables | GET `/tables/{id}/orders` | ADMIN/STAFF; existing table's active unpaid orders, including empty OPEN orders; normal limit/offset pagination |
| Tables | POST `/tables` | ADMIN only; create a unique numbered table; see docs/TABLE_CREATION.md |
| Tables | PATCH `/tables/{id}` | Capacity/active flag with commitment validation |
| Tables | GET `/tables/{id}/availability` | Advisory booking-window availability; starts_at/ends_at query parameters required |
| Reservations | GET / POST `/reservations` | List (optional date=YYYY-MM-DD before pagination) / atomically create CONFIRMED reservation with existing or new customer |
| Reservations | PATCH `/reservations/{id}` | Update/reschedule unfulfilled CONFIRMED booking |
| Reservations | POST `/reservations/{id}/cancel` | Cancel unfulfilled CONFIRMED booking |
| Orders | GET / POST `/orders` | List balances with table_id, table_number, ordered_at and `item_lines` (item_name, quantity per line, in line order) / create OPEN order, optional lines/reservation |
| Orders | GET `/orders/{id}` | Locked consistent detail, lines, payments and balance |
| Orders | POST `/orders/{id}/items` | Add item; trigger captures price |
| Orders | PUT `/orders/{id}/items` | Atomically edit existing quantities/removals and add lines; OPEN and unpaid only; ADMIN/STAFF |
| Orders | PATCH `/orders/{id}/items/{line}` | Change OPEN line quantity |
| Orders | DELETE `/orders/{id}/items/{line}` | Remove OPEN line |
| Orders | POST `/orders/{id}/bill` | Freeze nonempty reconciled OPEN bill |
| Orders | POST `/orders/{id}/cancel` | Cancel unpaid OPEN/BILLED order and linked booking |
| Payments | GET `/payments` | List; optional order_id query filter |
| Payments | POST `/payments` | Record partial/full payment; close settled bill atomically |
| Reports | GET `/reports/daily-sales` | Closed revenue/count grouped by closing date |
| Reports | GET `/reports/revenue` | Closed revenue and order count |
| Reports | GET `/reports/top-items` | Closed quantity and historical-price revenue ranking |

Reports accept optional start/end local timestamps as half-open `[start,end)` bounds. Top-items also accepts pagination. Sales use CLOSED bills/closed_at; they are not cash collection totals. Independent payment and line sets are never joined raw to calculate bill sums.

## Request bodies

**Customers:** POST requires first_name/last_name (80 each); optional phone (25), email (254). PATCH allows the same fields.

```json
{"first_name":"Ada","last_name":"Demir","phone":null,"email":"ada@example.test"}
```

**Employees:** POST requires employee_code (30), first_name/last_name (80), role (MANAGER/WAITER/CASHIER/CHEF), hired_on (YYYY-MM-DD). Optional email (254), is_active (default true); PATCH allows these business fields. Historical attribution remains after deactivation.

```json
{"employee_code":"EMP-W03","first_name":"Ada","last_name":"Demir","role":"WAITER","hired_on":"2026-10-10","is_active":true}
```

**Menu:** POST requires item_code (30), item_name (120), category (60), current_price (positive DECIMAL(10,2) string). Optional description (500), is_available (default true); PATCH allows these fields. Price changes affect new lines only.

```json
{"item_code":"SOUP-02","item_name":"Tomato Soup","category":"Starter","current_price":"95.00","is_available":true}
```

**Tables:** PATCH accepts capacity (1–100) and is_active. Deactivation rejects active commitments; capacity reduction rejects bookings that no longer fit and any reduction while occupied by a live order. Availability is advisory, checks booking intervals, and holds no reservation. Current occupancy is separately returned by GET /tables. Reservation creation always rechecks under lock. ADMIN may POST /tables with table_number (integer 1–65535), capacity (integer 1–100), and optional is_active (JSON boolean, default true); the database supplies table_id. See docs/TABLE_CREATION.md.

**Reservations:** ADMIN and STAFF may POST with table_id, starts_at, ends_at, party_size (1–100), optional notes (500), and exactly one of customer_id or new_customer. PATCH retains the existing-customer fields (customer_id, table_id, starts_at, ends_at, party_size, notes) only while CONFIRMED/unlinked; new_customer is creation-only. Creation sets CONFIRMED. Active table/capacity and overlap with CONFIRMED/SEATED intervals are checked under parent locks; back-to-back intervals are legal. Historical windows are permitted for administrative entry; automatic seating/no-show based on the clock is not inferred.

```json
{"customer_id":1004,"table_id":1004,"starts_at":"2026-10-12T18:00:00","ends_at":"2026-10-12T20:00:00","party_size":4,"notes":null}
```


New-customer alternative (synthetic data; do not send to an existing business database):

```json
{"new_customer":{"first_name":"Synthetic","last_name":"Customer","phone":null,"email":"synthetic@example.invalid"},"table_id":1,"starts_at":"2035-10-20T18:00:00","ends_at":"2035-10-20T20:00:00","party_size":2,"notes":null}
```

`new_customer` uses the Customers validators: first_name/last_name are required
nonblank text (80 each); phone (25) and email (254, valid email syntax) are optional
and default to null. Provided optional text must be nonblank or null. Unknown
nested fields, both customer methods, neither method, or null customer methods
are rejected with 422. IDs are positive integers, not JSON booleans or strings.

Success returns 201 with the reservation in `data`, including the generated
`reservation_id` and linked `customer_id`; the response is not a customer envelope.
The existing transaction decorator begins the transaction and checks the session
and role; route validation completes before inserts. The service then inserts the
customer (new mode only), locks the table FOR UPDATE, checks the rules, inserts
the reservation and commits once. Any failure rolls back both records. No separate
POST /customers request is needed. Existing-customer mode inserts no customer.

Invalid fields/time order: 422; inactive table, capacity excess or active overlap:
409; missing referenced table/customer: 404; duplicate customer email: 409.
A duplicate email does not silently reuse an existing customer. Session/CSRF
requirements remain unchanged. Existing bounded transaction retries for 1205/1213
are preserved; other failures do not gain an automatic retry. See
[reservation customer guide](docs/RESERVATION_CUSTOMERS.md).

**Orders:** POST requires employee_id and order_type (DINE_IN/TAKEAWAY). Optional customer_id (null for anonymous), table_id (required for DINE_IN, null/omitted for TAKEAWAY), reservation_id, items (max 100 initial lines). Handling employee must be active MANAGER/WAITER. Reservation must be confirmed/unfulfilled and match customer/table; creation seats it atomically. DINE_IN rejects an inactive table, another OPEN/BILLED order or another seated reservation. No header reassignment endpoint exists.

```json
{"customer_id":1004,"employee_id":1002,"order_type":"TAKEAWAY","items":[{"menu_item_id":1001,"quantity":2,"notes":null}]}
```

**Items:** POST requires menu_item_id, quantity (1–999), optional notes (500). PATCH requires only quantity. All edits require OPEN. next line_number is allocated under the order lock; trigger-managed total/unit_price are excluded from payloads. Bill/cancel commands take `{}`. Billing requires a positive audited total. Cancellation rejects terminal or paid orders. Reservation completion/cancellation follows linked order lifecycle.

**Payments:** POST requires order_id, amount (positive DECIMAL(18,2) string), method and payment_reference (80). ADMIN also supplies employee_id; STAFF is attributed from the authenticated session and may use CASH/CARD only. Recording employee must be active MANAGER/WAITER/CASHIER. Optional expected_table_id (positive integer or null for takeaway) is checked against the locked order's actual table before payment/replay; mismatch returns 409. It is removed from the insert data and is never stored as a payment column. Omitting the hint remains backward compatible. New payments require BILLED and amount <= locked balance. Matching reference plus matching order/employee/amount/method returns the original receipt with 200 and idempotent_replay:true; a STAFF replay must also match the actor account. Altered payload conflicts. New receipts return 201 and idempotent_replay:false. Full settlement closes the order/completes linked booking atomically. Refund/update/delete endpoints are not provided.

```json
{"order_id":1003,"employee_id":1004,"amount":"100.00","method":"CARD","payment_reference":"LOCAL-UNIQUE-RECEIPT"}
```

Examples with seed IDs are documentation only; do not run mutations against seeded history for tests. Automated tests operate solely on newly created fixtures.

## Integrity boundary

No business endpoint drops/reseeds schemas or rewrites computed totals; dedicated ADMIN staff-account and authentication endpoints manage account lifecycle. Business endpoints never delete orders/reservations/payments or reopen terminal orders. Referenced entity deletion is rejected by RESTRICT; retire menu/staff with flags. API business rules require cooperating writers to follow the parent-lock protocol. Administrative phpMyAdmin/root SQL can still bypass cross-row rules: cross-row rules require the service protocol. READ COMMITTED does not imply universal serializability. See docs/TRANSACTIONS.md and docs/VALIDATION.md for tested schedules and remaining limits.

## Role-based branch extension (2026-10-12)

This section supersedes earlier statements that authentication is unimplemented.
The original business operations remain; GET /api/employee-options and
GET /api/payments/<id>/attribution are additional role-filtered reads.
GET /api/auth/csrf, POST /api/auth/login, GET /api/auth/me and
POST /api/auth/logout provide session authentication. Login JSON fields are
username, password, role (ADMIN or STAFF); mutations require X-CSRF-Token.
Use the freshly returned token after login. Anonymous access: 401; unauthorized
role or invalid CSRF: 403. Role policy and bootstrap: docs/ROLE_AUTH_GUIDE.md.

## Employee account lifecycle extension (2026-10-14)

Five operations added: GET/POST /api/staff-accounts, PATCH
/api/staff-accounts/<employee_id>, POST /api/staff-accounts/<employee_id>/password,
and POST /api/auth/change-password. Exact fields/role rules and response behavior
are in docs/ACCOUNT_MANAGEMENT.md. Existing business operations remain. STAFF
payments may omit employee_id; the server derives it from the login and rejects
a different supplied employee. Temporary-password identities cannot use business
APIs until a successful password change followed by new login.

## Reservation day filtering and shared table display

ADMIN and STAFF can read `GET /api/reservations?date=2035-10-20&limit=100&offset=0`.
`date` is optional, strictly YYYY-MM-DD, a real calendar date in
1000-01-01 through 9999-12-30. Present-but-empty, invalid or out-of-range values
return 422 `validation_error`. Omit `date` to restore unfiltered listing;
`date=` does not clear the filter. A valid empty result is 200 `{"data":[]}`.

The backend uses local Europe/Istanbul DATETIME bounds before LIMIT/OFFSET:
`starts_at < next_day_midnight AND ends_at > selected_day_midnight`.
A previous-day booking extending into the day is included; one ending exactly
at its midnight is excluded. Ordering is `starts_at, reservation_id` with or
without the filter. The date endpoint includes all statuses; it does not itself
restrict results to active reservations.

The shared ADMIN/STAFF floor view reads all matching pages with the existing
`all()` helper, then uses only CONFIRMED/SEATED records for the green Rezerve
badge. Inactive tables remain grey; live order occupancy remains separate.
The badge represents a booking during the day, not all-day unavailability.
OFFSET pages are separate requests without a shared snapshot: concurrent writes
can cause missed/repeated records. The display is advisory; locked backend
creation checks still arbitrate conflicts. No snapshot guarantee is claimed.

## Session, CSRF and role reference

Use a cookie-preserving client: GET `/api/auth/csrf` returns
`{"data":{"csrf_token":"<TOKEN>"}}`. POST `/api/auth/login` accepts
`username`, `password`, `role` (ADMIN/STAFF), and the prelogin token in
`X-CSRF-Token`. Enter credentials privately, never in shared examples/logs.
After login use the newly returned token and the same session cookie. The
same-origin UI manages this automatically. POST/PATCH/DELETE, including login,
logout and password changes, require CSRF. Supplied Origin must match the host.
Anonymous business requests return 401 before the CSRF gate; authenticated
requests with missing/invalid CSRF return 403. A STAFF forbidden POST test needs
valid CSRF to prove role denial rather than only CSRF denial.

| Operation | ADMIN | STAFF |
| --- | --- | --- |
| GET tables / availability / reservations | Yes | Yes |
| POST/PATCH/cancel reservations | Yes | Yes |
| POST tables; PATCH table settings | Yes | No (403) |
| Customer list/detail/create | Yes | Yes |
| Customer update/delete; employee/account management; reports | Yes | No (403) |
| Menu item list/detail | Yes | Yes |
| Menu mutations/image upload | Yes | No (403) |

STAFF cannot open the customer management or menu management pages even though
customer reads/creation and menu reads support its workflow APIs. STAFF identity
requires an active linked WAITER/CASHIER; temporary-password users must change
password and log in again before business access.

POST `/api/tables` example:

```json
{"table_number":12,"capacity":4,"is_active":true}
```

201 example (generated ID is illustrative):

```json
{"data":{"table_id":123,"table_number":12,"capacity":4,"is_active":1}}
```

422 `validation_error` rejects missing/unknown/invalid fields; 409 `conflict`
rejects duplicate table_number through the database UNIQUE constraint. Reservation
capacity/inactive/overlap rejection uses 409 `business_conflict`; invalid input
uses 422 `validation_error`. Duplicate customer email is 409 `conflict`.
Errors use `{"error":{"code":"<CODE>","message":"<LOCALIZED_MESSAGE>"}}`.
Successful reservation POST is 201 with the generated reservation row in `data`,
not a nested customer response. These examples do not imply seed IDs exist.

For safe installation and conditional migration decisions use
[TEAM_SETUP](docs/TEAM_SETUP.md). The built-in base MariaDB schema already has
image_path; migration 003 must not be applied blindly. API startup performs no
migration. Current mock/DOM regression results do not certify live database,
concurrency or browser behavior for the rebuilt features.


## Atomic order-line editor

`PUT /api/orders/{id}/items` requires the normal authenticated ADMIN/STAFF session
and CSRF token. The body contains no order/table/customer/employee identity fields:

```json
{
  "expected_items": [
    {"line_number": 1, "quantity": 2, "menu_item_id": 3, "unit_price": "20.00"}
  ],
  "items": [{"line_number": 1, "quantity": 3}],
  "additions": [{"menu_item_id": 7, "quantity": 1}]
}
```

Both existing-line arrays must cover every current line exactly once. A desired
quantity of zero deletes a line; positive quantities are limited to 999. Additions
use the existing create-item validator (at most 100 additions). The expected
snapshot includes identity, quantity and captured price to detect changed/reused
line numbers. Its prices are only compared, never written. Stale snapshots return
409; malformed/duplicate fields return 422. Empty arrays are valid for empty orders.

The order/table parent locks serialize edits with billing and payment. Only OPEN
orders with no payment records accept changes. The same unpaid rule applies to
existing single-line endpoints. Existing prices and notes remain untouched;
new lines use existing database price/total triggers. The complete edit is one
request transaction: a later invalid addition rolls back earlier removals and
updates. Response `data` is the refreshed existing order detail, not a new order.
No database migration is required.
# ADMIN order-creator display (2026-10-19)

`GET /api/orders` includes nullable `order_employee_name` for ADMIN only. It is
the employee referenced by `Orders.employee_id`, not the employee who received a
payment. STAFF response fields remain unchanged. Missing/blank names display as
`Not set` in the ADMIN UI (`Belirtilmemiş` in the Turkish interface). No schema migration is required.
