# Restaurant Management Database Design

## Design result

The schema contains the eight required core relations and one optional 1:1 relationship relation, Reservation_Orders. It uses explicit keys, InnoDB foreign keys, row-level checks, historical item prices, and trigger-maintained order totals. ER and EER drafts are under `docs/diagrams`; the complete relational schema is in `docs/RELATIONAL_SCHEMA.md`. SQL is in `database/schema.sql`.

This is a database design baseline. Cross-row business rules have specified transaction contracts for the next implementation phase. They must not be mistaken for constraints already enforced by the DDL.

## Conceptual entities and cardinalities

| Relationship | Participation of one left entity | Participation of one right entity | Mapping |
|---|---|---|---|
| Customer makes Reservation | 0..N reservations | Exactly 1 customer | NOT NULL Reservations.customer_id FK |
| Restaurant Table receives Reservation | 0..N reservations over time | Exactly 1 table | NOT NULL Reservations.table_id FK |
| Customer places Order | 0..N orders | 0..1 customer (anonymous permitted) | Nullable Orders.customer_id FK |
| Restaurant Table hosts Order | 0..N orders over time | Exactly 1 for DINE_IN, 0 for TAKEAWAY | Nullable FK + discriminator CHECK |
| Employee handles Order | 0..N orders | Exactly 1 handling employee | NOT NULL Orders.employee_id FK |
| Order contains Order Item | 0..N while OPEN; 1..N before billing | Exactly 1 owner order | Identifying FK in composite PK |
| Menu Item appears in Order Item | 0..N lines | Exactly 1 menu item | NOT NULL menu_item_id FK |
| Order receives Payment | 0..N payments | Exactly 1 order | NOT NULL Payments.order_id FK |
| Employee records Payment | 0..N payments | Exactly 1 recording employee | NOT NULL Payments.employee_id FK |
| Reservation is fulfilled by Order | 0..1 order | 0..1 reservation | Reservation_Orders: PK + UNIQUE + two FKs |

Order_Item is an existence-dependent weak entity identified by owner order_id plus partial key line_number. Menu_Item is a separate strong entity. The order/menu M:N association is resolved through order lines, with quantity, snapshot price, and notes. The same menu item can appear more than once in an order with different notes or prices; `(order_id, menu_item_id)` is deliberately not unique.

EER specialization: Order has disjoint, total, attribute-defined subtypes DineIn_Order and Takeaway_Order using order_type. All superclass attributes are inherited. Only DineIn_Order participates in the table relationship. Chapter 9 option 8C maps this into a single Orders table with a discriminator and a CHECK. This avoids unnecessary subtype tables while including an applicable EER model. It is a documented design assumption, not an instructor demand for takeaway service. Employee role alone does not justify extra subtype relations with no distinct attributes or behavior.

## Data dictionary

Types/nullability/defaults below match schema.sql. All IDs use BIGINT UNSIGNED; primary IDs auto increment except the two composite/association relations. All foreign key column types match their referenced keys. `NN` means NOT NULL; `NULL` means optional. Descriptions and notes contain a single text value, not lists of business entities.

### Customers

| Column | Type | Null/default | Meaning |
|---|---|---|---|
| customer_id | BIGINT UNSIGNED | NN, AUTO_INCREMENT | PK |
| first_name | VARCHAR(80) | NN | Nonblank given name |
| last_name | VARCHAR(80) | NN | Nonblank surname |
| phone | VARCHAR(25) | NULL | Single contact number; not unique |
| email | VARCHAR(254) | NULL, UNIQUE | Optional unique email; not a formal nullable candidate key |
| created_at | DATETIME | NN, CURRENT_TIMESTAMP | Creation time |

Multiple NULL emails are permitted by MySQL. Normalize email input to a consistent convention in Flask later; this schema uses a case/accent-insensitive database collation. Names are not identifiers. Format validation belongs to the later interface and must not reject legitimate names.

### Restaurant_Tables

| Column | Type | Null/default | Meaning |
|---|---|---|---|
| table_id | BIGINT UNSIGNED | NN, AUTO_INCREMENT | PK |
| table_number | SMALLINT UNSIGNED | NN, UNIQUE | Positive visible number; alternate candidate key |
| capacity | SMALLINT UNSIGNED | NN | 1..100 seats |
| is_active | BOOLEAN | NN, TRUE | Boolean CHECK; administrative availability |

Availability is computed from reservations and live orders; no duplicate `is_reserved` flag is stored. Deactivation and capacity reduction need the transaction checks below.

### Employees

| Column | Type | Null/default | Meaning |
|---|---|---|---|
| employee_id | BIGINT UNSIGNED | NN, AUTO_INCREMENT | PK |
| employee_code | VARCHAR(30) | NN, UNIQUE | Nonblank stable alternate candidate key |
| first_name, last_name | VARCHAR(80) each | NN | Nonblank names |
| role | VARCHAR(20) | NN | MANAGER, WAITER, CASHIER, CHEF |
| email | VARCHAR(254) | NULL, UNIQUE | Optional email |
| hired_on | DATE | NN | Employment start date |
| is_active | BOOLEAN | NN, TRUE | Boolean CHECK |

Roles describe restaurant work. Application authentication and access permissions require separate decisions in the application phase. The first design assumes a single primary job role per employee, without role-dependent salary or permissions stored in the row.

### Menu_Items

| Column | Type | Null/default | Meaning |
|---|---|---|---|
| menu_item_id | BIGINT UNSIGNED | NN, AUTO_INCREMENT | PK |
| item_code | VARCHAR(30) | NN, UNIQUE | Nonblank stable alternate candidate key |
| item_name | VARCHAR(120) | NN | Nonblank display name; names may repeat |
| description | VARCHAR(500) | NULL | Optional description |
| category | VARCHAR(60) | NN | Nonblank category label |
| image_path | VARCHAR(255) | NULL | Relative path to a validated local menu image; uploads are not stored in Git |
| current_price | DECIMAL(10,2) | NN | Strictly positive final price |
| is_available | BOOLEAN | NN, TRUE | Whether new order lines may use the item |

Category has no separate attributes or category-dependent business facts in this scope, so a category label does not create a transitive dependency. If category metadata is added, introduce Menu_Categories and a FK instead of copying metadata across items. Current price is a present fact, not the source for recalculating old bills.

### Reservations

| Column | Type | Null/default | Meaning |
|---|---|---|---|
| reservation_id | BIGINT UNSIGNED | NN, AUTO_INCREMENT | PK |
| customer_id | BIGINT UNSIGNED | NN | FK Customers |
| table_id | BIGINT UNSIGNED | NN | FK Restaurant_Tables |
| starts_at, ends_at | DATETIME each | NN | Half-open booking interval; ends_at > starts_at |
| party_size | SMALLINT UNSIGNED | NN | 1..100; table capacity checked transactionally |
| status | VARCHAR(20) | NN, CONFIRMED | CONFIRMED, SEATED, COMPLETED, CANCELLED, NO_SHOW |
| notes | VARCHAR(500) | NULL | Optional single text value |
| created_at | DATETIME | NN, CURRENT_TIMESTAMP | Creation time |

CONFIRMED and SEATED block overlapping intervals. COMPLETED, CANCELLED, NO_SHOW do not block future availability. Back-to-back intervals are legal. A UNIQUE(table_id, starts_at) would reject only identical starts, not general overlap, and is not used as a false solution.

### Orders

| Column | Type | Null/default | Meaning |
|---|---|---|---|
| order_id | BIGINT UNSIGNED | NN, AUTO_INCREMENT | PK |
| customer_id | BIGINT UNSIGNED | NULL | FK Customers; unknown walk-in customer |
| table_id | BIGINT UNSIGNED | NULL | FK Restaurant_Tables; required only for DINE_IN |
| employee_id | BIGINT UNSIGNED | NN | FK Employees; handling employee |
| order_type | VARCHAR(20) | NN, DINE_IN | DINE_IN or TAKEAWAY |
| status | VARCHAR(20) | NN, OPEN | OPEN, BILLED, CLOSED, CANCELLED |
| ordered_at | DATETIME | NN, CURRENT_TIMESTAMP | Order creation time |
| closed_at | DATETIME | NULL | Required and >= ordered_at only when CLOSED |
| total_amount | DECIMAL(18,2) | NN, 0.00 | Nonnegative derived cache, initialized and maintained by triggers |

Lifecycle: OPEN -> BILLED -> CLOSED; OPEN or unpaid BILLED -> CANCELLED. CLOSED/CANCELLED are terminal. BILLED items are frozen. Payment state is derived from the payment sum and balance view, not copied into a second `payment_status` column. Allowed transition sequences and settled balances require transactional enforcement later; the CHECK only limits status values and the relationship between status and closed_at.

### Order_Items

| Column | Type | Null/default | Meaning |
|---|---|---|---|
| order_id | BIGINT UNSIGNED | NN | Owner FK and first PK part |
| line_number | SMALLINT UNSIGNED | NN | Positive partial key and second PK part |
| menu_item_id | BIGINT UNSIGNED | NN | FK Menu_Items |
| quantity | SMALLINT UNSIGNED | NN | 1..999 |
| unit_price | DECIMAL(10,2) | NN, 0.00 before trigger | Positive immutable sale-time snapshot |
| notes | VARCHAR(500) | NULL | Line preparation instructions |

The insert trigger replaces the placeholder or caller-supplied price with the current available menu price. The update trigger rejects changes to both PK parts, menu_item_id, or unit_price. A changed menu choice requires delete + new line on an OPEN order. Quantity and notes may change while OPEN. No persisted `line_total` column: compute quantity * unit_price in queries.

### Payments

| Column | Type | Null/default | Meaning |
|---|---|---|---|
| payment_id | BIGINT UNSIGNED | NN, AUTO_INCREMENT | PK |
| order_id | BIGINT UNSIGNED | NN | FK Orders |
| employee_id | BIGINT UNSIGNED | NN | FK Employees; recording employee |
| amount | DECIMAL(18,2) | NN | Strictly positive payment amount |
| method | VARCHAR(20) | NN | CASH, CARD, BANK_TRANSFER |
| payment_reference | VARCHAR(80) | NN, UNIQUE | Nonblank alternate candidate key and retry idempotency key |
| paid_at | DATETIME | NN, CURRENT_TIMESTAMP | Recorded payment time |

Multiple payments per order support split/partial payment. Only successful payments are recorded; payment gateway integration is outside scope. Payment rows must be append-only through the later runtime interface. Refunds and voids require a future ledger extension; DELETE is not a refund.

### Reservation_Orders

| Column | Type | Null/default | Meaning |
|---|---|---|---|
| reservation_id | BIGINT UNSIGNED | NN, PK | FK Reservations; at most one fulfillment |
| order_id | BIGINT UNSIGNED | NN, UNIQUE | FK Orders; at most one originating reservation |

Both columns are candidate keys. No row means no reservation fulfillment. A linked order must be DINE_IN and match the booking's customer and table; this cross-relation predicate is a later transactional rule. Moving a linked order to another customer/table or modifying its booking must use the same rule.

## Keys, referential actions, and domains

- Every table has a PK. Optional unique emails are uniqueness constraints, not formal nonnullable candidate keys.
- All foreign keys use RESTRICT for both DELETE and UPDATE. Stable IDs are immutable by application contract. Referenced customers, tables, employees, menu items, reservations, orders, and payment history cannot disappear by cascade.
- Order items are deleted explicitly while OPEN. No ON DELETE CASCADE is used because child trigger events would not be fired by a MySQL FK cascade. Do not use TRUNCATE or REPLACE to bypass intended event coverage.
- NULL means an optional contact detail, absent notes, unknown walk-in customer, absent takeaway table, or an order not yet closed. NOT NULL plus CHECK avoids accidental UNKNOWN acceptance for mandatory values.
- DECIMAL preserves monetary exactness; FLOAT/DOUBLE are not used. Numeric bounds prevent invalid seats, quantities, prices, and amounts. The total column has more precision than price to accommodate many lines; overflow fails in strict mode.
- utf8mb4 supports international text. Business codes/references use the inherited case/accent-insensitive uniqueness policy; do not treat differently cased receipt references as different receipts.
- CHECK enforcement requires MySQL 8.0.16 or later. MySQL does not provide SQL-standard CREATE ASSERTION here; row checks do not replace cross-row checks.

## Enforcement matrix

| Rule | Phase 1 enforcement | Additional implementation requirement |
|---|---|---|
| Identity and FK existence | PK/FK/UNIQUE/NOT NULL | None for structural existence |
| Positive money/quantity/capacity | CHECK | Validate usable input for clear UI messages |
| Nonblank names/codes | CHECK | Trim/normalize input |
| Valid reservation interval | CHECK | Validate requested future operational date |
| DINE_IN table / TAKEAWAY no table | CHECK | Active table and occupancy rules |
| Item price snapshot, OPEN-only edits | BEFORE triggers | Transaction boundaries and rollback |
| Total after item insert/update/delete | AFTER triggers, atomic deltas | Restrict runtime writes to total; audit invariant |
| Reservation overlap/capacity/activity | Designed, not enforced by DDL | Serialized table-lock transaction below |
| Linked booking/order customer and table match | Designed, not enforced by DDL | Transactional link and mutation validation |
| One live order per physical table | Designed, not enforced by DDL | Lock Restaurant_Tables row, check OPEN/BILLED orders |
| Active handling/recording employee | Designed, not enforced by DDL | Validate on creation; preserve historical rows after deactivation |
| Legal order transitions; nonempty billed order | Designed, not enforced by DDL | Lock order, check lines/current status |
| Partial payments cannot exceed bill | Designed, not enforced by DDL | Serialized payment transaction below |
| CLOSED implies fully paid | Designed, not enforced by DDL | Close in the payment transaction only after equality |
| Payment immutability and retry safety | UNIQUE reference partly enforced | Append-only privileges; duplicate retry result validation |

The schema is not a production-complete business-rule boundary yet. Direct privileged SQL can violate designed semantic rules or overwrite total_amount. Phase 2 must implement the transaction layer and privilege script before claiming these rules enforced. An administrative user can always alter schema/triggers; that is not a supported application path.

## Transaction contracts for later implementation

### Reserve, reschedule, seat, and administer a table

1. Begin a transaction using READ COMMITTED for the business service. Lock the relevant Restaurant_Tables row with SELECT ... FOR UPDATE before checking bookings/occupancy. For a move, lock both old/new table IDs in ascending order.
2. Re-read active flag and capacity. Reject party_size > capacity. For CONFIRMED/SEATED reservations, find other blocking rows where `existing.starts_at < requested.ends_at AND existing.ends_at > requested.starts_at`; exclude the current reservation ID on update. Use a current locking read of matching reservations.
3. All writers (including cancellation/reactivation, seating, live-order creation/closure, capacity changes, table deactivation) follow this table-row lock protocol. Capacity reduction must validate still-relevant blocking reservations; deactivation must reject outstanding bookings/live orders or explicitly resolve them first.
4. Insert/update only if checks pass, commit; otherwise roll back. Empty search results alone do not protect against concurrent insertions: the parent table row is the shared serialization point.
5. For fulfillment, lock table first, then order/reservation rows in a documented consistent order, validate DINE_IN/customer/table equality, insert Reservation_Orders, and set reservation SEATED. Completion updates reservation and closes the order atomically. Linked attributes cannot be changed independently.

Reservations plan time windows; live occupancy also checks OPEN/BILLED orders and staff-confirmed seating. A reservation interval alone does not prove a currently occupied table is free.

### Create/change/bill an order

1. Begin transaction; lock table if DINE_IN, then Orders. Validate active employee and current state. Assign a unique line_number within the locked order (do not run MAX+1 outside the transaction).
2. Insert/change/delete OPEN lines. The BEFORE trigger locks the owner order and captures available menu price on insert with a shared menu lock. AFTER triggers apply `+new`, `-old+new`, or `-old` to the total. These are atomic deltas, avoiding snapshot-based SUM recalculation races.
3. Billing locks the same order, requires at least one line, audits total, and changes OPEN to BILLED. The frozen bill can accept payments. No item edit or historical-price change is allowed afterwards.
4. Commit all order creation/lines together; failure rolls back both lines and total. Order/table locks, line locks, and menu locks can deadlock; keep transactions short and retry the whole operation after rollback.

### Record payment and close bill

1. Begin transaction; lock table first when closure affects dine-in occupancy, then Orders FOR UPDATE. Require BILLED status and active recording employee.
2. Read existing Payments for that order using a current locking read; sum the returned DECIMAL amounts. Do not depend on a stale REPEATABLE READ snapshot or a cached frontend total.
3. Resolve an existing payment_reference idempotently: same order/amount/method means return the original receipt; different request data means reject. For a new reference, require amount <= total_amount - paid_sum; insert exactly once.
4. If the new paid sum equals total_amount, set status CLOSED and closed_at, complete any linked reservation, and release occupancy on commit. Partial payments leave status BILLED. Roll back on any failure.
5. The runtime account must not update/delete payment rows, edit total_amount, or change terminal order facts. Unpaid cancellation follows the same locks; a partially paid bill cannot be cancelled without the future refund design.

## Normalization and functional dependencies

Normal forms apply to relation semantics, not merely the presence of an auto-increment ID. Analysis considers every candidate key, as Chapters 14.4 and 15 require. The logical fact relations aim for 3NF and, under the stated dependencies, BCNF. Derived caches and reporting expressions are discussed separately.

### Unnormalized example and 1NF

An order form could contain `Order(order_id, customer details, table details, employee details, {menu lines}, {payments})`. Nested line/payment collections violate 1NF. Putting both collections in one flat table repeats every line for every payment and inflates sums.

1NF stores scalar attributes and one row per fact: Customers, Restaurant_Tables, Employees, Orders, Menu_Items, Order_Items, Payments. A line's PK is `(order_id, line_number)`, and a payment has its own PK. Reservations form a separate time-window fact. No comma-separated menu IDs, payment amounts, or phone lists are used.

### 2NF and partial dependencies

Consider the teaching relation:

`OrderLineFlat(order_id, line_number, ordered_at, customer_id, customer_name, employee_id, employee_name, menu_item_id, item_name, current_price, quantity, unit_price, notes)`.

Candidate key: `(order_id, line_number)`.

- `order_id -> ordered_at, customer_id, employee_id` is a dependency on a proper subset of the key. Remove order-header attributes into Orders.
- `(order_id, line_number) -> menu_item_id, quantity, unit_price, notes` is full dependency; retain these facts in Order_Items.
- `line_number` alone has no identifying meaning across orders. `menu_item_id` does not determine historical unit_price: the same item can sell at different times/prices, even on different lines of an OPEN order after a price change.

Thus Order_Items has no nonprime attribute dependent on a proper subset of its composite key. All other fact relations have single-column candidate keys (Reservation_Orders has two distinct single-column candidate keys), so no composite-key partial dependencies remain.

### 3NF and transitive dependencies

- Do not put customer_name/email in Orders: `order_id -> customer_id -> customer facts` would be transitive.
- Do not put employee_name/role in Orders or Payments: employee_id determines these employee facts.
- Do not put item_name/current_price/category in Order_Items: menu_item_id determines current menu facts. unit_price is a line-specific historical fact, not a copied current-price dependency.
- Do not put table_number/capacity in Reservations or Orders: table_id determines these table facts.
- Do not put reservation_id together with booking-determined customer_id/table_id in Orders. That would introduce `reservation_id -> customer_id, table_id` with a nullable nonkey determinant. Reservation_Orders represents the optional relationship separately. The match constraint is documented as a cross-relation business rule, not an intra-Orders FD.
- Category and role contain no additional category/role-dependent facts in their respective relations; no lookup metadata is duplicated.

For every nontrivial intra-relation FD X -> A in the specified logical fact model, X is a superkey (hence 3NF; also BCNF). This claim depends on the documented miniworld, not on accidental uniqueness in a sample dataset. If future requirements introduce additional FDs, reanalyze them.

### Dependency inventory

Let `R - K` mean all attributes of relation R outside key K. Comma-separated RHS attributes abbreviate separate singleton FDs.

| Relation | Candidate keys | Essential FDs |
|---|---|---|
| Customers | customer_id | customer_id -> first_name, last_name, phone, email, created_at |
| Restaurant_Tables | table_id; table_number | table_id -> table_number, capacity, is_active; table_number -> table_id, capacity, is_active |
| Employees | employee_id; employee_code | employee_id -> R - employee_id; employee_code -> R - employee_code |
| Menu_Items | menu_item_id; item_code | menu_item_id -> R - menu_item_id; item_code -> R - item_code |
| Reservations | reservation_id | reservation_id -> R - reservation_id |
| Orders | order_id | order_id -> R - order_id |
| Order_Items | (order_id, line_number) | (order_id, line_number) -> menu_item_id, quantity, unit_price, notes |
| Payments | payment_id; payment_reference | payment_id -> R - payment_id; payment_reference -> R - payment_reference |
| Reservation_Orders | reservation_id; order_id | reservation_id -> order_id; order_id -> reservation_id |

Nullable unique email does not qualify as a classical candidate key across all rows. These FDs concern scalar facts within each relation; total=sum(lines), booking overlap, and payment balance are aggregate/cross-relation constraints outside an ordinary intra-relation FD test.

### Derived totals and physical redundancy

`Orders.total_amount` is a deliberate derived cache required to demonstrate the instructor's order-total trigger. Its source of truth is SUM(Order_Items.quantity * unit_price); three AFTER triggers maintain the cache, and `v_order_total_audit` exposes differences. It is redundant across relations, so its physical consistency must be controlled even though no nonkey intra-Orders determinant follows from the specified FDs. Do not describe this cache as an independent normalized business fact.

A persisted line_total would introduce the nonkey FD `(quantity, unit_price) -> line_total` into Order_Items and undermine a strict 3NF claim. It is omitted; compute the expression in queries. Balance, paid amount, and daily revenue are view results, not duplicated base facts. Derived presentation relations are not new normalized base entities.

### Chapter 15 decomposition check

Use the teaching flat order-line relation without nullable walk-in or cached attributes. Assume each illustrated row has a known customer, employee, and menu item. A minimal cover can be written with singleton RHS as:

`order_id -> ordered_at`, `order_id -> customer_id`, `order_id -> employee_id`,
`customer_id -> customer_name`, `employee_id -> employee_name`,
`menu_item_id -> item_name`, `menu_item_id -> current_price`,
`(order_id,line_number) -> menu_item_id`, `-> quantity`, `-> unit_price`, `-> notes`.

Neither attribute of `(order_id,line_number)` is extraneous in the line-specific dependencies. Header/name dependencies need no larger determinant; none of the listed singleton dependencies is inferred by the others. Closure of `(order_id,line_number)` gives all attributes of the example, so it is a key. Closure of `order_id` lacks line-specific attributes, and closure of `line_number` lacks the order header, so neither alone is a key.

Chapter 15.3's 3NF synthesis produces Orders, Customers, Employees, Menu_Items, and Order_Items, with the key retained in Order_Items. Every FD from the minimal cover can be checked inside one of these relations: dependency preservation holds for the example. To prove lossless decomposition, split out Customers on customer_id, Employees on employee_id, Menu_Items on menu_item_id, and the order header on order_id. At each binary split the intersection determines all attributes of the extracted relation; the nonadditive join criterion holds. Successive lossless splits preserve the lossless property.

This proves the illustrated decomposition, not a universal NATURAL JOIN of every application table. Independent payment and line sets must not be combined into one universal fact. Optional customer/table relationships need LEFT JOIN to retain anonymous/takeaway orders (Chapter 15.4's null/dangling-tuple considerations). Structural FKs ensure references exist; they do not make every inner join information-preserving for optional relationships.

## Views, reports, and indexes

| Object | Definition/purpose |
|---|---|
| v_order_balances | One row per order; independently summed payment amount; total minus paid sum. Negative balance exposes invalid direct writes rather than hiding them with GREATEST |
| v_daily_sales | Count and revenue of CLOSED orders by DATE(closed_at); cancelled/open/billed orders excluded |
| v_order_total_audit | Stored/computed totals and difference, including empty orders with computed zero |

Sales revenue and cash collections are distinct: sales use closed_at, collections use Payments.paid_at. Partial payments may precede closure. Popular-item revenue must join lines only to CLOSED orders and use historical price. No raw line/payment join is used to sum revenue.

Indexes cover reservation table/status/interval, customer reservation/order history, live orders by table/status, closed-order reporting, payment order/date, and menu-item sales joins. PK/UNIQUE indexes establish identity. Indexes improve access paths, not correctness; interval indexes do not enforce non-overlap. Use EXPLAIN and measured data later before adding further indexes.

## Verification status

DDL and documentation are prepared and structurally reviewed. The workspace has no detected MySQL CLI/server service, so no successful MySQL execution, live trigger results, or concurrency results are claimed. `tests/sql/schema_smoke.sql` is a runnable, rollback-based verification script, and `tests/TEST_PLAN.md` tracks negative and two-session cases. Validation on MySQL 8 remains a required next-phase gate.
