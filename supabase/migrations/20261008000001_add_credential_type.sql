-- Existing projects may have created credentials before the baseline migration.
-- Ensure imported records can carry their safe, non-secret classification.
ALTER TABLE public.credentials
ADD COLUMN IF NOT EXISTS credential_type TEXT NOT NULL DEFAULT 'password';

UPDATE public.credentials
SET credential_type = 'password'
WHERE credential_type IS NULL OR BTRIM(credential_type) = '';
