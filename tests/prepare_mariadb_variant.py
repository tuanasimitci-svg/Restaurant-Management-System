"""Create compatibility variants without modifying or executing the MySQL source."""
from pathlib import Path

root = Path(__file__).resolve().parents[1]
schema = (root / 'database/schema.sql').read_text(encoding='utf-8')
schema = schema.replace('-- Restaurant Management System - phase 1', '-- Restaurant Management System - MariaDB phase 2')
schema = schema.replace('-- Target: MySQL 8.0.16+; execute the complete file in MySQL Workbench.', '-- Target: MariaDB 10.4.32; project database only; first install, no reset.')
schema = schema.replace('CREATE DATABASE IF NOT EXISTS restaurant_management', 'CREATE DATABASE restaurant_management_db')
schema = schema.replace('USE restaurant_management;', 'USE restaurant_management_db;')
schema = schema.replace('utf8mb4_0900_ai_ci', 'utf8mb4_unicode_ci').replace('FOR SHARE', 'LOCK IN SHARE MODE')
(root / 'database/schema_mariadb.sql').write_text(schema, encoding='utf-8')
smoke = (root / 'tests/sql/schema_smoke.sql').read_text(encoding='utf-8')
smoke = smoke.replace('USE restaurant_management;', 'USE restaurant_management_db;')
smoke = smoke.replace('-- Manual runtime verification; NOT RUN during phase 1.', '-- MariaDB phase 2 smoke verification; transaction-scoped fixtures.')
smoke = smoke.replace('-- Use a disposable schema installed with database/schema.sql.', '-- Use restaurant_management_db installed with schema_mariadb.sql.')
smoke = smoke.replace('START TRANSACTION;', "SET SESSION sql_mode = 'STRICT_TRANS_TABLES,ONLY_FULL_GROUP_BY,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';\nSTART TRANSACTION;")
(root / 'tests/sql/schema_smoke_mariadb.sql').write_text(smoke, encoding='utf-8')
print('Created MariaDB variants; originals unchanged; no SQL executed.')
