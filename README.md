# TURQUOISE — Restaurant Management System

TURQUOISE is a web application for running a Turkish restaurant in New York: tables, orders, reservations,
payments, the menu, staff and sales reports. It runs locally with a Flask backend and a MariaDB database.

## Features

- **Role-based access.** Two account types. The *Manager* sees Overview, Sales reports, Menu, Employees and
  Customers in addition to the service pages. The *Waiter / Cashier* sees only Tables, Orders, Reservations and
  Payments. The backend enforces every permission; hiding a menu item is not the only protection.
- **Tables.** A live floor plan: free, occupied and reserved tables, how long a party has been seated, the
  waiter, the running bill and the next booking.
- **Orders.** Open an order on a table, add items from the menu, change quantities, prepare the bill. Item
  prices are copied into the order when added, so later menu price changes do not alter existing bills.
- **Reservations.** Bookings by date and time with table capacity and overlap checks.
- **Payments, including pay by items.** A bill can be paid in full, by a custom amount, or *by items*: each
  guest pays for the dishes they had, with a quantity stepper per line. Paid lines show who took the payment
  and how ("Paid · Card · Büşra"). Payments can never exceed the balance; the bill closes and the table becomes
  free when the balance reaches zero.
- **Sales reports and Overview.** Today's figures, revenue by day and by category, top items, payment methods.
- **English / Turkish with a currency rate.** An EN | TR switch on every page. Menu items have English and
  Turkish names. Amounts are stored in US dollars; in Turkish the screens show Turkish lira (₺) at a rate the
  manager sets (Exchange rate / Döviz kuru; the default is 1 $ = 51 ₺). Changing the rate never changes stored
  dollar amounts.
- **Menu photos.** The manager can upload a photo for each menu item (PNG, JPEG or WebP). Sources of the bundled
  photos are listed in `docs/GAZIANTEP_IMAGE_CREDITS.md` and on the Photo credits page
  (`backend/app/static/uploads/menu/gaziantep/credits.html`).
- **Accounts.** The manager creates waiter accounts; new users must change their temporary password at first
  sign-in.

## Technologies

- **Backend:** Python 3.12, Flask 3.1, PyMySQL (parameterized SQL, explicit transactions and row locks),
  Jinja2 templates, Pillow for photo checks.
- **Frontend:** HTML, CSS and plain JavaScript modules (no framework, no build step), responsive down to phone
  width.
- **Database:** MariaDB 10.4–10.11 (also XAMPP); a MySQL 8 variant of the schema is included.
- **Tests:** Python `unittest` (unit and MariaDB integration tests) and Node.js `node:test` for the frontend.

## Database summary

Database `restaurant_management_db` (utf8mb4):

| Object | Count | Notes |
|---|---|---|
| Tables | 13 | Customers, Employees, Restaurant_Tables, Reservations, Reservation_Orders, Menu_Items, Orders, Order_Items, Payments, Payment_Items, Payment_Actors, User_Accounts, Exchange_Rates |
| Views | 3 | `v_order_balances`, `v_daily_sales`, `v_order_total_audit` |
| Triggers | 9 | Order totals are maintained by triggers on Order_Items; item lines of billed orders are frozen; item payments are validated (no line paid twice, amount = quantity × price) |
| Foreign keys | 16 | All `ON DELETE RESTRICT` |
| CHECK constraints | 44 | Quantities, prices, amounts, statuses, time ranges, order type/table rules |

The schemas are `database/schema_mariadb.sql` (MariaDB) and `database/schema.sql` (MySQL 8); the ER diagram is
in `docs/diagrams/ER_DIAGRAM.md`. Migrations in `database/migrations/` each come with preflight, status, verify
and (where possible) rollback scripts:

| Migration | Adds |
|---|---|
| 001 | User accounts and payment actors (who recorded each payment) |
| 002 | Required password change at first sign-in |
| 003 | Menu item photo path |
| 004 | Turkish menu names and the exchange rate table |
| 005 | Item-based payments (`Payment_Items` and its two triggers) |

The base schemas already include 003–005; a fresh installation runs the schema, the demo seed and migrations
001–002.

## Project submission

This project was submitted for the *Data Science & Data Management and File Structures* course at Hasan
Kalyoncu University, Faculty of Engineering, Department of Software Engineering (December 2026). The
`submission/` folder holds the files handed in:

- [`Project_Report.pdf`](submission/Project_Report.pdf): the full project report
- `README.pdf`: installation and run guide; `LOGIN.txt`: the app address and the two demo accounts
- `Database.sql`: the complete demo database (schema, views, triggers and data)
- `ER_Diagram.png`, `EER_Diagram.png`, `Relational_Schema.png`: the database design diagrams
- `select_queries.sql`, `dml_operations.sql`: example SELECT queries and INSERT / UPDATE / DELETE operations
- `Test_Cases.pdf` and `Screenshots/`: test cases and screenshots of the running application

The demo accounts and passwords in `LOGIN.txt` belong only to the sample database in `Database.sql`.

**Team:** Tuana Simitçi, Başak Çetin, Canberk Büyükbayram, Nisan Küçük

**Instructor:** Asst. Prof. Dr. Shahaboddin Daneshvar

## Repository structure

```
Restaurant-Management-System/
├── backend/
│   ├── app/            Flask app: routes, services, authorization, translations
│   │   ├── templates/  sign-in, application shell, password and access-denied pages
│   │   └── static/     JavaScript modules, CSS, fonts, images and menu photos
│   ├── manage.py       local commands (generate-secret, create-account)
│   └── run.py          starts the app
├── database/           schemas, demo seed, migrations, SQL query examples
├── docs/               design notes, ER diagram, transactions, test results, photo credits
├── submission/         files handed in for the course (report, SQL, diagrams, screenshots)
├── tests/              unit, integration and frontend tests
└── tools/              fresh-install tool, launcher, backup and translation tools
```

## Running it locally

1. Install MariaDB 10.4–10.11 (or XAMPP) and Python 3.12.
2. Create a fresh database with the guarded installer `tools/install_baseline.py` (it runs in check-only mode
   first and refuses an existing database). Step-by-step instructions for Windows and macOS are in
   `DATABASE_SETUP.md` and `docs/TEAM_BASELINE_SETUP.md`. Load SQL files only with
   `--default-character-set=utf8mb4`.
3. Create a database user for the app with `SELECT, INSERT, UPDATE, DELETE` on `restaurant_management_db`
   (the app refuses to run as `root`).
4. Create the virtual environment and install the packages:

   ```bash
   python3.12 -m venv .venv
   .venv/bin/python -m pip install -r backend/requirements.txt
   ```

   (Windows: `py -3.12 -m venv .venv` and `.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt`.)
5. Copy `backend/.env.example` to `backend/.env`, fill in `DB_USER` and `DB_PASSWORD`, and let the app write a
   random secret key: `.venv/bin/python backend/manage.py generate-secret`. Keep `DB_NAME=restaurant_management_db`.
   `backend/.env` is ignored by Git; never commit it.
6. Start the app with `.venv/bin/python backend/run.py` and open `http://127.0.0.1:5000/login` (the port is
   `FLASK_PORT` in `backend/.env`; on macOS use another port such as 5001, because AirPlay uses 5000).
7. A fresh installation has no login accounts. Create the first manager account with
   `.venv/bin/python backend/manage.py create-account --role ADMIN` (it asks for the username and a password of
   12–256 characters). The manager then creates waiter accounts in the app under Employees.

The app binds to `127.0.0.1` only; do not expose it to the Internet.

## Tests

```bash
PYTHONPATH=backend:. .venv/bin/python -m unittest tests/unit/test_*.py
node --test tests/frontend/*.test.mjs
.venv/bin/python tests/static_schema_check.py
.venv/bin/python tools/sync_translations.py --check
```

`tests/integration/test_item_payments_mariadb.py` starts its own throwaway MariaDB server
(`MARIADB_BIN_DIR=<path to MariaDB bin> PYTHONPATH=backend:. .venv/bin/python -m unittest tests/integration/test_item_payments_mariadb.py`).
Run integration tests only against a test database, never against real restaurant records.

## Maintaining translations

`backend/app/translations.json` is the source catalog. After editing it, run
`python tools/sync_translations.py` to regenerate the JavaScript catalog
(`backend/app/static/js/translations.js`), then `python tools/sync_translations.py --check` and the frontend tests.
Database names, product codes and amounts are not translated.
