-- Preserve distinct machine credentials from flexible imports. All values are
-- encrypted in the browser before they reach these columns.
ALTER TABLE public.credentials
  ADD COLUMN IF NOT EXISTS encrypted_api_key TEXT,
  ADD COLUMN IF NOT EXISTS encrypted_secret_key TEXT,
  ADD COLUMN IF NOT EXISTS encrypted_phone TEXT;
