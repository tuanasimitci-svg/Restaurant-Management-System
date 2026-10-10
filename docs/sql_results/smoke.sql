SET SESSION sql_mode='STRICT_TRANS_TABLES,ONLY_FULL_GROUP_BY,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';
-- MariaDB phase 2 smoke verification; transaction-scoped fixtures.
-- Use restaurant_management_db installed with schema_mariadb.sql.
-- Execute in one Workbench connection; stop on error and ROLLBACK.
-- Each result must be PASS. No committed fixture data remains.
USE restaurant_management_db;
SET SESSION sql_mode = 'STRICT_TRANS_TABLES,ONLY_FULL_GROUP_BY,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';
START TRANSACTION;
SET @smoke_tag = LEFT(REPLACE(UUID(), '-', ''), 24);

INSERT INTO Customers(first_name,last_name) VALUES ('Smoke','Customer');
SET @smoke_customer = LAST_INSERT_ID();
INSERT INTO Employees(employee_code,first_name,last_name,role,hired_on)
VALUES (CONCAT('SMK-',@smoke_tag),'Smoke','Cashier','CASHIER',CURRENT_DATE);
SET @smoke_employee = LAST_INSERT_ID();
INSERT INTO Menu_Items(item_code,item_name,category,current_price)
VALUES (CONCAT('SMK-',@smoke_tag),'Smoke Item','Verification',12.50);
SET @smoke_menu = LAST_INSERT_ID();
INSERT INTO Orders(customer_id,employee_id,order_type,total_amount)
VALUES (@smoke_customer,@smoke_employee,'TAKEAWAY',999.99);
SET @smoke_order = LAST_INSERT_ID();
SELECT 'empty order initialization' AS test,
       IF(total_amount = 0.00,'PASS','FAIL') AS result
FROM Orders WHERE order_id = @smoke_order;

INSERT INTO Order_Items(order_id,line_number,menu_item_id,quantity)
VALUES (@smoke_order,1,@smoke_menu,2);
SELECT 'insert total' AS test, IF(total_amount = 25.00,'PASS','FAIL') AS result
FROM Orders WHERE order_id = @smoke_order;

UPDATE Menu_Items SET current_price = 20.00 WHERE menu_item_id = @smoke_menu;
SELECT 'historical price' AS test, IF(unit_price = 12.50,'PASS','FAIL') AS result
FROM Order_Items WHERE order_id = @smoke_order AND line_number = 1;
INSERT INTO Order_Items(order_id,line_number,menu_item_id,quantity)
VALUES (@smoke_order,2,@smoke_menu,1);
SELECT 'new price snapshot' AS test, IF(unit_price = 20.00,'PASS','FAIL') AS result
FROM Order_Items WHERE order_id = @smoke_order AND line_number = 2;
UPDATE Order_Items SET quantity = 3 WHERE order_id = @smoke_order AND line_number = 1;
SELECT 'update total' AS test, IF(total_amount = 57.50,'PASS','FAIL') AS result
FROM Orders WHERE order_id = @smoke_order;

DELETE FROM Order_Items WHERE order_id = @smoke_order AND line_number = 2;
SELECT 'delete total' AS test, IF(total_amount = 37.50,'PASS','FAIL') AS result
FROM Orders WHERE order_id = @smoke_order;
SAVEPOINT smoke_before_change;
UPDATE Order_Items SET quantity = 9 WHERE order_id = @smoke_order AND line_number = 1;
ROLLBACK TO SAVEPOINT smoke_before_change;
SELECT 'savepoint rollback total' AS test, IF(total_amount = 37.50,'PASS','FAIL') AS result
FROM Orders WHERE order_id = @smoke_order;
SELECT 'savepoint rollback quantity' AS test, IF(quantity = 3,'PASS','FAIL') AS result
FROM Order_Items WHERE order_id = @smoke_order AND line_number = 1;
INSERT INTO Order_Items(order_id,line_number,menu_item_id,quantity)
VALUES (@smoke_order,3,@smoke_menu,1);
UPDATE Orders SET status = 'BILLED' WHERE order_id = @smoke_order;
INSERT INTO Payments(order_id,employee_id,amount,method,payment_reference)
VALUES (@smoke_order,@smoke_employee,10.00,'CASH',CONCAT('SMK-A-',@smoke_tag));
SELECT 'partial balance' AS test,
       IF(total_amount = 57.50 AND paid_amount = 10.00 AND balance_due = 47.50,'PASS','FAIL') AS result
FROM v_order_balances WHERE order_id = @smoke_order;
INSERT INTO Payments(order_id,employee_id,amount,method,payment_reference)
VALUES (@smoke_order,@smoke_employee,47.50,'CARD',CONCAT('SMK-B-',@smoke_tag));
SELECT 'two lines two payments balance' AS test,
       IF(total_amount = 57.50 AND paid_amount = 57.50 AND balance_due = 0.00,'PASS','FAIL') AS result
FROM v_order_balances WHERE order_id = @smoke_order;
SELECT 'total audit' AS test,
       IF(stored_total = 57.50 AND computed_total = 57.50 AND difference = 0.00,'PASS','FAIL') AS result
FROM v_order_total_audit WHERE order_id = @smoke_order;

SELECT COALESCE(SUM(total_amount),0.00), COUNT(*) INTO @smoke_sales_before,@smoke_count_before
FROM Orders WHERE status = 'CLOSED' AND DATE(closed_at) = CURRENT_DATE;
UPDATE Orders SET status = 'CLOSED', closed_at = CURRENT_TIMESTAMP WHERE order_id = @smoke_order;
SELECT 'daily sales delta' AS test,
       IF(sales_amount = @smoke_sales_before + 57.50 AND order_count = @smoke_count_before + 1,'PASS','FAIL') AS result
FROM v_daily_sales WHERE sales_date = CURRENT_DATE;
ROLLBACK;
SELECT 'full rollback removes fixture' AS test,
       IF(COUNT(*) = 0,'PASS','FAIL') AS result
FROM Orders WHERE order_id = @smoke_order;
