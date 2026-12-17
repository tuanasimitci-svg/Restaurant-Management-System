-- Q01 (basic): available grills and starters, cheapest first
SELECT item_code, item_name, item_name_tr, category, current_price
FROM Menu_Items
WHERE is_available = TRUE AND category IN ('Grills', 'Starters')
ORDER BY current_price, item_name;
-- Q02 (basic): tables that seat a party of six or more
SELECT table_number, capacity FROM Restaurant_Tables
WHERE is_active = TRUE AND capacity >= 6 ORDER BY capacity DESC, table_number;
-- Q03 (basic): upcoming confirmed reservations
SELECT reservation_id, customer_id, table_id, starts_at, party_size
FROM Reservations WHERE status = 'CONFIRMED' AND starts_at >= NOW()
ORDER BY starts_at;
-- Q04 (basic): orders that are still open
SELECT order_id, order_type, table_id, ordered_at, total_amount
FROM Orders WHERE status = 'OPEN' ORDER BY ordered_at;
-- Q05 (basic, pattern match + NULL test): customers with a Manhattan (212) phone or no e-mail on file
SELECT customer_id, first_name, last_name, phone FROM Customers
WHERE phone LIKE '+1212%' OR email IS NULL ORDER BY customer_id;
-- Q06 (JOIN, 3 tables): reservations with customer name and table number
SELECT r.reservation_id, CONCAT(c.first_name, ' ', c.last_name) AS customer,
       t.table_number, r.starts_at, r.party_size, r.status
FROM Reservations r
JOIN Customers c ON c.customer_id = r.customer_id
JOIN Restaurant_Tables t ON t.table_id = r.table_id
WHERE r.status IN ('CONFIRMED', 'SEATED') ORDER BY r.starts_at LIMIT 6;
-- Q07 (JOIN): the bill of one open order with item names and historical prices
SELECT i.line_number, m.item_name, i.quantity, i.unit_price,
       i.quantity * i.unit_price AS line_amount
FROM Order_Items i JOIN Menu_Items m ON m.menu_item_id = i.menu_item_id
WHERE i.order_id = (SELECT MIN(order_id) FROM Orders WHERE status = 'OPEN')
ORDER BY i.line_number;
-- Q08 (JOIN, 4 tables): today's payments with table and employee who took them
SELECT p.payment_id, o.order_id, t.table_number,
       CONCAT(e.first_name, ' ', e.last_name) AS taken_by, p.method, p.amount, p.paid_at
FROM Payments p
JOIN Orders o ON o.order_id = p.order_id
JOIN Employees e ON e.employee_id = p.employee_id
LEFT JOIN Restaurant_Tables t ON t.table_id = o.table_id
WHERE DATE(p.paid_at) = CURDATE() ORDER BY p.paid_at DESC LIMIT 6;
-- Q09 (LEFT OUTER JOIN): every customer with the number of orders, including customers without orders
SELECT c.customer_id, c.first_name, c.last_name, COUNT(o.order_id) AS orders
FROM Customers c LEFT JOIN Orders o ON o.customer_id = c.customer_id
GROUP BY c.customer_id, c.first_name, c.last_name ORDER BY orders DESC, c.customer_id;
-- Q10 (JOIN, 5 tables): reservations that were fulfilled by an order
SELECT r.reservation_id, CONCAT(c.first_name, ' ', c.last_name) AS customer,
       t.table_number, r.status AS reservation_status, o.order_id, o.status AS order_status, o.total_amount
FROM Reservation_Orders ro
JOIN Reservations r ON r.reservation_id = ro.reservation_id
JOIN Orders o ON o.order_id = ro.order_id
JOIN Customers c ON c.customer_id = r.customer_id
JOIN Restaurant_Tables t ON t.table_id = r.table_id ORDER BY r.reservation_id;
-- Q11 (aggregate, sales report): revenue of closed bills per day
SELECT DATE(closed_at) AS sales_date, COUNT(*) AS bills, SUM(total_amount) AS revenue,
       ROUND(AVG(total_amount), 2) AS average_bill
FROM Orders WHERE status = 'CLOSED' AND closed_at >= CURDATE() - INTERVAL 6 DAY
GROUP BY DATE(closed_at) ORDER BY sales_date;
-- Q12 (aggregate, sales report): revenue by menu category
SELECT m.category, SUM(i.quantity) AS items_sold, SUM(i.quantity * i.unit_price) AS revenue
FROM Order_Items i
JOIN Orders o ON o.order_id = i.order_id
JOIN Menu_Items m ON m.menu_item_id = i.menu_item_id
WHERE o.status = 'CLOSED' GROUP BY m.category ORDER BY revenue DESC;
-- Q13 (aggregate, sales report): top five dishes by quantity sold
SELECT m.item_name, SUM(i.quantity) AS sold, SUM(i.quantity * i.unit_price) AS revenue
FROM Order_Items i
JOIN Orders o ON o.order_id = i.order_id
JOIN Menu_Items m ON m.menu_item_id = i.menu_item_id
WHERE o.status = 'CLOSED' GROUP BY m.menu_item_id, m.item_name
ORDER BY sold DESC, revenue DESC LIMIT 5;
-- Q14 (aggregate, sales report): payments by method
SELECT method, COUNT(*) AS payments, SUM(amount) AS total,
       ROUND(100 * SUM(amount) / (SELECT SUM(amount) FROM Payments), 1) AS percent
FROM Payments GROUP BY method ORDER BY total DESC;
-- Q15 (GROUP BY ... HAVING): employees who closed more than $5,000 of bills
SELECT e.employee_code, CONCAT(e.first_name, ' ', e.last_name) AS employee,
       COUNT(*) AS closed_orders, SUM(o.total_amount) AS revenue
FROM Orders o JOIN Employees e ON e.employee_id = o.employee_id
WHERE o.status = 'CLOSED'
GROUP BY e.employee_id, e.employee_code, e.first_name, e.last_name
HAVING SUM(o.total_amount) > 5000 ORDER BY revenue DESC;
-- Q16 (scalar subquery): closed bills above the average closed bill, largest first
SELECT order_id, total_amount FROM Orders
WHERE status = 'CLOSED'
  AND total_amount > (SELECT AVG(total_amount) FROM Orders WHERE status = 'CLOSED')
ORDER BY total_amount DESC LIMIT 5;
-- Q17 (NOT EXISTS subquery): menu items that have never been ordered
SELECT m.item_code, m.item_name, m.category FROM Menu_Items m
WHERE NOT EXISTS (SELECT 1 FROM Order_Items i WHERE i.menu_item_id = m.menu_item_id)
ORDER BY m.item_code;
-- Q18 (IN subquery with GROUP BY): customers who made two or more reservations
SELECT customer_id, first_name, last_name FROM Customers
WHERE customer_id IN (SELECT customer_id FROM Reservations
                      GROUP BY customer_id HAVING COUNT(*) >= 2)
ORDER BY customer_id;
-- Q19 (correlated subquery): the most expensive item of every category
SELECT m.category, m.item_name, m.current_price FROM Menu_Items m
WHERE m.current_price = (SELECT MAX(x.current_price) FROM Menu_Items x WHERE x.category = m.category)
ORDER BY m.current_price DESC;
-- Q20 (complex: CTE + window function): best-selling dish in each category
WITH item_sales AS (
  SELECT m.category, m.item_name, SUM(i.quantity) AS sold,
         RANK() OVER (PARTITION BY m.category ORDER BY SUM(i.quantity) DESC) AS rnk
  FROM Order_Items i
  JOIN Orders o ON o.order_id = i.order_id
  JOIN Menu_Items m ON m.menu_item_id = i.menu_item_id
  WHERE o.status = 'CLOSED'
  GROUP BY m.category, m.menu_item_id, m.item_name)
SELECT category, item_name, sold FROM item_sales WHERE rnk = 1 ORDER BY sold DESC;
-- Q21 (complex: derived table): live floor plan - every table with its open bill and next booking
SELECT t.table_number, t.capacity,
       CASE WHEN t.is_active = FALSE THEN 'OUT_OF_SERVICE'
            WHEN o.order_id IS NOT NULL THEN 'OCCUPIED'
            WHEN nb.next_start IS NOT NULL AND nb.next_start < NOW() + INTERVAL 2 HOUR THEN 'RESERVED'
            ELSE 'FREE' END AS table_state,
       o.order_id, o.total_amount AS running_bill, nb.next_start AS next_booking
FROM Restaurant_Tables t
LEFT JOIN Orders o ON o.table_id = t.table_id AND o.status IN ('OPEN', 'BILLED')
LEFT JOIN (SELECT table_id, MIN(starts_at) AS next_start FROM Reservations
           WHERE status = 'CONFIRMED' AND starts_at >= NOW() GROUP BY table_id) nb
       ON nb.table_id = t.table_id
ORDER BY t.table_number;
-- Q22 (complex: UNION): one customer's history of bookings and visits on a single time line
SELECT 'Reservation' AS event, r.reservation_id AS id, r.starts_at AS at_time,
       r.status, CONCAT('Table ', t.table_number, ', ', r.party_size, ' guests') AS detail
FROM Reservations r JOIN Restaurant_Tables t ON t.table_id = r.table_id
WHERE r.customer_id = 1001
UNION ALL
SELECT 'Order', o.order_id, o.ordered_at, o.status, CONCAT('$', o.total_amount, ', ', COUNT(i.line_number), ' lines')
FROM Orders o JOIN Order_Items i ON i.order_id = o.order_id
WHERE o.customer_id = 1001 GROUP BY o.order_id, o.ordered_at, o.status, o.total_amount
ORDER BY at_time;
