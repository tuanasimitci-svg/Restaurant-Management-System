"""Read-only checks against the running local HTTP server and project DB."""
import hashlib
import json
import sys
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))
from app import create_app
from app.db import connect, one

checks = []
for path, status in [("/health", 200), ("/customers", 200), ("/tables", 200),
                     ("/reports/daily-sales", 200), ("/reports/revenue", 200),
                     ("/reports/top-items", 200), ("/missing", 404), ("/customers?limit=-1", 422)]:
    try:
        response = urlopen("http://127.0.0.1:5000/api" + path, timeout=10)
    except HTTPError as error:
        response = error
    data = json.loads(response.read())
    passed = response.code == status
    if path == "/health":
        passed = passed and data["data"]["database_name"] == "restaurant_management_db"
    if path == "/reports/revenue":
        passed = passed and data["data"]["total_revenue"] == "1565.00"
    checks.append({"path": path, "expected_status": status, "actual_status": response.code, "passed": passed})

app = create_app()
with app.app_context():
    conn = connect()
    try:
        with conn.cursor() as c:
            metadata = one(c, """SELECT
                (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE') AS tables,
                (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='VIEW') AS views,
                (SELECT COUNT(*) FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()) AS triggers,
                (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND CONSTRAINT_TYPE='FOREIGN KEY') AS foreign_keys,
                (SELECT COUNT(*) FROM v_order_total_audit WHERE difference<>0) AS total_mismatches""")
    finally:
        conn.rollback()
        conn.close()
hashes = {name: hashlib.sha256((ROOT / name).read_bytes()).hexdigest().upper()
          for name in ("database/schema.sql", "database/schema_mariadb.sql", "database/seed.sql")}
expected = {"database/schema.sql": "E483090304D1BE49448473ACA7C4E746A7F3E9327AA85A6C5BDD138455832300",
            "database/schema_mariadb.sql": "960717A8D636D97E2AA9BE131802CC61A7CEB2B1F8F102361562195533917D46",
            "database/seed.sql": "83AC99E804FEB154C1FB953D5D0ED4CCA171A57341925D29397B3512A8289694"}
report = {"http_checks": checks, "metadata": metadata, "source_hashes": hashes,
          "source_files_preserved": hashes == expected}
target = ROOT / "docs/backend_test_results"
target.mkdir(exist_ok=True)
(target / "http_smoke.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
print(json.dumps(report, indent=2))
sys.exit(0 if all(c["passed"] for c in checks) and hashes == expected and metadata ==
         {"tables": 9, "views": 3, "triggers": 7, "foreign_keys": 11, "total_mismatches": 0} else 1)
