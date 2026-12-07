-- Read-only. Run before 005 and keep the output with the private backup.
SELECT DATABASE() AS target_database, VERSION() AS server_version;
SELECT COUNT(*) AS base_tables FROM information_schema.TABLES
 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE';
SELECT COUNT(*) AS triggers FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = DATABASE();
SELECT COUNT(*) AS foreign_keys FROM information_schema.REFERENTIAL_CONSTRAINTS
 WHERE CONSTRAINT_SCHEMA = DATABASE();
SELECT COUNT(*) AS check_constraints FROM information_schema.TABLE_CONSTRAINTS
 WHERE CONSTRAINT_SCHEMA = DATABASE() AND CONSTRAINT_TYPE = 'CHECK';
SELECT COUNT(*) AS payments, COALESCE(SUM(amount), 0.00) AS paid_total FROM Payments;
-- Must return no rows before 005 (004 must already be applied: Exchange_Rates present).
SELECT TABLE_NAME FROM information_schema.TABLES
 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Payment_Items';
SELECT 'missing 004' AS problem FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM information_schema.TABLES
 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Exchange_Rates');
SELECT * FROM v_order_total_audit WHERE difference <> 0;
-- No bill may already be overpaid.
SELECT order_id, total_amount, paid_amount FROM v_order_balances WHERE paid_amount > total_amount;
