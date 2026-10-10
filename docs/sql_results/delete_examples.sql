SET SESSION sql_mode='STRICT_TRANS_TABLES,ONLY_FULL_GROUP_BY,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';
-- D01-D05: five explicit deletes of this transaction's NEW fixtures ONLY.
-- Referencing child fixture is removed first; no FK checks are disabled.
USE restaurant_management_db;
START TRANSACTION;
SET @fixture_tag=LEFT(REPLACE(UUID(),'-',''),20);
INSERT INTO Customers(first_name,last_name) VALUES ('Delete','Fixture');
SET @fixture_customer=LAST_INSERT_ID();
INSERT INTO Restaurant_Tables(table_number,capacity) VALUES (60000,4);
SET @fixture_table=LAST_INSERT_ID();
INSERT INTO Employees(employee_code,first_name,last_name,role,hired_on) VALUES (CONCAT('D-',@fixture_tag),'Delete','Fixture','WAITER','2025-01-01');
SET @fixture_employee=LAST_INSERT_ID();
INSERT INTO Menu_Items(item_code,item_name,category,current_price) VALUES (CONCAT('D-',@fixture_tag),'Delete Fixture','Test',50.00);
SET @fixture_menu=LAST_INSERT_ID();
INSERT INTO Reservations(customer_id,table_id,starts_at,ends_at,party_size) VALUES (@fixture_customer,@fixture_table,'2040-01-01 18:00:00','2040-01-01 20:00:00',2);
SET @fixture_reservation=LAST_INSERT_ID();
-- D01: remove our fixture reservation.
DELETE FROM Reservations WHERE reservation_id=@fixture_reservation;
SELECT 'D01' AS test,IF(COUNT(*)=0,'PASS','FAIL') AS result FROM Reservations WHERE reservation_id=@fixture_reservation;
-- D02: remove our unused fixture menu item.
DELETE FROM Menu_Items WHERE menu_item_id=@fixture_menu;
SELECT 'D02' AS test,IF(COUNT(*)=0,'PASS','FAIL') AS result FROM Menu_Items WHERE menu_item_id=@fixture_menu;
-- D03: remove our unreferenced fixture employee.
DELETE FROM Employees WHERE employee_id=@fixture_employee;
SELECT 'D03' AS test,IF(COUNT(*)=0,'PASS','FAIL') AS result FROM Employees WHERE employee_id=@fixture_employee;
-- D04: remove our table after its fixture reservation is gone.
DELETE FROM Restaurant_Tables WHERE table_id=@fixture_table;
SELECT 'D04' AS test,IF(COUNT(*)=0,'PASS','FAIL') AS result FROM Restaurant_Tables WHERE table_id=@fixture_table;
-- D05: remove our customer after its fixture reservation is gone.
DELETE FROM Customers WHERE customer_id=@fixture_customer;
SELECT 'D05' AS test,IF(COUNT(*)=0,'PASS','FAIL') AS result FROM Customers WHERE customer_id=@fixture_customer;
ROLLBACK;
