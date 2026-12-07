-- Read-only. Both rows absent: apply 004. Both present: already applied. One present: stop and review.
SELECT 'Menu_Items.item_name_tr' AS object_name, COUNT(*) AS present FROM INFORMATION_SCHEMA.COLUMNS
 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Menu_Items' AND COLUMN_NAME = 'item_name_tr'
UNION ALL
SELECT 'Exchange_Rates', COUNT(*) FROM INFORMATION_SCHEMA.TABLES
 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Exchange_Rates';
