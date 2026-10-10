# Initial private GitHub upload checklist

Status: local staging preparation completed for https://github.com/tuanasimitci-svg/Restaurant-Management-System. Git transport inspection returned no published refs. Initial commit and push approval remain pending. See `GITHUB_PREPARATION.md`; no commit or push has occurred.

## Include after review

- `.gitignore`, `README.md`, `PROJECT_REQUIREMENTS.md`, `DATABASE_DESIGN.md`, `API_DOCUMENTATION.md`, `DATABASE_SETUP.md`, `CONTRIBUTING.md`.
- `backend/run.py`, `backend/requirements.txt`, `backend/.env.example`, application Python sources, templates, CSS and JavaScript.
- `database/schema.sql`, `database/schema_mariadb.sql`, `database/seed.sql` and all `database/queries/*.sql` exercises.
- `tests/` source and test plans, including the repository safety checker.
- English design, transaction, frontend and validation documentation in `docs/`, diagrams and reviewed test-result JSON/text artifacts. Inspect artifacts for credentials, private customer information and unnecessary local machine details before sharing.

## Exclude

- Every real `.env` and secret file; passwords, access tokens, certificates/private keys and credential URLs.
- `.venv`, Python caches, IDE/local OS state, logs, database data directories and unreviewed SQL dumps.
- Reference PDF/DOCX files, including Projects.docx and the textbook. They remain local and must not be uploaded at this stage.
- `database/local/` engine-specific local copies. Preserve the shared original schema files.
- The `.git` directory as an ordinary upload artifact; Git manages repository history itself.

## Before an approved upload

1. Obtain the actual repository URL; confirm private visibility, collaborators, default branch and whether remote commits already exist.
2. Preserve local and remote history. Plan integration of existing remote commits without force-push or reinitialization.
3. Run `tests/check_repository_safety.py`, inspect `git status --short` and review explicit proposed file paths.
4. After staging is separately authorized, inspect `git diff --cached --name-only` and the full staged diff. Confirm `.env.example` has no real secrets; ignored files already tracked elsewhere need separate attention.
5. Upload only after the owner approves. Do not describe local preparation as an actual GitHub upload.

The current audit found no suspicious candidates using its focused patterns and confirmed example secret/reference paths are ignored. This is not a universal secret-detection guarantee or verification of remote privacy.
