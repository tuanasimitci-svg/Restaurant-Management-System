# TURQUOISE-BASE-1 local candidate

Use docs/TEAM_BASELINE_SETUP.md for the condition-based installation sequence.

- BASELINE_MANIFEST.json: schema version, upstream commit, expected structure and
  sanitized table-definition reference; no account or customer rows.
- menu_image_mapping.json: 21 approved product-code-to-relative-path mappings (real, attributed photos).
- seed_demo.sql: fresh synthetic DEVELOPMENT data with 21 image references;
  replaces the old seed for a new developer install. Do not run both seeds.

Tested on isolated MariaDB 10.4.32: 11 tables / 77 synthetic rows / 3 views /
7 triggers / 14 FKs. No accounts or passwords are seeded. Provision local accounts
interactively afterward. MySQL 8 runtime is not tested. Migration 004 is excluded.
These files are not yet committed or available on GitHub main.

Never put a production SQL dump, recovered account hashes, .env, private client
configuration or database server data files in this directory.
