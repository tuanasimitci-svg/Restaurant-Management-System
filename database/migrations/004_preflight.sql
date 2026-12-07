-- Read-only. Run before 004 and keep the output with the private backup.
SELECT DATABASE() AS target_database, VERSION() AS server_version;
SELECT COUNT(*) AS base_tables FROM information_schema.TABLES
 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE';
SELECT COUNT(*) AS check_constraints FROM information_schema.TABLE_CONSTRAINTS
 WHERE CONSTRAINT_SCHEMA = DATABASE() AND CONSTRAINT_TYPE = 'CHECK';
SELECT COUNT(*) AS menu_items FROM Menu_Items;
-- Must return no rows before 004:
SELECT COLUMN_NAME FROM information_schema.COLUMNS
 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Menu_Items' AND COLUMN_NAME = 'item_name_tr';
SELECT TABLE_NAME FROM information_schema.TABLES
 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Exchange_Rates';
SELECT * FROM v_order_total_audit WHERE difference <> 0;
