# Restaurant Management ER Diagram Draft

This Mermaid diagram uses Crow's Foot notation rather than the book's Chen notation. `||` = exactly one, `o|` = zero or one, `o{` = zero or many. Chapter 3 and Appendix A permit alternative notation; the accompanying cardinality matrix in DATABASE_DESIGN defines the precise participation rules.

```mermaid
erDiagram
    Customers ||--o{ Reservations : makes
    Restaurant_Tables ||--o{ Reservations : receives
    Customers o|--o{ Orders : places
    Restaurant_Tables o|--o{ Orders : hosts
    Employees ||--o{ Orders : handles
    Orders ||--o{ Order_Items : contains
    Menu_Items ||--o{ Order_Items : appears_in
    Orders ||--o{ Payments : receives
    Employees ||--o{ Payments : records
    Payments ||--o{ Payment_Items : covers
    Order_Items ||--o{ Payment_Items : paid_by
    Reservations ||--o| Reservation_Orders : fulfills
    Orders ||--o| Reservation_Orders : originates_from
    Customers {
      bigint customer_id PK
      string first_name
      string last_name
      string phone
      string email UK
      datetime created_at
    }
    Restaurant_Tables {
      bigint table_id PK
      int table_number UK
      int capacity
      boolean is_active
    }
    Employees {
      bigint employee_id PK
      string employee_code UK
      string first_name
      string last_name
      string role
      string email UK
      date hired_on
      boolean is_active
    }
    Menu_Items {
      bigint menu_item_id PK
      string item_code UK
      string item_name
      string item_name_tr
      string description
      string category
      string image_path
      decimal current_price
      boolean is_available
    }
    Exchange_Rates {
      string currency_code PK
      decimal units_per_usd
      datetime updated_at
    }
    Reservations {
      bigint reservation_id PK
      bigint customer_id FK
      bigint table_id FK
      datetime starts_at
      datetime ends_at
      int party_size
      string status
      string notes
      datetime created_at
    }
    Orders {
      bigint order_id PK
      bigint customer_id FK
      bigint table_id FK
      bigint employee_id FK
      string order_type
      string status
      datetime ordered_at
      datetime closed_at
      decimal total_amount
    }
    Order_Items {
      bigint order_id PK,FK
      int line_number PK
      bigint menu_item_id FK
      int quantity
      decimal unit_price
      string notes
    }
    Payments {
      bigint payment_id PK
      bigint order_id FK
      bigint employee_id FK
      decimal amount
      string method
      string payment_reference UK
      datetime paid_at
    }
    Payment_Items {
      bigint payment_id PK,FK
      bigint order_id PK,FK
      smallint line_number PK,FK
      smallint quantity
      decimal amount
    }
    Reservation_Orders {
      bigint reservation_id PK,FK
      bigint order_id FK,UK
    }
```

Orders.total_amount is a derived stored cache. Orders may be empty while OPEN; billing requires at least one line. Optional table participation in this general diagram is refined by the EER model: DINE_IN exactly one table, TAKEAWAY none. Nullable unique email is marked UK only to denote its SQL uniqueness constraint. Reservation_Orders represents the optional reservation/order association, not a new independent business entity.

For final submission, export a rendered diagram after schema execution and compare it with Workbench reverse engineering. This Markdown is an editable draft, not a delivered .mwb file or screenshot.
