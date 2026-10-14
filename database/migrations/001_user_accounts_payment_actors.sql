-- Additive migration: reviewed project database only; no base-table changes.
-- Run 001_preflight.sql and preserve a private backup before executing once.
-- DDL commits independently. Stop on the first error; never reset/reseed.
USE restaurant_management_db;

CREATE TABLE User_Accounts (
  user_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  username VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  password_hash VARCHAR(512) NOT NULL,
  account_role VARCHAR(10) NOT NULL,
  employee_id BIGINT UNSIGNED NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  session_version BIGINT UNSIGNED NOT NULL DEFAULT 1,
  failed_login_attempts SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  locked_until DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  CONSTRAINT uq_user_accounts_username UNIQUE (username),
  CONSTRAINT uq_user_accounts_employee UNIQUE (employee_id),
  CONSTRAINT fk_user_accounts_employee FOREIGN KEY (employee_id)
    REFERENCES Employees(employee_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT ck_user_accounts_username CHECK (CHAR_LENGTH(TRIM(username)) BETWEEN 3 AND 80),
  CONSTRAINT ck_user_accounts_password CHECK (CHAR_LENGTH(password_hash) > 0),
  CONSTRAINT ck_user_accounts_role CHECK (account_role IN ('ADMIN','STAFF')),
  CONSTRAINT ck_user_accounts_staff_employee CHECK (account_role <> 'STAFF' OR employee_id IS NOT NULL),
  CONSTRAINT ck_user_accounts_active CHECK (is_active IN (0,1)),
  CONSTRAINT ck_user_accounts_session CHECK (session_version > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE Payment_Actors (
  payment_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (payment_id),
  KEY ix_payment_actors_user (user_id),
  CONSTRAINT fk_payment_actors_payment FOREIGN KEY (payment_id)
    REFERENCES Payments(payment_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_payment_actors_user FOREIGN KEY (user_id)
    REFERENCES User_Accounts(user_id) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
