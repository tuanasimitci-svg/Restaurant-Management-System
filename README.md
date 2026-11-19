# TURQUOISE Restaurant Management System

Local common release candidate: TURQUOISE-BASE-1, based on main 4e8aacb.
HTML/CSS/Vanilla JS, Flask and relational MySQL/MariaDB. Preserves PR4 menu/brand
assets and PR5 table/reservation features, with stable order editing, table-first
amount payments and the ADMIN order-creator column. Paid/terminal orders remain
protected; totals are maintained by existing SQL triggers.

Start with [TEAM_BASELINE_SETUP.md](docs/TEAM_BASELINE_SETUP.md). The guarded
`tools/install_baseline.py` refuses existing databases, recovered port 3308 and
remote hosts; check-only is default. Never seed or reset an existing database.

The synthetic dataset has 59 rows, 11 tables, zero accounts and eight menu images.
Every teammate provisions their own private local credentials. Never commit .env,
passwords, real dumps, customer exports, recovery files or reference PDF/DOCX.

[Schema manifest](database/baseline/BASELINE_MANIFEST.json),
[API documentation](API_DOCUMENTATION.md), and
[release validation](docs/RELEASE_VALIDATION.md) describe scope and actual tests.
MySQL 8/macOS and browser visuals are not certified by MariaDB/offline tests.
Incomplete itemized split payments and migration 004 are not shipped here.
This candidate is not yet committed, pushed or published; owner approval is needed.
