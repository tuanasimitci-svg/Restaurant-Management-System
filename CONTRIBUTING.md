# Contributing

## Current handoff

The local repository currently has an unborn `master` branch, no commits, no staged/tracked files and no configured remote. The team's private GitHub repository and collaborators were reported by the owner; their remote settings have not been inspected. No commit, push, branch rename, remote change or history reset was performed in this handoff.

The owner supplied https://github.com/tuanasimitci-svg/Restaurant-Management-System for subsequent local preparation. Git inspection found no published refs, and initial commit/push approval is still pending. See `docs/GITHUB_PREPARATION.md` for the latest staging/remote state; the preceding paragraph records the earlier handoff. If the remote acquires commits (for example a README), inspect and integrate that history before uploading. Do not force-push, run `git init` again, delete `.git`, or replace remote history. The actual default branch must be discovered rather than assumed.

## Team workflow after upload approval

1. Clone the approved private repository into a fresh directory and follow `DATABASE_SETUP.md`. Each teammate uses their own local database and private `.env`.
2. Update the actual default branch using a fast-forward pull, then create a focused branch such as `feature/reservation-form`. Replace `<default-branch>` below with the repository's real default branch.

```sh
git switch <default-branch>
git pull --ff-only
git switch -c feature/reservation-form
```

3. Keep changes small. Explain the problem, resulting behavior, tests actually run and remaining limitations in a pull request. Ask another team member to review before merging. Resolve conflicts deliberately; do not discard another member's work to obtain a clean branch.
4. Review `git status`, run the repository safety checker and inspect the staged diff. Stage explicitly reviewed files rather than the entire directory. Commit and push the feature branch only after the relevant owner approval for the initial upload. These instructions do not execute an upload.
5. Open a pull request into the actual default branch, address feedback and merge using the team's agreed method. See [GitHub pull requests](https://docs.github.com/en/pull-requests/reference/pull-requests).

## Database and testing rules

- Preserve original MySQL and MariaDB schemas and seed data. A schema change needs a separate reviewed migration plan; visual changes do not justify resetting a database.
- Use parameterized SQL, transactions and existing parent-row locking for critical workflows. Do not move cross-row correctness solely into JavaScript.
- Never run mutating tests against another database. Existing 58 sample records must remain unchanged. Fixture suites create owned temporary records and require the explicit lifecycle flag/approval; an interrupted run needs exact-ID ownership review before cleanup.
- Separate read-only HTTP, unit, real database and browser test evidence. A served HTML page is not a passed responsive or accessibility test. Do not mark unexecuted tests successful.
- Follow `tests/TEST_PLAN.md`, `docs/TRANSACTIONS.md` and `docs/VALIDATION.md`. Record version, command, actual result and limitations. MySQL 8 runtime certification is pending.
- English code/technical documents; no frontend framework or unnecessary packages. Safely render API text, use accessible labels and prevent duplicate submissions.

## Secrets and references

Never commit `.env`, database passwords, tokens, keys, local virtual environments, database storage/dumps, or reference PDF/DOCX files. Share only the empty-password `.env.example`. Private GitHub visibility does not make secrets safe to commit. `.gitignore` does not remove already tracked secrets; inspect staged files as well. See [GitHub's ignore guidance](https://docs.github.com/en/get-started/git-basics/ignoring-files).

Run `tests/check_repository_safety.py` before staging and again before a pull request. Its focused scan is useful but cannot guarantee detection of every secret format; manually review the staged diff without publishing secret values. If a credential is exposed, stop sharing, notify the owner privately and rotate it; do not rewrite history without an agreed recovery plan.

Use `docs/GITHUB_UPLOAD_CHECKLIST.md` for the initial file selection. Technical report/presentation work remains outside the current phase.
