-- Some databases already had a TEXT credentials.client_id (from pre-migration
-- code), so 20261013000000's ADD COLUMN IF NOT EXISTS kept the wrong type and
-- the link-check trigger failed every insert with "operator does not exist:
-- uuid = text". Convert it to UUID with a real foreign key. No-op elsewhere.

-- The link-check trigger depends on client_id (and its uuid comparison is what
-- fails), so take it off while the column is converted, then put it back.
DROP TRIGGER IF EXISTS credentials_check_links ON public.credentials;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'credentials'
      AND column_name = 'client_id' AND data_type <> 'uuid'
  ) THEN
    -- Anything that isn't a valid UUID can't reference a client; clear it.
    UPDATE public.credentials SET client_id = NULL
    WHERE client_id IS NOT NULL
      AND client_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

    ALTER TABLE public.credentials ALTER COLUMN client_id TYPE UUID USING client_id::uuid;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.credentials'::regclass AND contype = 'f'
      AND pg_get_constraintdef(oid) LIKE 'FOREIGN KEY (client_id)%'
  ) THEN
    -- Drop links to clients that don't exist before adding the constraint.
    UPDATE public.credentials c SET client_id = NULL
    WHERE client_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.clients WHERE id = c.client_id);

    ALTER TABLE public.credentials
      ADD CONSTRAINT credentials_client_id_fkey
      FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE TRIGGER credentials_check_links
BEFORE INSERT OR UPDATE OF category_id, client_id ON public.credentials
FOR EACH ROW EXECUTE FUNCTION public.check_credential_links();
