SET SESSION sql_mode='STRICT_TRANS_TABLES,ONLY_FULL_GROUP_BY,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';
-- A01-A03: three GROUP BY examples, including HAVING. Revenue is closed bills.
USE restaurant_management_db;
-- A01: daily closed-bill sales; excludes open/cancelled/partially paid bills.
SELECT DATE(closed_at) AS sales_date,COUNT(*) AS order_count,SUM(total_amount) AS revenue
FROM Orders WHERE status='CLOSED' GROUP BY DATE(closed_at) ORDER BY sales_date;
-- A02: quantities and historical item revenue; never join raw payment lines.
SELECT m.item_code,m.item_name,SUM(i.quantity) AS sold_quantity,SUM(i.quantity*i.unit_price) AS revenue
FROM Order_Items i JOIN Orders o ON o.order_id=i.order_id JOIN Menu_Items m ON m.menu_item_id=i.menu_item_id
WHERE o.status='CLOSED' GROUP BY m.menu_item_id,m.item_code,m.item_name ORDER BY revenue DESC,m.item_code;
-- A03: employees with at least TRY 500 closed-order revenue.
SELECT e.employee_code,COUNT(*) AS closed_orders,SUM(o.total_amount) AS revenue
FROM Orders o JOIN Employees e ON e.employee_id=o.employee_id WHERE o.status='CLOSED'
GROUP BY e.employee_id,e.employee_code HAVING SUM(o.total_amount)>=500 ORDER BY revenue DESC;
