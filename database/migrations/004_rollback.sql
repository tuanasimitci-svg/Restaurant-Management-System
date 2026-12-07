-- Removes Turkish product names and the stored rate. Back up first: both are lost.
-- Amounts are unaffected (they were always stored in US dollars).
DROP TABLE Exchange_Rates;
ALTER TABLE Menu_Items
  DROP CONSTRAINT ck_menu_name_tr,
  DROP COLUMN item_name_tr;
