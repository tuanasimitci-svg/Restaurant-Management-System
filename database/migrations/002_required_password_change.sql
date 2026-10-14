-- Additive account state only. Preserve existing passwords, identities and sessions.
-- Apply once after migration 001, with a private backup and owner approval.
-- MariaDB 10.4.32 / MySQL 8.0.16+. Never reset/reseed to recover a DDL error.
USE restaurant_management_db;
ALTER TABLE User_Accounts
 ADD COLUMN must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
 ADD CONSTRAINT ck_user_accounts_password_change CHECK (must_change_password IN (0,1));
