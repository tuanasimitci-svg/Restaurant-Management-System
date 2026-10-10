# Restaurant Management Relational Schema

Notation: `PK` primary key; `AK` nonnullable alternate candidate key; `UQ?` nullable uniqueness constraint; `FK?` optional FK. Full domains and business rules are in DATABASE_DESIGN.md. Physical column names and casing match schema.sql; always use this casing on case-sensitive MySQL hosts.

```text
Customers(
  customer_id PK, first_name, last_name, phone?, email? UQ?, created_at
)
Restaurant_Tables(
  table_id PK, table_number AK, capacity, is_active
)
Employees(
  employee_id PK, employee_code AK, first_name, last_name,
  role, email? UQ?, hired_on, is_active
)
Menu_Items(
  menu_item_id PK, item_code AK, item_name, description?,
  category, current_price, is_available
)
Reservations(
  reservation_id PK, customer_id FK -> Customers.customer_id,
  table_id FK -> Restaurant_Tables.table_id,
  starts_at, ends_at, party_size, status, notes?, created_at
)
Orders(
  order_id PK, customer_id? FK? -> Customers.customer_id,
  table_id? FK? -> Restaurant_Tables.table_id,
  employee_id FK -> Employees.employee_id,
  order_type, status, ordered_at, closed_at?, total_amount [derived cache]
)
Order_Items(
  order_id PK-part FK -> Orders.order_id, line_number PK-part,
  menu_item_id FK -> Menu_Items.menu_item_id,
  quantity, unit_price [historical snapshot], notes?
)
Payments(
  payment_id PK, order_id FK -> Orders.order_id,
  employee_id FK -> Employees.employee_id,
  amount, method, payment_reference AK, paid_at
)
Reservation_Orders(
  reservation_id PK FK -> Reservations.reservation_id,
  order_id AK FK -> Orders.order_id
)
```

Order_Items PK is `(order_id, line_number)`; line_number is only unique within its owner. Reservation_Orders has one PK and one UNIQUE NOT NULL alternate key, enforcing at most one fulfillment in either direction. All FK updates/deletes use RESTRICT. All other question-mark-free columns are NOT NULL.

## Mapping rationale

- Strong entity types become relations with scalar attributes and stable primary keys (Chapter 9, step 1).
- Weak Order_Item inherits its owner's key and combines it with partial key line_number (step 2).
- Optional Reservation/Order 1:1 uses the cross-reference alternative with a PK and a UNIQUE FK (step 3).
- Customer/reservation, table/reservation, employee/order, and order/payment 1:N relationships place FKs on the N side (step 4).
- Order/menu M:N is represented by order lines; repeated occurrences are distinguished by line_number rather than collapsed into a simple unique order/menu pair (step 5 plus the weak-line model).
- Order specialization maps to one relation with order_type, total/disjoint type CHECKs, and conditional table participation (EER step 8, option 8C).
- No multivalued attribute is stored inside a scalar column. A future requirement for multiple customer phones requires a separate Customer_Phones relation (step 6), not a delimited string.
