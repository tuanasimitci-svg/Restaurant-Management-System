SET SESSION sql_mode='STRICT_TRANS_TABLES,ONLY_FULL_GROUP_BY,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';
-- S01-S03: three independent nested/correlated retrieval examples.
USE restaurant_management_db;
-- S01: customers with no orders (NOT EXISTS).
SELECT c.customer_id,c.first_name,c.last_name FROM Customers c
WHERE NOT EXISTS (SELECT 1 FROM Orders o WHERE o.customer_id=c.customer_id) ORDER BY c.customer_id;
-- S02: closed orders above average closed-bill amount (scalar subquery).
SELECT order_id,total_amount FROM Orders WHERE status='CLOSED'
AND total_amount>(SELECT AVG(total_amount) FROM Orders WHERE status='CLOSED') ORDER BY order_id;
-- S03: menu items never used, whether available or unavailable.
SELECT m.item_code,m.item_name,m.is_available FROM Menu_Items m
WHERE NOT EXISTS (SELECT 1 FROM Order_Items i WHERE i.menu_item_id=m.menu_item_id) ORDER BY m.item_code;
