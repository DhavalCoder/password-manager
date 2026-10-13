-- Legacy installations sometimes require title even though V2 credentials
-- encrypt titles client-side and intentionally leave the plaintext column null.
ALTER TABLE public.credentials
ALTER COLUMN title DROP NOT NULL;
