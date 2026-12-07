-- Migration 005: item-based payments ("2 Lahmacun + 1 tea are mine").
-- Additive only. Payments.amount stays the amount of record and existing payments keep working:
-- a payment without Payment_Items rows is an unallocated amount that lowers the balance but no line.
-- Run 005_status.sql first and apply only when every object is absent. DDL commits implicitly.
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

DELIMITER $$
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
