# Restaurant Management EER Diagram Draft

The full model retains all entities and relationships in ER_DIAGRAM.md. This extension adds a total, disjoint specialization of Order. A flowchart expresses the specialization explicitly because Mermaid's ER notation has no native specialization circle.

```mermaid
flowchart TD
    O["ORDER superclass<br/>order_id, customer_id, employee_id<br/>ordered_at, status, closed_at<br/>total_amount derived cache"]
    D(("d"))
    DI["DINE_IN_ORDER<br/>order_type = DINE_IN"]
    TA["TAKEAWAY_ORDER<br/>order_type = TAKEAWAY"]
    T["RESTAURANT_TABLE<br/>table_id, table_number, capacity, is_active"]
    O ==>|"total specialization by order_type"| D
    D --> DI
    D --> TA
    DI -->|"each dine-in order uses exactly 1 table; a table hosts 0..N orders over time"| T
```

- **Disjoint**: an order belongs to exactly one subtype, never both. The discriminator is single-valued.
- **Total**: every order is DINE_IN or TAKEAWAY; no other order_type is accepted.
- **Inheritance**: subtype instances share the superclass identity and all common attributes/relationships (items, handling employee, optional customer, payments).
- **Subtype relationship**: DINE_IN requires table_id; TAKEAWAY has no table relationship.
- **Mapping**: Chapter 9 section 9.2.1 option 8C: one Orders relation with a discriminator. Two CHECKs constrain membership and table participation. No separate subtype SQL tables are required.

The thick superclass edge denotes total specialization and `d` denotes disjointness, matching the concepts in Chapter 4, with Mermaid flowchart syntax as the drafting notation. This is a scoped operational assumption; additional order types require an explicit design revision.
