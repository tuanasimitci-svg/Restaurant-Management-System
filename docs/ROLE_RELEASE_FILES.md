# Feature handoff file manifest

Branch: feature/role-based-dashboard. Prepared only; no commit/push/merge/PR.
This list contains the exact selected changed/new files for the next reviewed
feature commit. Existing unchanged schema.sql, schema_mariadb.sql, seed.sql,
queries, dependency files and .gitignore are already tracked and retained.

Final release checks: migration 001/002 reviewed; original schema/seed unchanged;
real account rows/hash values and database backups are not included. Each teammate
creates their own secret/environment and accounts. Windows/MariaDB is tested;
MySQL 8 runtime and browser visual acceptance remain pending.

## Selected files (75)

- `API_DOCUMENTATION.md`
- `DATABASE_SETUP.md`
- `PROJECT_REQUIREMENTS.md`
- `README.md`
- `backend/.env.example`
- `backend/app/__init__.py`
- `backend/app/account_management.py`
- `backend/app/auth.py`
- `backend/app/db.py`
- `backend/app/errors.py`
- `backend/app/routes.py`
- `backend/app/services.py`
- `backend/app/static/css/dashboard.css`
- `backend/app/static/js/change_password.js`
- `backend/app/static/js/core.js`
- `backend/app/static/js/dashboard.js`
- `backend/app/static/js/login.js`
- `backend/app/templates/change_password.html`
- `backend/app/templates/dashboard.html`
- `backend/app/templates/forbidden.html`
- `backend/app/templates/login.html`
- `backend/app/ui.py`
- `backend/manage.py`
- `database/migrations/001_preflight.sql`
- `database/migrations/001_status.sql`
- `database/migrations/001_user_accounts_payment_actors.sql`
- `database/migrations/001_verify.sql`
- `database/migrations/002_required_password_change.sql`
- `database/migrations/002_status.sql`
- `database/migrations/README.md`
- `docs/ACCOUNT_MANAGEMENT.md`
- `docs/ROLE_ACCESS_MATRIX.md`
- `docs/ROLE_AUTH_GUIDE.md`
- `docs/ROLE_BASED_REDESIGN_PLAN.md`
- `docs/ROLE_MIGRATION_PLAN.md`
- `docs/ROLE_RELEASE_FILES.md`
- `docs/ROLE_UI_PLAN.md`
- `docs/VALIDATION.md`
- `docs/account_management_test_results/final_database.json`
- `docs/account_management_test_results/final_preservation.json`
- `docs/account_management_test_results/http.json`
- `docs/account_management_test_results/http.txt`
- `docs/account_management_test_results/javascript.txt`
- `docs/account_management_test_results/role_initial_failure.json`
- `docs/account_management_test_results/role_initial_failure.txt`
- `docs/account_management_test_results/summary.json`
- `docs/account_management_test_results/tests.txt`
- `docs/backend_test_results/summary.json`
- `docs/backend_test_results/unittest.txt`
- `docs/frontend_test_results/api_http_workflows.json`
- `docs/frontend_test_results/api_http_workflows.txt`
- `docs/frontend_test_results/http_delivery.txt`
- `docs/role_test_results/account_management_preflight.json`
- `docs/role_test_results/final_recheck.json`
- `docs/role_test_results/http_delivery.txt`
- `docs/role_test_results/http_delivery_final.txt`
- `docs/role_test_results/http_roles_summary.json`
- `docs/role_test_results/http_workflows.txt`
- `docs/role_test_results/migration.json`
- `docs/role_test_results/migration_002.json`
- `docs/role_test_results/migration_readonly_review.json`
- `docs/role_test_results/role_added_and_expanded.txt`
- `docs/role_test_results/roles.json`
- `docs/role_test_results/roles.txt`
- `docs/role_test_results/roles_final.txt`
- `tests/TEST_PLAN.md`
- `tests/frontend/core.test.mjs`
- `tests/integration/http_smoke.py`
- `tests/integration/test_account_management.py`
- `tests/integration/test_account_management_http.py`
- `tests/integration/test_backend.py`
- `tests/integration/test_frontend_api_http.py`
- `tests/integration/test_frontend_http.py`
- `tests/integration/test_roles.py`

- `docs/account_management_test_results/restart_cleanup.json`

## Retained outside this selection

The generated local repository_safety.json audit remains unstaged. Older PR1
submission/validation artifacts remain untracked and are not part of this role
feature delivery. Nothing was deleted. Real .env, virtual environments, private
backups/local snapshots and reference PDF/DOCX remain ignored.
