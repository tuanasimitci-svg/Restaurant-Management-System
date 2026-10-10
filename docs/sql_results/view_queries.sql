SET SESSION sql_mode='STRICT_TRANS_TABLES,ONLY_FULL_GROUP_BY,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';
-- Existing views, not duplicate CREATE VIEW statements.
USE restaurant_management_db;
-- V01: no double counting when an order has multiple lines/payments.
SELECT * FROM v_order_balances ORDER BY order_id;
-- V02: daily sales dates and amounts.
SELECT * FROM v_daily_sales ORDER BY sales_date;
-- V03: should return no rows when every trigger-maintained cache is correct.
SELECT * FROM v_order_total_audit WHERE difference<>0;
