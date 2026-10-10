SET SESSION sql_mode='STRICT_TRANS_TABLES,ONLY_FULL_GROUP_BY,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';
-- Q01-Q15: fifteen independent basic SELECT demonstrations.
-- Fixed dates make the dataset and report reproducible; no data is modified.
USE restaurant_management_db;
-- Q01: find a customer by name.
SELECT customer_id,first_name,last_name,email FROM Customers WHERE first_name LIKE 'Den%';
-- Q02: active restaurant tables.
SELECT table_number,capacity FROM Restaurant_Tables WHERE is_active=TRUE ORDER BY table_number;
-- Q03: available menu.
SELECT item_code,item_name,current_price FROM Menu_Items WHERE is_available=TRUE ORDER BY item_code;
-- Q04: main courses within a price range.
SELECT item_name,current_price FROM Menu_Items WHERE category='Main' AND current_price BETWEEN 200 AND 350;
-- Q05: bookings within a half-open date range.
SELECT * FROM Reservations WHERE starts_at >= '2026-10-11' AND starts_at < '2026-10-12' ORDER BY starts_at;
-- Q06: upcoming confirmed bookings at the reference date.
SELECT * FROM Reservations WHERE status='CONFIRMED' AND starts_at >= '2026-10-10 00:00:00';
-- Q07: cancelled reservations.
SELECT reservation_id,customer_id,starts_at FROM Reservations WHERE status='CANCELLED';
-- Q08: OPEN orders.
SELECT order_id,order_type,table_id,total_amount FROM Orders WHERE status='OPEN';
-- Q09: bill lines, calculated line amounts rather than stored duplicates.
SELECT line_number,menu_item_id,quantity,unit_price,quantity*unit_price AS line_amount FROM Order_Items WHERE order_id=1001 ORDER BY line_number;
-- Q10: a customer's order history.
SELECT order_id,status,ordered_at,total_amount FROM Orders WHERE customer_id=1001 ORDER BY ordered_at;
-- Q11: employee workload.
SELECT order_id,status,ordered_at FROM Orders WHERE employee_id=1002 ORDER BY ordered_at;
-- Q12: payment history for a split bill.
SELECT payment_reference,amount,method,paid_at FROM Payments WHERE order_id=1001 ORDER BY paid_at;
-- Q13: outstanding frozen bills.
SELECT order_id,total_amount,paid_amount,balance_due FROM v_order_balances WHERE status='BILLED' AND balance_due>0;
-- Q14: completed sales on the reference day.
SELECT order_id,total_amount,closed_at FROM Orders WHERE status='CLOSED' AND closed_at >= '2026-10-10' AND closed_at < '2026-10-11';
-- Q15: inactive employees retained in history.
SELECT employee_code,first_name,last_name,hired_on FROM Employees WHERE is_active=FALSE;
