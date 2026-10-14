-- Read-only post-migration structural checks; compare preserved row hashes separately.
USE restaurant_management_db;
SHOW CREATE TABLE User_Accounts;
SHOW CREATE TABLE Payment_Actors;
SELECT COUNT(*) AS base_tables FROM information_schema.TABLES
 WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE';
SELECT COUNT(*) AS foreign_keys FROM information_schema.REFERENTIAL_CONSTRAINTS
 WHERE CONSTRAINT_SCHEMA=DATABASE();
SELECT COUNT(*) AS views FROM information_schema.VIEWS WHERE TABLE_SCHEMA=DATABASE();
SELECT COUNT(*) AS triggers FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE();
SELECT * FROM v_order_total_audit WHERE difference <> 0;
SELECT p.payment_id, p.employee_id, a.user_id FROM Payments p
 LEFT JOIN Payment_Actors a ON a.payment_id=p.payment_id ORDER BY p.payment_id;
