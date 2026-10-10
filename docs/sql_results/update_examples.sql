SET SESSION sql_mode='STRICT_TRANS_TABLES,ONLY_FULL_GROUP_BY,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';
-- U01-U05: five updates on newly inserted transaction-local fixtures ONLY.
-- No main dataset row is targeted. Nothing is committed.
USE restaurant_management_db;
START TRANSACTION;
SET @fixture_tag=LEFT(REPLACE(UUID(),'-',''),20);
INSERT INTO Customers(first_name,last_name) VALUES ('Update','Fixture');
SET @fixture_customer=LAST_INSERT_ID();
INSERT INTO Restaurant_Tables(table_number,capacity) VALUES (60000,4);
SET @fixture_table=LAST_INSERT_ID();
INSERT INTO Employees(employee_code,first_name,last_name,role,hired_on) VALUES (CONCAT('U-',@fixture_tag),'Update','Fixture','WAITER','2025-01-01');
SET @fixture_employee=LAST_INSERT_ID();
INSERT INTO Menu_Items(item_code,item_name,category,current_price) VALUES (CONCAT('U-',@fixture_tag),'Update Fixture','Test',50.00);
SET @fixture_menu=LAST_INSERT_ID();
INSERT INTO Reservations(customer_id,table_id,starts_at,ends_at,party_size) VALUES (@fixture_customer,@fixture_table,'2040-01-01 18:00:00','2040-01-01 20:00:00',2);
SET @fixture_reservation=LAST_INSERT_ID();
-- U01: change a customer's contact details.
UPDATE Customers SET phone='+905559990001' WHERE customer_id=@fixture_customer;
-- U02: increase the fixture table capacity.
UPDATE Restaurant_Tables SET capacity=6 WHERE table_id=@fixture_table;
-- U03: change the fixture employee's role.
UPDATE Employees SET role='CASHIER' WHERE employee_id=@fixture_employee;
-- U04: change a menu price for future orders.
UPDATE Menu_Items SET current_price=55.00 WHERE menu_item_id=@fixture_menu;
-- U05: cancel the fixture booking without deleting history.
UPDATE Reservations SET status='CANCELLED' WHERE reservation_id=@fixture_reservation;
SELECT 'U01' AS test,IF(phone='+905559990001','PASS','FAIL') AS result FROM Customers WHERE customer_id=@fixture_customer;
SELECT 'U02' AS test,IF(capacity=6,'PASS','FAIL') AS result FROM Restaurant_Tables WHERE table_id=@fixture_table;
SELECT 'U03' AS test,IF(role='CASHIER','PASS','FAIL') AS result FROM Employees WHERE employee_id=@fixture_employee;
SELECT 'U04' AS test,IF(current_price=55.00,'PASS','FAIL') AS result FROM Menu_Items WHERE menu_item_id=@fixture_menu;
SELECT 'U05' AS test,IF(status='CANCELLED','PASS','FAIL') AS result FROM Reservations WHERE reservation_id=@fixture_reservation;
ROLLBACK;
