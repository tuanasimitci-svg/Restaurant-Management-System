-- Read-only. Stop if the database/objects do not match the expected installation.
USE restaurant_management_db;
SELECT DATABASE() AS target_database, VERSION() AS server_version;
SELECT TABLE_NAME, ENGINE FROM information_schema.TABLES
 WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('Employees','Payments');
SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE FROM information_schema.COLUMNS
 WHERE TABLE_SCHEMA=DATABASE() AND
 ((TABLE_NAME='Employees' AND COLUMN_NAME='employee_id') OR
 (TABLE_NAME='Payments' AND COLUMN_NAME='payment_id'));
-- Both parents must be InnoDB with BIGINT UNSIGNED identifiers.
SELECT TABLE_NAME, TABLE_TYPE FROM information_schema.TABLES
 WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME;
SELECT TABLE_NAME FROM information_schema.TABLES
 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('User_Accounts','Payment_Actors');
-- Above must return no rows before this migration's first execution.
SELECT COUNT(*) AS original_foreign_keys FROM information_schema.REFERENTIAL_CONSTRAINTS
 WHERE CONSTRAINT_SCHEMA=DATABASE();
SELECT COUNT(*) AS trigger_count FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE();
SELECT * FROM v_order_total_audit WHERE difference <> 0;
