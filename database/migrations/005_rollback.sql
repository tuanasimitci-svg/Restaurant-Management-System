-- Removes item allocations. Back up first: which items each payment covered is lost.
-- Payments and their amounts are unaffected; every bill keeps the same paid amount and balance.
DROP TRIGGER IF EXISTS bu_payment_items_validate;
DROP TRIGGER IF EXISTS bi_payment_items_validate;
DROP TABLE Payment_Items;
