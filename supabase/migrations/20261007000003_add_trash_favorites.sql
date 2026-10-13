-- 0004_add_trash_favorites.sql
-- Add support for favorites and soft deletion (Trash)

ALTER TABLE credentials ADD COLUMN IF NOT EXISTS is_favorite BOOLEAN DEFAULT false;
ALTER TABLE credentials ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
