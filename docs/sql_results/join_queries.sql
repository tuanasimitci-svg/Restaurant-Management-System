SET SESSION sql_mode='STRICT_TRANS_TABLES,ONLY_FULL_GROUP_BY,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';
-- J01-J05: five distinct JOIN demonstrations. No data is modified.
USE restaurant_management_db;
-- J01: reservation customer and physical table.
SELECT r.reservation_id,c.first_name,c.last_name,t.table_number,r.starts_at,r.status
FROM Reservations r JOIN Customers c ON c.customer_id=r.customer_id
JOIN Restaurant_Tables t ON t.table_id=r.table_id ORDER BY r.reservation_id;
-- J02: handling employee and optional customer; preserve anonymous orders.
SELECT o.order_id,e.employee_code,c.first_name AS customer_name,o.status,o.total_amount
FROM Orders o JOIN Employees e ON e.employee_id=o.employee_id
LEFT JOIN Customers c ON c.customer_id=o.customer_id ORDER BY o.order_id;
-- J03: readable bill with historical unit prices.
SELECT i.order_id,i.line_number,m.item_name,i.quantity,i.unit_price,i.quantity*i.unit_price AS line_amount
FROM Order_Items i JOIN Menu_Items m ON m.menu_item_id=i.menu_item_id ORDER BY i.order_id,i.line_number;
-- J04: receipt, bill and recording cashier.
SELECT p.payment_reference,o.order_id,e.employee_code,p.amount,p.method
FROM Payments p JOIN Orders o ON o.order_id=p.order_id JOIN Employees e ON e.employee_id=p.employee_id ORDER BY p.payment_id;
-- J05: booking fulfillment and matching customer/table facts.
SELECT r.reservation_id,o.order_id,c.first_name,t.table_number,r.status,o.status AS order_status
FROM Reservation_Orders ro JOIN Reservations r ON r.reservation_id=ro.reservation_id
JOIN Orders o ON o.order_id=ro.order_id JOIN Customers c ON c.customer_id=r.customer_id
JOIN Restaurant_Tables t ON t.table_id=r.table_id ORDER BY r.reservation_id;
