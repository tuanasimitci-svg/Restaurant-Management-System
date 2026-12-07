-- Read-only post-migration checks.
SHOW CREATE TABLE Payment_Items;
SELECT TRIGGER_NAME, ACTION_TIMING, EVENT_MANIPULATION FROM information_schema.TRIGGERS
 WHERE TRIGGER_SCHEMA = DATABASE() AND EVENT_OBJECT_TABLE = 'Payment_Items' ORDER BY TRIGGER_NAME;
-- Compared with 005_preflight.sql: +1 table, +2 triggers, +2 foreign keys, +2 CHECK constraints;
-- payments and paid_total unchanged.
SELECT COUNT(*) AS base_tables FROM information_schema.TABLES
 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE';
SELECT COUNT(*) AS triggers FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = DATABASE();
SELECT COUNT(*) AS foreign_keys FROM information_schema.REFERENTIAL_CONSTRAINTS
 WHERE CONSTRAINT_SCHEMA = DATABASE();
SELECT COUNT(*) AS check_constraints FROM information_schema.TABLE_CONSTRAINTS
 WHERE CONSTRAINT_SCHEMA = DATABASE() AND CONSTRAINT_TYPE = 'CHECK';
SELECT COUNT(*) AS payments, COALESCE(SUM(amount), 0.00) AS paid_total FROM Payments;
SELECT * FROM v_order_total_audit WHERE difference <> 0;
-- Every allocation must respect its line and payment (expected: no rows).
SELECT pi.order_id, pi.line_number FROM Payment_Items pi
 JOIN Order_Items oi ON oi.order_id = pi.order_id AND oi.line_number = pi.line_number
 GROUP BY pi.order_id, pi.line_number, oi.quantity HAVING SUM(pi.quantity) > oi.quantity;
SELECT pi.payment_id FROM Payment_Items pi JOIN Payments p ON p.payment_id = pi.payment_id
 GROUP BY pi.payment_id, p.amount HAVING SUM(pi.amount) > p.amount;
