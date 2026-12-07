-- Read-only post-migration checks.
SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE FROM information_schema.COLUMNS
 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Menu_Items' AND COLUMN_NAME = 'item_name_tr';
SHOW CREATE TABLE Exchange_Rates;
SELECT currency_code, units_per_usd FROM Exchange_Rates;
-- One more table and three more CHECK constraints than before 004.
SELECT COUNT(*) AS base_tables FROM information_schema.TABLES
 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE';
SELECT COUNT(*) AS check_constraints FROM information_schema.TABLE_CONSTRAINTS
 WHERE CONSTRAINT_SCHEMA = DATABASE() AND CONSTRAINT_TYPE = 'CHECK';
SELECT COUNT(*) AS menu_items FROM Menu_Items;
SELECT * FROM v_order_total_audit WHERE difference <> 0;
