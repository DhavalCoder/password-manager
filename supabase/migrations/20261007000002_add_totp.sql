-- 0003_add_totp_and_type.sql
-- Expand credentials to support TOTP secrets

ALTER TABLE credentials ADD COLUMN IF NOT EXISTS encrypted_totp_secret TEXT;
