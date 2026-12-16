# Reservations with an existing or a new customer

ADMIN and STAFF can choose either of two customer options in the same
reservation form. When the form is opened from a table card, the table and date
are carried over. The edit form keeps using the existing customer; PATCH never
creates a new customer.

## Interface

- **Existing customer:** choosing a customer is required; the new-customer fields
  are hidden and disabled. Only `customer_id` is sent.
- **New customer:** only first name, last name and phone are shown; first and last
  name are required, phone is optional. The reservation create/edit form has no
  email field, and no email is added to the new-customer payload. The existing
  customer selection is hidden/disabled. Only `new_customer` is sent.
- Switching the option does not create a record by itself. Values entered for the
  other option are not added to the payload. Empty optional fields become null.
- The table, party size, start/end dates and times are kept. The current
  availability queries are advisory only; they do not replace the backend checks.
- Cancel sends nothing. While Save is in progress, the shared form helper blocks a
  second submission. On error, the message stays in the form and the controls are
  enabled again.
- On success the current screen reloads. Customer lists are read from the API
  again whenever they are opened; the customer list of an earlier form is not used
  as a persistent cache.

## Request contract

`POST /api/reservations` requires a valid session and `X-CSRF-Token`. Exactly one
of the customer options must be present; both together, or neither, returns 422.
`customer_id` must be a positive integer. `new_customer` is a JSON object:

| Field | Rule |
| --- | --- |
| `first_name` | Required, non-empty text after trimming, at most 80 characters |
| `last_name` | Required, non-empty text after trimming, at most 80 characters |
| `phone` | Optional; null or non-empty text, at most 25 characters |
| `email` | Optional; null or a valid address, at most 254 characters |

This table is the API contract. The reservation interface does not send `email`;
the backend stores NULL by its current default. The email field of the separate
customer management screen and the `Customers.email` column are kept.

Unknown fields are rejected. Shared fields besides the customer option:
`table_id`, `starts_at`, `ends_at`, `party_size`; optionally `notes`.
Times mean local Europe/Istanbul DATETIME values with whole seconds and no offset.
See the [API documentation](../API_DOCUMENTATION.md) for examples and the error
contract.

## One transaction

The existing decorator opens the transaction; session/permission checks and route
validation finish within the same request, before the INSERTs. Service order:

1. If a new customer was chosen, INSERT into Customers; skipped for an existing customer.
2. Lock the target Restaurant_Tables row with SELECT ... FOR UPDATE.
3. Check end > start, active table, capacity, customer and time overlap.
4. INSERT into Reservations and read back the new reservation.
5. A single commit in the decorator; a full rollback on any error.

CONFIRMED/SEATED intervals block overlaps; CANCELLED ones do not. Time intervals
are half-open; one that starts at the moment another ends does not overlap. Even if
a new customer was already inserted, a capacity, inactive-table, overlap or later
error rolls back the customer and the reservation together. Gaps in
AUTO_INCREMENT after a rollback are normal.

The existing transaction retry for 1205/1213, with at most three attempts, was not
changed. A retry runs the whole transaction again; no half-created customer is
kept. This is not an idempotency guarantee for independent HTTP retries after a
network response is lost. Do not resend a request whose outcome is unclear; check
the list first. A UNIQUE email conflict is 409; the customer is not matched
automatically.

## Permission and validation scope

The ADMIN/STAFF policies, CSRF, session checks and the error contract are kept.
This feature makes no schema, migration or database permission changes. Besides
its current authentication and listing permissions, the working account needs
INSERT on Customers/Reservations and the SELECT permissions required by the
table/customer/reservation checks. Verifying the real account/host and assessing
missing permissions is a separate, authorized setup task; no global privileges
are granted.

Unit tests check the transaction order, rollback and limited retry with fake SQL
connections; frontend tests check the customer options and double submission with a
synthetic DOM/fetch. Real MariaDB locks, concurrent requests, real permissions and
real browser behavior are not considered verified by these tests. They must be
tested separately in an approved, isolated environment. Business data and real
backups are not test fixtures.

## Shared date and asynchronous form opening

The table and reservation screens use the same `state.reservationDate` value. If no
date is selected, a form opened from a table card starts with today's date in
Europe/Istanbul; the table, date and times can be changed afterwards. Clearing the
filter in the reservation list removes the date parameter. The daily green
**Reserved** label is based only on CONFIRMED/SEATED records and does not mean the
table is occupied all day.

`reserveTable()` records the opening ID, screen, date and render version.
Navigating, changing or clearing the date, choosing another table, or an explicit
cancel/Escape invalidates the earlier opening. Double-clicking the same table does
not start a new opening; a newer table choice replaces the earlier request. A stale
response, error or finally block does not affect the new form or its button. After
a failure or cancel the form can be opened again. The cancel is logical: GET
requests already started may finish, but their results cannot open a form;
cancelling writes no data. The existing reservation editing and double-submission
protections still apply.

[TEAM_SETUP](TEAM_SETUP.md) is the current source for private settings,
account/host permissions and the conditional migration checks. Creating a new
customer uses the single POST /reservations, not a separate POST /customers; this
atomicity is not idempotency for network retries. Multi-page OFFSET reads do not
share a snapshot. The service under the table lock decides the final availability;
the backend cannot be bypassed by relying on the interface indicator.
