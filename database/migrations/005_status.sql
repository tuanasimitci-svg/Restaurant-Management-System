-- Read-only. All rows 0: apply 005. All present (1, 1, 1): already applied. Mixed: stop and review.
SELECT 'Payment_Items' AS object_name, COUNT(*) AS present FROM INFORMATION_SCHEMA.TABLES
 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Payment_Items'
UNION ALL
SELECT 'bi_payment_items_validate', COUNT(*) FROM INFORMATION_SCHEMA.TRIGGERS
 WHERE TRIGGER_SCHEMA = DATABASE() AND TRIGGER_NAME = 'bi_payment_items_validate'
UNION ALL
SELECT 'bu_payment_items_validate', COUNT(*) FROM INFORMATION_SCHEMA.TRIGGERS
 WHERE TRIGGER_SCHEMA = DATABASE() AND TRIGGER_NAME = 'bu_payment_items_validate';
