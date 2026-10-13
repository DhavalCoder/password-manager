-- Phase 2: real clients & categories, automatic encrypted edit history.
--
-- Zero-knowledge note: client and category NAMES are encrypted in the browser
-- (encrypted_name). The history trigger copies ciphertext the server cannot
-- read. This migration is additive: older frontends keep working.

-- ---------------------------------------------------------------------------
-- Categories
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  encrypted_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS categories_owner_idx ON public.categories (owner_id);
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage their own categories" ON public.categories;
CREATE POLICY "Users manage their own categories"
ON public.categories FOR ALL
USING (auth.uid() = owner_id)
WITH CHECK (auth.uid() = owner_id);

-- ---------------------------------------------------------------------------
-- Clients
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  encrypted_name TEXT NOT NULL,
  encrypted_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS clients_owner_idx ON public.clients (owner_id);
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage their own clients" ON public.clients;
CREATE POLICY "Users manage their own clients"
ON public.clients FOR ALL
USING (auth.uid() = owner_id)
WITH CHECK (auth.uid() = owner_id);

-- ---------------------------------------------------------------------------
-- Credential links
-- ---------------------------------------------------------------------------

ALTER TABLE public.credentials
  ADD COLUMN IF NOT EXISTS category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS credentials_category_idx ON public.credentials (category_id);
CREATE INDEX IF NOT EXISTS credentials_client_idx ON public.credentials (client_id);
CREATE INDEX IF NOT EXISTS credentials_vault_idx ON public.credentials (vault_id);

-- A credential may only point at the writer's own client/category, so nobody
-- can attach their items to (or probe for) another user's records.
CREATE OR REPLACE FUNCTION public.check_credential_links()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.category_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.categories WHERE id = NEW.category_id AND owner_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Category does not belong to the current user';
  END IF;
  IF NEW.client_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.clients WHERE id = NEW.client_id AND owner_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Client does not belong to the current user';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public;

DROP TRIGGER IF EXISTS credentials_check_links ON public.credentials;
CREATE TRIGGER credentials_check_links
BEFORE INSERT OR UPDATE OF category_id, client_id ON public.credentials
FOR EACH ROW EXECUTE FUNCTION public.check_credential_links();

-- ---------------------------------------------------------------------------
-- Edit history (ciphertext snapshots, written only by trigger)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.credential_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  credential_id UUID NOT NULL REFERENCES public.credentials(id) ON DELETE CASCADE,
  vault_id UUID REFERENCES public.shared_vaults(id) ON DELETE CASCADE,
  changed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  snapshot JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS credential_history_credential_idx
  ON public.credential_history (credential_id, created_at DESC);
ALTER TABLE public.credential_history ENABLE ROW LEVEL SECURITY;

-- Readable by whoever can read the credential itself. No insert/update/delete
-- policies: rows are only created by the trigger and removed by cascade.
DROP POLICY IF EXISTS "Readers of a credential can read its history" ON public.credential_history;
CREATE POLICY "Readers of a credential can read its history"
ON public.credential_history FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM public.credentials c
    WHERE c.id = credential_id
      AND (
        (c.vault_id IS NULL AND c.owner_id = auth.uid())
        OR (c.vault_id IS NOT NULL AND public.is_vault_member(c.vault_id))
      )
  )
);

CREATE OR REPLACE FUNCTION public.record_credential_history()
RETURNS TRIGGER AS $$
BEGIN
  -- Only secret content changes are versioned (not favorite/trash/category moves).
  IF (OLD.encrypted_title, OLD.encrypted_username, OLD.encrypted_password,
      OLD.encrypted_api_key, OLD.encrypted_secret_key, OLD.encrypted_phone,
      OLD.encrypted_url, OLD.notes, OLD.encrypted_totp_secret)
     IS NOT DISTINCT FROM
     (NEW.encrypted_title, NEW.encrypted_username, NEW.encrypted_password,
      NEW.encrypted_api_key, NEW.encrypted_secret_key, NEW.encrypted_phone,
      NEW.encrypted_url, NEW.notes, NEW.encrypted_totp_secret)
     OR OLD.enc_version IS DISTINCT FROM 2
  THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.credential_history (credential_id, vault_id, changed_by, snapshot)
  VALUES (
    OLD.id,
    OLD.vault_id,
    auth.uid(),
    jsonb_build_object(
      'encrypted_title', OLD.encrypted_title,
      'encrypted_username', OLD.encrypted_username,
      'encrypted_password', OLD.encrypted_password,
      'encrypted_api_key', OLD.encrypted_api_key,
      'encrypted_secret_key', OLD.encrypted_secret_key,
      'encrypted_phone', OLD.encrypted_phone,
      'encrypted_url', OLD.encrypted_url,
      'notes', OLD.notes,
      'encrypted_totp_secret', OLD.encrypted_totp_secret,
      'credential_type', OLD.credential_type
    )
  );

  -- Keep the 20 most recent versions per credential.
  DELETE FROM public.credential_history
  WHERE credential_id = OLD.id
    AND id NOT IN (
      SELECT id FROM public.credential_history
      WHERE credential_id = OLD.id
      ORDER BY created_at DESC
      LIMIT 20
    );

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public;

DROP TRIGGER IF EXISTS credentials_record_history ON public.credentials;
CREATE TRIGGER credentials_record_history
BEFORE UPDATE ON public.credentials
FOR EACH ROW EXECUTE FUNCTION public.record_credential_history();

-- ---------------------------------------------------------------------------
-- Team vault management helpers
-- ---------------------------------------------------------------------------

-- Lets the invite UI resolve member emails (profiles RLS already allows this
-- for people who share a vault; this just avoids N+1 queries).
CREATE OR REPLACE FUNCTION public.get_vault_members(p_vault_id UUID)
RETURNS TABLE (id UUID, user_id UUID, role TEXT, email TEXT, created_at TIMESTAMPTZ) AS $$
BEGIN
  IF NOT public.is_vault_member(p_vault_id) THEN
    RAISE EXCEPTION 'Not a member of this vault';
  END IF;
  RETURN QUERY
  SELECT m.id, m.user_id, m.role, p.email, m.created_at
  FROM public.vault_members m
  JOIN public.profiles p ON p.id = m.user_id
  WHERE m.vault_id = p_vault_id
  ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, p.email;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public;

REVOKE ALL ON FUNCTION public.get_vault_members(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_vault_members(UUID) TO authenticated;

-- Shared-vault UPDATE policy compared vault_id = id inside a subquery on
-- vault_members, which resolves to vault_members.id. Fix it to use the
-- outer row's id so owners/admins can rename their vault.
DROP POLICY IF EXISTS "Owners and admins can update vaults" ON public.shared_vaults;
CREATE POLICY "Owners and admins can update vaults"
ON public.shared_vaults FOR UPDATE
USING (public.vault_role(id) IN ('owner', 'admin'))
WITH CHECK (public.vault_role(id) IN ('owner', 'admin'));

DROP POLICY IF EXISTS "Only owners can delete vaults" ON public.shared_vaults;
CREATE POLICY "Only owners can delete vaults"
ON public.shared_vaults FOR DELETE
USING (public.vault_role(id) = 'owner');

-- When anyone leaves or is removed, the team key must be rotated. Leavers
-- can't rotate it themselves, so flag the vault; the next owner/admin to open
-- it rotates automatically (rotate_vault_key clears the flag).
ALTER TABLE public.shared_vaults
  ADD COLUMN IF NOT EXISTS key_rotation_needed BOOLEAN NOT NULL DEFAULT FALSE;

CREATE OR REPLACE FUNCTION public.flag_vault_key_rotation()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE public.shared_vaults SET key_rotation_needed = TRUE WHERE id = OLD.vault_id;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public;

DROP TRIGGER IF EXISTS vault_members_flag_rotation ON public.vault_members;
CREATE TRIGGER vault_members_flag_rotation
AFTER DELETE ON public.vault_members
FOR EACH ROW EXECUTE FUNCTION public.flag_vault_key_rotation();

-- Re-key a team vault (after removing a member). The browser decrypts every
-- item with the old key, re-encrypts with a new key, and wraps the new key
-- for each remaining member; this function swaps it all in atomically so a
-- failure can never leave items encrypted under two different keys.
CREATE OR REPLACE FUNCTION public.rotate_vault_key(
  p_vault_id UUID,
  p_items JSONB,        -- [{ "id": uuid, "<encrypted column>": text, ... }]
  p_member_keys JSONB   -- [{ "user_id": uuid, "wrapped_vault_key": text }]
) RETURNS VOID AS $$
DECLARE
  v_item JSONB;
  v_key JSONB;
BEGIN
  IF public.vault_role(p_vault_id) NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Only team owners and admins can rotate the key';
  END IF;

  -- Every current member and every item must be covered, or nothing changes.
  IF (SELECT COUNT(*) FROM public.vault_members WHERE vault_id = p_vault_id)
     <> (SELECT COUNT(DISTINCT e->>'user_id') FROM jsonb_array_elements(p_member_keys) e
         WHERE (e->>'user_id')::uuid IN (SELECT user_id FROM public.vault_members WHERE vault_id = p_vault_id)) THEN
    RAISE EXCEPTION 'A new wrapped key is required for every current member';
  END IF;
  IF (SELECT COUNT(*) FROM public.credentials WHERE vault_id = p_vault_id)
     <> (SELECT COUNT(DISTINCT e->>'id') FROM jsonb_array_elements(p_items) e
         WHERE (e->>'id')::uuid IN (SELECT id FROM public.credentials WHERE vault_id = p_vault_id)) THEN
    RAISE EXCEPTION 'Every team item must be re-encrypted';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    UPDATE public.credentials SET
      encrypted_title = v_item->>'encrypted_title',
      encrypted_username = v_item->>'encrypted_username',
      encrypted_password = v_item->>'encrypted_password',
      encrypted_api_key = v_item->>'encrypted_api_key',
      encrypted_secret_key = v_item->>'encrypted_secret_key',
      encrypted_phone = v_item->>'encrypted_phone',
      encrypted_url = v_item->>'encrypted_url',
      notes = v_item->>'notes',
      encrypted_totp_secret = v_item->>'encrypted_totp_secret',
      updated_at = NOW()
    WHERE id = (v_item->>'id')::uuid AND vault_id = p_vault_id;
  END LOOP;

  FOR v_key IN SELECT * FROM jsonb_array_elements(p_member_keys) LOOP
    UPDATE public.vault_members
    SET wrapped_vault_key = v_key->>'wrapped_vault_key'
    WHERE vault_id = p_vault_id AND user_id = (v_key->>'user_id')::uuid;
  END LOOP;

  -- Old versions were encrypted with the retired key; nobody can read them now.
  DELETE FROM public.credential_history WHERE vault_id = p_vault_id;

  UPDATE public.shared_vaults SET key_rotation_needed = FALSE WHERE id = p_vault_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public;

REVOKE ALL ON FUNCTION public.rotate_vault_key(UUID, JSONB, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rotate_vault_key(UUID, JSONB, JSONB) TO authenticated;
