-- Migration 004: Turkish product names and the fixed display exchange rate.
-- Additive only. Prices and payments stay in US dollars; the rate is used for display and for
-- converting a Turkish lira amount typed by the cashier into dollars before it is saved.
-- Run 004_status.sql first and apply only when both objects are absent. DDL commits implicitly.
ALTER TABLE Menu_Items
  ADD COLUMN item_name_tr VARCHAR(120) NULL AFTER item_name,
  ADD CONSTRAINT ck_menu_name_tr CHECK (item_name_tr IS NULL OR CHAR_LENGTH(TRIM(item_name_tr)) > 0);

CREATE TABLE Exchange_Rates (
  currency_code CHAR(3) NOT NULL,
  units_per_usd DECIMAL(12,4) NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (currency_code),
  CONSTRAINT ck_exchange_rates_code CHECK (CHAR_LENGTH(currency_code) = 3 AND currency_code = UPPER(currency_code)),
  CONSTRAINT ck_exchange_rates_rate CHECK (units_per_usd > 0)
) ENGINE=InnoDB;

-- Default: about 51 TRY per USD (mid-market, early December 2026). A manager changes it in the app.
INSERT INTO Exchange_Rates (currency_code, units_per_usd) VALUES ('TRY', 51.0000);
