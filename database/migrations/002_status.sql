-- Read-only. Existing columns must be reviewed, never blindly added again.
USE restaurant_management_db;
SELECT CASE WHEN COUNT(*)=0 THEN 'NOT_APPLIED: obtain approval before ALTER'
 ELSE 'COLUMN_PRESENT: skip ALTER and inspect SHOW CREATE TABLE'
 END AS migration_002_status
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='User_Accounts'
 AND COLUMN_NAME='must_change_password';
SHOW CREATE TABLE User_Accounts;
