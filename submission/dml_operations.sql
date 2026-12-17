START TRANSACTION;
-- I01: a new customer
INSERT INTO Customers (first_name, last_name, phone, email)
VALUES ('Aylin', 'Demir', '+12125550199', 'aylin.demir@example.test');
SET @c1 = LAST_INSERT_ID();
-- I02: a walk-in customer with no e-mail
INSERT INTO Customers (first_name, last_name, phone) VALUES ('John', 'Miller', '+19175550198');
SET @c2 = LAST_INSERT_ID();
-- I03: a new table on the terrace
INSERT INTO Restaurant_Tables (table_number, capacity) VALUES (13, 4);
SET @t13 = LAST_INSERT_ID();
-- I04: a new menu item with English and Turkish names
INSERT INTO Menu_Items (item_code, item_name, item_name_tr, category, current_price)
VALUES ('DESSERT-06', 'Pistachio Baklava', 'Fıstıklı Baklava', 'Desserts', 12.00);
SET @m_new = LAST_INSERT_ID();
-- I05: a new waiter
INSERT INTO Employees (employee_code, first_name, last_name, role, hired_on)
VALUES ('EMP-W03', 'Selin', 'Arslan', 'WAITER', CURDATE());
SET @w3 = LAST_INSERT_ID();
-- I06: a reservation for the new customer at the new table
INSERT INTO Reservations (customer_id, table_id, starts_at, ends_at, party_size, notes)
VALUES (@c1, @t13, NOW() + INTERVAL 1 HOUR, NOW() + INTERVAL 3 HOUR, 3, 'Window seat');
SET @r1 = LAST_INSERT_ID();
-- I07: a dine-in order (total_amount is set to 0.00 by trigger bi_orders_initialize_total)
INSERT INTO Orders (customer_id, table_id, employee_id, order_type) VALUES (@c1, @t13, @w3, 'DINE_IN');
SET @o1 = LAST_INSERT_ID();
-- I08: link the reservation to the order (1:1)
INSERT INTO Reservation_Orders (reservation_id, order_id) VALUES (@r1, @o1);
-- I09-I11: three order lines; unit_price is copied from the menu by trigger bi_order_items_validate
INSERT INTO Order_Items (order_id, line_number, menu_item_id, quantity)
VALUES (@o1, 1, (SELECT menu_item_id FROM Menu_Items WHERE item_code = 'MAIN-01'), 2);
INSERT INTO Order_Items (order_id, line_number, menu_item_id, quantity)
VALUES (@o1, 2, (SELECT menu_item_id FROM Menu_Items WHERE item_code = 'MAIN-02'), 1);
INSERT INTO Order_Items (order_id, line_number, menu_item_id, quantity)
VALUES (@o1, 3, @m_new, 3);
SELECT order_id, status, total_amount AS total_after_inserts FROM Orders WHERE order_id = @o1;
-- I12: a takeaway order for the walk-in customer, with one line
INSERT INTO Orders (customer_id, employee_id, order_type) VALUES (@c2, @w3, 'TAKEAWAY');
SET @o2 = LAST_INSERT_ID();
INSERT INTO Order_Items (order_id, line_number, menu_item_id, quantity)
VALUES (@o2, 1, (SELECT menu_item_id FROM Menu_Items WHERE item_code = 'MAIN-03'), 2);
-- U01: price change on the menu; existing order lines keep their snapshot price
UPDATE Menu_Items SET current_price = 13.50 WHERE menu_item_id = @m_new;
SELECT line_number, unit_price AS snapshot_price, (SELECT current_price FROM Menu_Items WHERE menu_item_id = @m_new) AS new_menu_price
FROM Order_Items WHERE order_id = @o1 AND line_number = 3;
-- U02: the guests order one more Adana Kebab (trigger au_order_items_total adjusts the total)
UPDATE Order_Items SET quantity = 3 WHERE order_id = @o1 AND line_number = 1;
-- D01: the guests cancel the Chicken Shish (trigger ad_order_items_total adjusts the total)
DELETE FROM Order_Items WHERE order_id = @o1 AND line_number = 2;
SELECT order_id, total_amount AS total_after_update_and_delete FROM Orders WHERE order_id = @o1;
-- U03: the party is seated
UPDATE Reservations SET status = 'SEATED' WHERE reservation_id = @r1;
-- U04: the bill is prepared (OPEN -> BILLED); lines are now frozen by the triggers
UPDATE Orders SET status = 'BILLED' WHERE order_id = @o1;
-- I13: the guest pays the whole bill by card
INSERT INTO Payments (order_id, employee_id, amount, method, payment_reference)
SELECT @o1, @w3, total_amount, 'CARD', CONCAT('RPT-', @o1, '-1') FROM Orders WHERE order_id = @o1;
-- U05: balance is zero, so the order is closed ...
UPDATE Orders SET status = 'CLOSED', closed_at = NOW() WHERE order_id = @o1;
-- U06: ... and the reservation completed
UPDATE Reservations SET status = 'COMPLETED' WHERE reservation_id = @r1;
SELECT * FROM v_order_balances WHERE order_id = @o1;
-- U07: the manager changes the display exchange rate
UPDATE Exchange_Rates SET units_per_usd = 52.2500, updated_at = NOW() WHERE currency_code = 'TRY';
-- I14: a second reservation that the customer later cancels
INSERT INTO Reservations (customer_id, table_id, starts_at, ends_at, party_size)
VALUES (@c2, @t13, NOW() + INTERVAL 2 DAY, NOW() + INTERVAL 2 DAY + INTERVAL 2 HOUR, 2);
SET @r2 = LAST_INSERT_ID();
-- D02: the takeaway guest changes their mind: remove the line ...
DELETE FROM Order_Items WHERE order_id = @o2 AND line_number = 1;
-- U08: ... and cancel the empty takeaway order
UPDATE Orders SET status = 'CANCELLED' WHERE order_id = @o2;
-- D03: the customer calls to cancel; the future booking has no history and is deleted
DELETE FROM Reservations WHERE reservation_id = @r2;
-- D04: delete the menu item that was added by mistake (never ordered)
INSERT INTO Menu_Items (item_code, item_name, category, current_price) VALUES ('TEST-01', 'Typo item', 'Drinks', 1.00);
DELETE FROM Menu_Items WHERE item_code = 'TEST-01';
-- D05: delete a customer record created twice by mistake (no orders, no reservations)
INSERT INTO Customers (first_name, last_name) VALUES ('Duplicate', 'Entry');
DELETE FROM Customers WHERE first_name = 'Duplicate' AND last_name = 'Entry'
  AND NOT EXISTS (SELECT 1 FROM Orders o WHERE o.customer_id = Customers.customer_id)
  AND NOT EXISTS (SELECT 1 FROM Reservations r WHERE r.customer_id = Customers.customer_id);
-- D06: delete an inactive employee who never handled an order or payment
INSERT INTO Employees (employee_code, first_name, last_name, role, hired_on, is_active)
VALUES ('EMP-T99', 'Trial', 'Day', 'CHEF', CURDATE(), FALSE);
DELETE FROM Employees WHERE employee_code = 'EMP-T99' AND is_active = FALSE;
SELECT 'customers' AS relation, COUNT(*) AS rows_now FROM Customers
UNION ALL SELECT 'orders', COUNT(*) FROM Orders
UNION ALL SELECT 'order_items', COUNT(*) FROM Order_Items
UNION ALL SELECT 'payments', COUNT(*) FROM Payments;
ROLLBACK;
