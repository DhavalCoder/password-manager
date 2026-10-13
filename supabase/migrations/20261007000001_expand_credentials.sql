-- 0002_expand_credentials.sql
-- Expand the credentials table for full V2 encryption

ALTER TABLE credentials ADD COLUMN IF NOT EXISTS encrypted_password TEXT;
ALTER TABLE credentials ADD COLUMN IF NOT EXISTS encrypted_title TEXT;
ALTER TABLE credentials ADD COLUMN IF NOT EXISTS encrypted_username TEXT;
ALTER TABLE credentials ADD COLUMN IF NOT EXISTS encrypted_url TEXT;
ALTER TABLE credentials ADD COLUMN IF NOT EXISTS enc_version INT DEFAULT 1;

-- Notice: We do NOT drop the old title, username, access_url, password_hash columns yet. 
-- The lazy migration will dual-write to the new columns, and we drop the old ones in a later phase.
