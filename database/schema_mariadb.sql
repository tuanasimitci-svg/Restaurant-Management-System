-- Restaurant Management System - MariaDB phase 2
-- Target: MariaDB 10.4.32; project database only; first install, no reset.
-- First installation only. No DROP, TRUNCATE, seed data, accounts, or passwords.
-- DDL is not transactionally rolled back as a whole. Stop on the first error.
CREATE DATABASE restaurant_management_db
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE restaurant_management_db;
SET SESSION sql_mode = 'STRICT_TRANS_TABLES,ONLY_FULL_GROUP_BY,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';

CREATE TABLE Customers (
  customer_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  first_name VARCHAR(80) NOT NULL,
  last_name VARCHAR(80) NOT NULL,
  phone VARCHAR(25) NULL,
  email VARCHAR(254) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (customer_id),
  CONSTRAINT uq_customers_email UNIQUE (email),
  CONSTRAINT ck_customers_first_name CHECK (CHAR_LENGTH(TRIM(first_name)) > 0),
  CONSTRAINT ck_customers_last_name CHECK (CHAR_LENGTH(TRIM(last_name)) > 0),
  CONSTRAINT ck_customers_phone CHECK (phone IS NULL OR CHAR_LENGTH(TRIM(phone)) > 0),
  CONSTRAINT ck_customers_email CHECK (email IS NULL OR CHAR_LENGTH(TRIM(email)) > 0)
) ENGINE=InnoDB;

CREATE TABLE Restaurant_Tables (
  table_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  table_number SMALLINT UNSIGNED NOT NULL,
  capacity SMALLINT UNSIGNED NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (table_id),
  CONSTRAINT uq_restaurant_tables_number UNIQUE (table_number),
  CONSTRAINT ck_tables_number CHECK (table_number > 0),
  CONSTRAINT ck_tables_capacity CHECK (capacity BETWEEN 1 AND 100),
  CONSTRAINT ck_tables_active CHECK (is_active IN (0,1))
) ENGINE=InnoDB;

CREATE TABLE Employees (
  employee_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  employee_code VARCHAR(30) NOT NULL,
  first_name VARCHAR(80) NOT NULL,
  last_name VARCHAR(80) NOT NULL,
  role VARCHAR(20) NOT NULL,
  email VARCHAR(254) NULL,
  hired_on DATE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (employee_id),
  CONSTRAINT uq_employees_code UNIQUE (employee_code),
  CONSTRAINT uq_employees_email UNIQUE (email),
  CONSTRAINT ck_employees_code CHECK (CHAR_LENGTH(TRIM(employee_code)) > 0),
  CONSTRAINT ck_employees_first_name CHECK (CHAR_LENGTH(TRIM(first_name)) > 0),
  CONSTRAINT ck_employees_last_name CHECK (CHAR_LENGTH(TRIM(last_name)) > 0),
  CONSTRAINT ck_employees_email CHECK (email IS NULL OR CHAR_LENGTH(TRIM(email)) > 0),
  CONSTRAINT ck_employees_role CHECK (role IN ('MANAGER','WAITER','CASHIER','CHEF')),
  CONSTRAINT ck_employees_active CHECK (is_active IN (0,1))
) ENGINE=InnoDB;

CREATE TABLE Menu_Items (
  menu_item_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  item_code VARCHAR(30) NOT NULL,
  item_name VARCHAR(120) NOT NULL,
  item_name_tr VARCHAR(120) NULL,
  description VARCHAR(500) NULL,
  category VARCHAR(60) NOT NULL,
  image_path VARCHAR(255) NULL,
  current_price DECIMAL(10,2) NOT NULL,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (menu_item_id),
  CONSTRAINT uq_menu_items_code UNIQUE (item_code),
  CONSTRAINT ck_menu_code CHECK (CHAR_LENGTH(TRIM(item_code)) > 0),
  CONSTRAINT ck_menu_name CHECK (CHAR_LENGTH(TRIM(item_name)) > 0),
  CONSTRAINT ck_menu_name_tr CHECK (item_name_tr IS NULL OR CHAR_LENGTH(TRIM(item_name_tr)) > 0),
  CONSTRAINT ck_menu_category CHECK (CHAR_LENGTH(TRIM(category)) > 0),
  CONSTRAINT ck_menu_price CHECK (current_price > 0),
  CONSTRAINT ck_menu_available CHECK (is_available IN (0,1))
) ENGINE=InnoDB;

-- Fixed display rate for Turkish (amounts are always stored in US dollars).
CREATE TABLE Exchange_Rates (
  currency_code CHAR(3) NOT NULL,
  units_per_usd DECIMAL(12,4) NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (currency_code),
  CONSTRAINT ck_exchange_rates_code CHECK (CHAR_LENGTH(currency_code) = 3 AND currency_code = UPPER(currency_code)),
  CONSTRAINT ck_exchange_rates_rate CHECK (units_per_usd > 0)
) ENGINE=InnoDB;

CREATE TABLE Reservations (
  reservation_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  customer_id BIGINT UNSIGNED NOT NULL,
  table_id BIGINT UNSIGNED NOT NULL,
  starts_at DATETIME NOT NULL,
  ends_at DATETIME NOT NULL,
  party_size SMALLINT UNSIGNED NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'CONFIRMED',
  notes VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (reservation_id),
  KEY ix_reservations_table_interval (table_id, status, starts_at, ends_at),
  KEY ix_reservations_customer_start (customer_id, starts_at),
  CONSTRAINT fk_reservations_customer FOREIGN KEY (customer_id) REFERENCES Customers(customer_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_reservations_table FOREIGN KEY (table_id) REFERENCES Restaurant_Tables(table_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT ck_reservations_interval CHECK (ends_at > starts_at),
  CONSTRAINT ck_reservations_party CHECK (party_size BETWEEN 1 AND 100),
  CONSTRAINT ck_reservations_status CHECK (status IN ('CONFIRMED','SEATED','COMPLETED','CANCELLED','NO_SHOW'))
) ENGINE=InnoDB;

CREATE TABLE Orders (
  order_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  customer_id BIGINT UNSIGNED NULL,
  table_id BIGINT UNSIGNED NULL,
  employee_id BIGINT UNSIGNED NOT NULL,
  order_type VARCHAR(20) NOT NULL DEFAULT 'DINE_IN',
  status VARCHAR(20) NOT NULL DEFAULT 'OPEN',
  ordered_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  closed_at DATETIME NULL,
  total_amount DECIMAL(18,2) NOT NULL DEFAULT 0.00 COMMENT 'Trigger-maintained sum of quantity * unit_price; not application writable',
  PRIMARY KEY (order_id),
  KEY ix_orders_customer_date (customer_id, ordered_at),
  KEY ix_orders_table_status (table_id, status),
  KEY ix_orders_employee (employee_id),
  KEY ix_orders_closed_status (status, closed_at),
  CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id) REFERENCES Customers(customer_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_orders_table FOREIGN KEY (table_id) REFERENCES Restaurant_Tables(table_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_orders_employee FOREIGN KEY (employee_id) REFERENCES Employees(employee_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT ck_orders_type CHECK (order_type IN ('DINE_IN','TAKEAWAY')),
  CONSTRAINT ck_orders_table_type CHECK ((order_type = 'DINE_IN' AND table_id IS NOT NULL) OR (order_type = 'TAKEAWAY' AND table_id IS NULL)),
  CONSTRAINT ck_orders_status CHECK (status IN ('OPEN','BILLED','CLOSED','CANCELLED')),
  CONSTRAINT ck_orders_total CHECK (total_amount >= 0),
  CONSTRAINT ck_orders_closed_time CHECK ((status = 'CLOSED' AND closed_at IS NOT NULL AND closed_at >= ordered_at) OR (status <> 'CLOSED' AND closed_at IS NULL))
) ENGINE=InnoDB;

CREATE TABLE Order_Items (
  order_id BIGINT UNSIGNED NOT NULL,
  line_number SMALLINT UNSIGNED NOT NULL,
  menu_item_id BIGINT UNSIGNED NOT NULL,
  quantity SMALLINT UNSIGNED NOT NULL,
  unit_price DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT 'Immutable menu price snapshot captured by BEFORE INSERT trigger',
  notes VARCHAR(500) NULL,
  PRIMARY KEY (order_id, line_number),
  KEY ix_order_items_menu (menu_item_id),
  CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES Orders(order_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_order_items_menu FOREIGN KEY (menu_item_id) REFERENCES Menu_Items(menu_item_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT ck_order_items_line CHECK (line_number > 0),
  CONSTRAINT ck_order_items_quantity CHECK (quantity BETWEEN 1 AND 999),
  CONSTRAINT ck_order_items_price CHECK (unit_price > 0)
) ENGINE=InnoDB;

CREATE TABLE Payments (
  payment_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id BIGINT UNSIGNED NOT NULL,
  employee_id BIGINT UNSIGNED NOT NULL,
  amount DECIMAL(18,2) NOT NULL,
  method VARCHAR(20) NOT NULL,
  payment_reference VARCHAR(80) NOT NULL COMMENT 'Unique idempotency reference, including cash receipts',
  paid_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (payment_id),
  CONSTRAINT uq_payments_reference UNIQUE (payment_reference),
  KEY ix_payments_order (order_id),
  KEY ix_payments_employee (employee_id),
  KEY ix_payments_date (paid_at),
  CONSTRAINT fk_payments_order FOREIGN KEY (order_id) REFERENCES Orders(order_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_payments_employee FOREIGN KEY (employee_id) REFERENCES Employees(employee_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT ck_payments_amount CHECK (amount > 0),
  CONSTRAINT ck_payments_method CHECK (method IN ('CASH','CARD','BANK_TRANSFER')),
  CONSTRAINT ck_payments_reference CHECK (CHAR_LENGTH(TRIM(payment_reference)) > 0)
) ENGINE=InnoDB;

-- Item-based payments (migration 005). Payments.amount stays the amount of record.
CREATE TABLE Payment_Items (
  payment_id BIGINT UNSIGNED NOT NULL,
  order_id BIGINT UNSIGNED NOT NULL,
  line_number SMALLINT UNSIGNED NOT NULL,
  quantity SMALLINT UNSIGNED NOT NULL,
  amount DECIMAL(18,2) NOT NULL COMMENT 'quantity x Order_Items.unit_price, in US dollars',
  PRIMARY KEY (payment_id, order_id, line_number),
  KEY ix_payment_items_line (order_id, line_number),
  CONSTRAINT fk_payment_items_payment FOREIGN KEY (payment_id) REFERENCES Payments(payment_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_payment_items_line FOREIGN KEY (order_id, line_number) REFERENCES Order_Items(order_id, line_number) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT ck_payment_items_quantity CHECK (quantity BETWEEN 1 AND 999),
  CONSTRAINT ck_payment_items_amount CHECK (amount > 0)
) ENGINE=InnoDB;

-- Optional 1:1 association. Do not copy reservation attributes into Orders.
CREATE TABLE Reservation_Orders (
  reservation_id BIGINT UNSIGNED NOT NULL,
  order_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (reservation_id),
  CONSTRAINT uq_reservation_orders_order UNIQUE (order_id),
  CONSTRAINT fk_reservation_orders_reservation FOREIGN KEY (reservation_id) REFERENCES Reservations(reservation_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_reservation_orders_order FOREIGN KEY (order_id) REFERENCES Orders(order_id) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB;

DELIMITER $$
CREATE TRIGGER bi_orders_initialize_total
BEFORE INSERT ON Orders FOR EACH ROW
BEGIN
  SET NEW.total_amount = 0.00;
END$$

CREATE TRIGGER bi_order_items_validate
BEFORE INSERT ON Order_Items FOR EACH ROW
BEGIN
  DECLARE v_status VARCHAR(20) DEFAULT NULL;
  DECLARE v_price DECIMAL(10,2) DEFAULT NULL;
  DECLARE v_available BOOLEAN DEFAULT FALSE;
  -- Lock the order before any item change; payment/closing transactions use it too.
  SELECT status INTO v_status FROM Orders WHERE order_id = NEW.order_id FOR UPDATE;
  IF v_status IS NULL OR v_status <> 'OPEN' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Items require an existing OPEN order';
  END IF;
  SELECT current_price, is_available INTO v_price, v_available
    FROM Menu_Items WHERE menu_item_id = NEW.menu_item_id LOCK IN SHARE MODE;
  IF v_price IS NULL OR v_available <> TRUE THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Menu item is missing or unavailable';
  END IF;
  SET NEW.unit_price = v_price;
END$$

CREATE TRIGGER bu_order_items_validate
BEFORE UPDATE ON Order_Items FOR EACH ROW
BEGIN
  DECLARE v_status VARCHAR(20) DEFAULT NULL;
  IF NEW.order_id <> OLD.order_id OR NEW.line_number <> OLD.line_number
     OR NEW.menu_item_id <> OLD.menu_item_id OR NEW.unit_price <> OLD.unit_price THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Item identity and historical price are immutable';
  END IF;
  SELECT status INTO v_status FROM Orders WHERE order_id = OLD.order_id FOR UPDATE;
  IF v_status IS NULL OR v_status <> 'OPEN' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only OPEN order items can be updated';
  END IF;
END$$

CREATE TRIGGER bd_order_items_validate
BEFORE DELETE ON Order_Items FOR EACH ROW
BEGIN
  DECLARE v_status VARCHAR(20) DEFAULT NULL;
  SELECT status INTO v_status FROM Orders WHERE order_id = OLD.order_id FOR UPDATE;
  IF v_status IS NULL OR v_status <> 'OPEN' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only OPEN order items can be deleted';
  END IF;
END$$

-- Atomic deltas avoid stale SUM snapshots under concurrent writes.
CREATE TRIGGER ai_order_items_total
AFTER INSERT ON Order_Items FOR EACH ROW
BEGIN
  UPDATE Orders SET total_amount = total_amount + NEW.quantity * NEW.unit_price
  WHERE order_id = NEW.order_id;
END$$

CREATE TRIGGER au_order_items_total
AFTER UPDATE ON Order_Items FOR EACH ROW
BEGIN
  UPDATE Orders SET total_amount = total_amount
    - OLD.quantity * OLD.unit_price + NEW.quantity * NEW.unit_price
  WHERE order_id = NEW.order_id;
END$$

CREATE TRIGGER ad_order_items_total
AFTER DELETE ON Order_Items FOR EACH ROW
BEGIN
  UPDATE Orders SET total_amount = total_amount - OLD.quantity * OLD.unit_price
  WHERE order_id = OLD.order_id;
END$$

-- Same lock order as payments (Orders first), so two cashiers on one bill are serialized.
CREATE TRIGGER bi_payment_items_validate
BEFORE INSERT ON Payment_Items FOR EACH ROW
BEGIN
  DECLARE v_status VARCHAR(20) DEFAULT NULL;
  DECLARE v_payment_order BIGINT UNSIGNED DEFAULT NULL;
  DECLARE v_payment_amount DECIMAL(18,2) DEFAULT NULL;
  DECLARE v_ordered SMALLINT UNSIGNED DEFAULT NULL;
  DECLARE v_price DECIMAL(10,2) DEFAULT NULL;
  DECLARE v_line_paid INT UNSIGNED DEFAULT 0;
  DECLARE v_allocated DECIMAL(18,2) DEFAULT 0.00;
  SELECT status INTO v_status FROM Orders WHERE order_id = NEW.order_id FOR UPDATE;
  IF v_status IS NULL OR v_status <> 'BILLED' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Item payments require a BILLED order';
  END IF;
  SELECT order_id, amount INTO v_payment_order, v_payment_amount
    FROM Payments WHERE payment_id = NEW.payment_id FOR UPDATE;
  IF v_payment_order IS NULL OR v_payment_order <> NEW.order_id THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Payment item must belong to the order of its payment';
  END IF;
  SELECT quantity, unit_price INTO v_ordered, v_price
    FROM Order_Items WHERE order_id = NEW.order_id AND line_number = NEW.line_number FOR UPDATE;
  IF v_ordered IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Order line does not exist';
  END IF;
  IF NEW.amount <> NEW.quantity * v_price THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Item amount must equal quantity times the line unit price';
  END IF;
  SELECT COALESCE(SUM(quantity), 0) INTO v_line_paid
    FROM Payment_Items WHERE order_id = NEW.order_id AND line_number = NEW.line_number;
  IF v_line_paid + NEW.quantity > v_ordered THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Paid quantity exceeds the ordered quantity';
  END IF;
  SELECT COALESCE(SUM(amount), 0.00) INTO v_allocated
    FROM Payment_Items WHERE payment_id = NEW.payment_id;
  IF v_allocated + NEW.amount > v_payment_amount THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Item amounts exceed the payment amount';
  END IF;
END$$

-- A recorded allocation is history: changing it could break every rule above, so it is refused.
CREATE TRIGGER bu_payment_items_validate
BEFORE UPDATE ON Payment_Items FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Payment items are immutable';
END$$
DELIMITER ;

-- Aggregate children independently to avoid multiplying item/payment amounts.
CREATE SQL SECURITY INVOKER VIEW v_order_balances AS
SELECT o.order_id, o.customer_id, o.status, o.total_amount,
       COALESCE(p.paid_amount, 0.00) AS paid_amount,
       o.total_amount - COALESCE(p.paid_amount, 0.00) AS balance_due
FROM Orders AS o
LEFT JOIN (SELECT order_id, SUM(amount) AS paid_amount FROM Payments GROUP BY order_id) AS p
  ON p.order_id = o.order_id;

-- Sales recognition: closed bills by closing date, not cash collections.
CREATE SQL SECURITY INVOKER VIEW v_daily_sales AS
SELECT DATE(closed_at) AS sales_date, COUNT(*) AS order_count,
       SUM(total_amount) AS sales_amount
FROM Orders WHERE status = 'CLOSED'
GROUP BY DATE(closed_at);

CREATE SQL SECURITY INVOKER VIEW v_order_total_audit AS
SELECT o.order_id, o.total_amount AS stored_total,
       COALESCE(i.computed_total, 0.00) AS computed_total,
       o.total_amount - COALESCE(i.computed_total, 0.00) AS difference
FROM Orders AS o
LEFT JOIN (SELECT order_id, SUM(quantity * unit_price) AS computed_total
           FROM Order_Items GROUP BY order_id) AS i ON i.order_id = o.order_id;
