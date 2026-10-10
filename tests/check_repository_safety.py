"""Read-only pre-upload audit; prints file names/categories, never secret values.

This is a focused check, not a universal secret detector. No Git index/history changes.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)


def names(*args):
    return [p for p in git(*args).decode('utf-8').split('\0') if p]


def audit():
    tracked = names('ls-files', '-z')
    candidates = sorted(set(names('ls-files', '-c', '-o', '--exclude-standard', '-z')))
    findings = []
    patterns = {
        'github_token': re.compile(r'\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b'),
        'cloud_access_key': re.compile(r'\bAKIA[A-Z0-9]{16}\b'),
        'private_key': re.compile(r'^\s*-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----', re.M),
        'credential_url': re.compile(r'\b(?:https?|mysql)://[^\s/:]+:[^\s/@]+@'),
        'literal_secret_assignment': re.compile(r'''(?im)^\s*(?:DB_PASSWORD|PASSWORD|API_KEY|ACCESS_TOKEN|GITHUB_TOKEN|SECRET_KEY)\s*=\s*["']([^"'\r\n]+)["']\s*$'''),
    }
    for name in candidates:
        path = Path(name)
        if (path.name.startswith('.env') and path.name != '.env.example') or '.venv' in path.parts or path.suffix.lower() in ('.pdf', '.docx', '.pem', '.key', '.p12', '.pfx'):
            findings.append({'file': name, 'category': 'excluded_artifact_in_upload_candidates'})
            continue
        if name == 'tests/check_repository_safety.py':
            continue  # Detector pattern literals are not credentials.
        full = ROOT / path
        if not full.is_file():
            continue
        try:
            content = full.read_text(encoding='utf-8')
        except UnicodeError:
            findings.append({'file': name, 'category': 'binary_requires_manual_review'})
            continue
        for category, pattern in patterns.items():
            if pattern.search(content):
                findings.append({'file': name, 'category': category})
        if path.name == '.env.example':
            for line in content.splitlines():
                if line.startswith('DB_PASSWORD=') and line.partition('=')[2].strip():
                    findings.append({'file': name, 'category': 'nonempty_example_password'})
    checks = {}
    for name in ['backend/.env', 'backend/.env.local', 'backend/.env.production', '.venv/probe',
                 'secrets/probe', 'test-private.pem', 'Projects.docx', 'reference.pdf']:
        result = subprocess.run(['git', 'check-ignore', '-q', '--no-index', name], cwd=ROOT)
        checks[name] = result.returncode == 0
    example = subprocess.run(['git', 'check-ignore', '-q', '--no-index', 'backend/.env.example'], cwd=ROOT)
    checks['example_is_shareable'] = example.returncode == 1
    report = {'branch': git('branch', '--show-current').decode().strip(),
              'tracked_file_count': len(tracked), 'staged_file_count': len(names('diff', '--cached', '--name-only', '-z')),
              'remote_count': len(git('remote').decode().splitlines()),
              'candidate_file_count': len(candidates), 'ignore_checks': checks, 'findings': findings,
              'limitations': 'Focused pattern scan only; manually review each staged diff before future approved upload. Remote privacy not verified.'}
    target = ROOT / 'docs/frontend_test_results/repository_safety.json'
    target.write_text(json.dumps(report, indent=2), encoding='utf-8')
    print(json.dumps(report, indent=2))
    return not findings and all(checks.values())


if __name__ == '__main__':
    sys.exit(0 if audit() else 1)
