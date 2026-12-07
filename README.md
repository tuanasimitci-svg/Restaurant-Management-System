# TURQUOISE Restaurant Management System

Bilingual source update, based on GitHub main `e1ed6a5f6b016bcac9b812aad7c017413888a052` (PR #13), with local English/Turkish UI changes prepared on 6 December 2026. This feature update is published separately from main for review.

## Features and architecture

Python 3 + Flask, HTML/CSS/Vanilla JavaScript, and MySQL/MariaDB. ADMIN manages overview, menu, staff, customers and sales reports. STAFF uses tables, orders, reservations and payments. Backend authorization remains authoritative. SQL triggers calculate order totals; payment transactions and locking remain unchanged.

- `backend/app/`: Flask factory, API routes, business services and authorization.
- `backend/app/templates/`: sign-in, application shell, password and access-denied pages.
- `backend/app/static/`: JavaScript, responsive CSS, fonts and images.
- `database/`: MySQL/MariaDB schemas, baseline sample data, SQL query examples and migrations 001–003.
- `tests/`: backend and frontend tests.
- `tools/run_project.py`: explicit, localhost-only private-env launcher.

## Language and currency display

The language selector (EN | TR) sits at the bottom of the side menu and in the top-right corner of the sign-in, password and access-denied pages. The restaurant is in New York, so amounts are always US dollars: English shows `$1,234.56`, Turkish shows `$1.234,56`. The selection is stored in a browser cookie and local storage and survives navigation/reload. Unsaved form input prompts before switching languages. Dates and duration labels follow the selected language; restaurant business timestamps remain in Europe/Istanbul.

**This is display formatting, not foreign-exchange conversion.** Both languages display the same stored numeric amounts. No exchange rate, currency column, schema change or data conversion has been introduced. Do not interpret the two displays as equivalent real-world currency values. A true multicurrency accounting system would require a separately approved design.

Customer names, product names, codes, notes and stored records are not automatically translated. Only UI labels, recognized display categories and application messages are localized. Catalogs: `backend/app/translations.json` (Jinja) and `backend/app/static/js/translations.js` (JavaScript).

## Open in VS Code

Choose File > Open Folder and select this folder (the one containing this README). The source files keep their original extensions. A Git clone includes history; the optional Desktop ZIP is a source-only export. Virtual environments, private `.env` files, real database dumps and credentials are excluded.

## Python setup — Windows

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
.\.venv\Scripts\python.exe tools\run_project.py --env-file "C:\PRIVATE\turquoise.env" --check
.\.venv\Scripts\python.exe tools\run_project.py --env-file "C:\PRIVATE\turquoise.env" --port 5002
```

## Python setup — macOS / Linux

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
.venv/bin/python tools/run_project.py --env-file "$HOME/.config/turquoise/app.env" --check
.venv/bin/python tools/run_project.py --env-file "$HOME/.config/turquoise/app.env" --port 5002
```

Open `http://127.0.0.1:5002/login`. The launcher never installs, seeds, migrates or resets a database. It verifies the connection with a read-only transaction before starting Flask. It refuses root SQL credentials. Keep the server on localhost; do not expose Flask to the public Internet.

## Private environment configuration

Create the real configuration **outside this source folder and outside OneDrive/Git**. Use the existing assigned developer credentials for the shared database; do not create a replacement account or use another developer's credentials.

```dotenv
DB_PROFILE=tailscale-shared
DB_HOST=100.100.66.119
DB_PORT=13316
DB_NAME=turquoise_shared_db
DB_USER=YOUR_ASSIGNED_USER
DB_PASSWORD=YOUR_PRIVATE_PASSWORD
SECRET_KEY=YOUR_PRIVATE_RANDOM_SECRET_OF_AT_LEAST_32_CHARACTERS
```

These are placeholders, not working secrets. Tailscale must be connected. For an independent local database, use the documented `local` profile, `DB_NAME=restaurant_management_db` and your own host/port/user. Do not point setup commands at the recovered/shared databases.

## SQL and database safety

The SQL files in this export are source definitions and synthetic examples, **not a current full backup of the shared database**. No live dump or password hash is distributed here.

- Existing database: configure the connection only. **Do not rerun schema, seed or migrations.**
- New isolated installation: follow `docs/TEAM_BASELINE_SETUP.md` and `DATABASE_SETUP.md`; use `tools/install_baseline.py` in its default check mode first. It refuses an existing database. Choose the schema for your actual engine.
- Migrations 001–003 are conditional; the baseline already includes their required structure. Inspect status/preflight checks before applying anything.
- Item-based payments (migration 005, `Payment_Items`) split a bill by order lines; amount payments keep working.
- MySQL 8/macOS have not been live-tested by this local bilingual change; MariaDB tests do not certify them.

## Verification

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests/unit -q
node --test tests/frontend/*.test.mjs
```

`docs/VALIDATION.md` records the actual checks for this source update. SQL writes are not needed for language checks. Browser visual validation is separate from mocked DOM and HTTP tests. Never run write tests against the shared restaurant records.

The Git history retains previous release documentation; earlier baseline publishing notes do not describe this feature update. Keep individual work on feature branches and review PRs before integrating it; this branch does not include teammates' unshared local work.

## Gaziantep menu update — 6 December 2026

Nine new traditional dishes/drinks were added to the existing shared database after explicit owner approval. Ten previous products were hidden from new sales; their IDs, names, prices, categories and historical order/payment references were kept. A verified private full SQL dump was taken outside OneDrive and Git before the transaction. No schema migration was applied.

The UI displays real, locally served photographs in the ADMIN menu list and both roles' order composers. Categories are translated using display aliases, including legacy `Starter`, `Main`, `Dessert`, `Drink`; filter values stay unchanged. Category sections scroll vertically and retain their quantity selections. Invalid/broken paths show a placeholder. Wikimedia Commons source/author/license details are in `docs/GAZIANTEP_IMAGE_CREDITS.md` and the accessible Photo credits link. These are representative dish photographs, not photos of TURQUOISE's actual service.

`database/data_updates/gaziantep_menu_proposal.json` records the approved products and sample prices. The SQL files marked REFERENCE_ONLY deliberately stop with SIGNAL and must not be imported again. They are not a replacement for the baseline installer or a full live database backup. A new isolated baseline installation retains its original sample menu until a separately reviewed data update is performed.

## Expanded restaurant menu and order composer — 7 December 2026

The order creation/edit dialog uses up to 96% of screen width and 94% of dynamic viewport height. Product photos are compact (64 px desktop, 48 px narrow screens); the summary and submit/cancel controls live outside the scrollable product/form body. The creation action is explicitly labeled Create order / Siparişi Oluştur. Shared confirmation, customer and information dialogs retain the default layout.

Twenty additional basic/regional products are proposed in `database/data_updates/expanded_menu_proposal.json`, including water, cola, gazoz, mineral water, hot drinks, soups, starters, salad, kebabs, pide and desserts. Hot/Cold/Soft Drinks have Turkish display translations. The proposal status explicitly records whether the owner has approved and applied it. The archived REFERENCE_ONLY SQL files are blocked by SIGNAL and must not be directly imported. No existing product, historical order, payment, user or database schema is changed by this frontend update.

All 29 menu photographs have source/author/license information in `docs/GAZIANTEP_IMAGE_CREDITS.md` and the Photo credits page. Any deployed records still require their approved database INSERT operation; local photos and a proposal alone do not populate the shared database. Prices are configured sample amounts; currency selection does not convert exchange rates.

The 20-product expansion was approved and applied on 7 December 2026 in one transaction. The shared menu now contains 29 active products and 10 retained hidden historical products (39 total menu rows). Existing products, orders, payments and accounts were preserved. Total database rows changed from 113 to 133 solely through these twenty INSERTs. A fresh private consistent SQL dump and SHA-256 verification preceded the write; no schema changes or migration 004 were applied. Reference-only SQL deliberately refuses direct import.

## Maintaining translations

`backend/app/translations.json` is the source catalog. After editing it, run `python tools/sync_translations.py` to regenerate the JavaScript catalog, then `python tools/sync_translations.py --check` and the frontend tests. The catalogs must match; database names, product codes and amounts must not be translated.
