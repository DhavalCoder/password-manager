-- Security hardening for databases that applied earlier VaultGuru migrations.
-- Apply through the migration runner after taking a database backup.

-- ---------------------------------------------------------------------------
-- User key material
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.user_keys (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  salt TEXT NOT NULL,
  wrapped_vault_key TEXT NOT NULL,
  wrapped_private_key TEXT,
  enc_version INTEGER NOT NULL DEFAULT 2 CHECK (enc_version >= 2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.user_keys ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own key material" ON public.user_keys;
DROP POLICY IF EXISTS "Users can insert their own key material" ON public.user_keys;
DROP POLICY IF EXISTS "Users can update their own key material" ON public.user_keys;
DROP POLICY IF EXISTS "Users can delete their own key material" ON public.user_keys;

CREATE POLICY "Users can view their own key material"
ON public.user_keys FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own key material"
ON public.user_keys FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own key material"
ON public.user_keys FOR UPDATE
USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete their own key material"
ON public.user_keys FOR DELETE USING (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Shared vault authorization
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_vault_member(check_vault_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM public.vault_members
    WHERE vault_id = check_vault_id AND user_id = auth.uid()
  );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public;

CREATE OR REPLACE FUNCTION public.vault_role(check_vault_id UUID)
RETURNS TEXT AS $$
  SELECT role
  FROM public.vault_members
  WHERE vault_id = check_vault_id AND user_id = auth.uid();
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public;

DROP POLICY IF EXISTS "Users can view their own credentials" ON public.credentials;
DROP POLICY IF EXISTS "Users can read own credentials" ON public.credentials;
DROP POLICY IF EXISTS "Users can read own or shared vault credentials" ON public.credentials;
DROP POLICY IF EXISTS "Users can insert their own credentials" ON public.credentials;
DROP POLICY IF EXISTS "Users can insert own or shared vault credentials" ON public.credentials;
DROP POLICY IF EXISTS "Users can update their own credentials" ON public.credentials;
DROP POLICY IF EXISTS "Users can update own or shared vault credentials" ON public.credentials;
DROP POLICY IF EXISTS "Users can delete their own credentials" ON public.credentials;
DROP POLICY IF EXISTS "Users can delete own or shared vault credentials" ON public.credentials;

CREATE POLICY "Users can read own or shared vault credentials"
ON public.credentials FOR SELECT USING (
  (vault_id IS NULL AND auth.uid() = owner_id) OR
  (vault_id IS NOT NULL AND public.is_vault_member(vault_id))
);

CREATE POLICY "Users can insert own or managed vault credentials"
ON public.credentials FOR INSERT WITH CHECK (
  auth.uid() = owner_id AND (
    vault_id IS NULL OR public.vault_role(vault_id) IN ('owner', 'admin')
  )
);

CREATE POLICY "Users can update own or managed vault credentials"
ON public.credentials FOR UPDATE USING (
  (vault_id IS NULL AND auth.uid() = owner_id) OR
  (vault_id IS NOT NULL AND public.vault_role(vault_id) IN ('owner', 'admin'))
) WITH CHECK (
  (vault_id IS NULL AND auth.uid() = owner_id) OR
  (vault_id IS NOT NULL AND public.vault_role(vault_id) IN ('owner', 'admin'))
);

CREATE POLICY "Users can delete own or managed vault credentials"
ON public.credentials FOR DELETE USING (
  (vault_id IS NULL AND auth.uid() = owner_id) OR
  (vault_id IS NOT NULL AND public.vault_role(vault_id) IN ('owner', 'admin'))
);

DROP POLICY IF EXISTS "Users can insert shared vaults" ON public.shared_vaults;
DROP POLICY IF EXISTS "Users can insert themselves as owner when creating vault" ON public.vault_members;
DROP POLICY IF EXISTS "Owners and admins can invite vault members" ON public.vault_members;
DROP POLICY IF EXISTS "Admins/Owners can update roles" ON public.vault_members;
DROP POLICY IF EXISTS "Owners can update non-owner roles" ON public.vault_members;
DROP POLICY IF EXISTS "Members can leave, Admins/Owners can remove" ON public.vault_members;

CREATE POLICY "Owners and admins can invite vault members"
ON public.vault_members FOR INSERT WITH CHECK (
  (public.vault_role(vault_id) = 'owner' AND role IN ('admin', 'member')) OR
  (public.vault_role(vault_id) = 'admin' AND role = 'member')
);

CREATE POLICY "Owners can update non-owner roles"
ON public.vault_members FOR UPDATE USING (
  public.vault_role(vault_id) = 'owner' AND role <> 'owner'
) WITH CHECK (
  public.vault_role(vault_id) = 'owner' AND role IN ('admin', 'member')
);

CREATE POLICY "Members can leave, Admins/Owners can remove"
ON public.vault_members FOR DELETE USING (
  role <> 'owner' AND ((auth.uid() = user_id) OR
  public.vault_role(vault_id) = 'owner' OR
  (public.vault_role(vault_id) = 'admin' AND role = 'member'))
);

CREATE OR REPLACE FUNCTION public.create_shared_vault(
  p_name TEXT,
  p_wrapped_vault_key TEXT
) RETURNS UUID AS $$
DECLARE
  v_vault_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF NULLIF(BTRIM(p_name), '') IS NULL THEN
    RAISE EXCEPTION 'Vault name is required';
  END IF;
  IF NULLIF(p_wrapped_vault_key, '') IS NULL THEN
    RAISE EXCEPTION 'Wrapped vault key is required';
  END IF;

  INSERT INTO public.shared_vaults (name, created_by)
  VALUES (BTRIM(p_name), auth.uid())
  RETURNING id INTO v_vault_id;

  INSERT INTO public.vault_members (vault_id, user_id, role, wrapped_vault_key)
  VALUES (v_vault_id, auth.uid(), 'owner', p_wrapped_vault_key);

  RETURN v_vault_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public;

REVOKE ALL ON FUNCTION public.create_shared_vault(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_shared_vault(TEXT, TEXT) TO authenticated;

-- ---------------------------------------------------------------------------
-- Credential sharing authorization
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "Senders can insert shares" ON public.credential_shares;
ALTER TABLE public.credential_shares
ADD COLUMN IF NOT EXISTS notification_sent_at TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION public.create_credential_share(
  p_recipient_id UUID,
  p_credential_id UUID,
  p_encrypted_item_data TEXT,
  p_wrapped_item_key TEXT
) RETURNS UUID AS $$
DECLARE
  v_share_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF p_recipient_id = auth.uid() THEN
    RAISE EXCEPTION 'Cannot share a credential with yourself';
  END IF;
  IF NULLIF(p_encrypted_item_data, '') IS NULL OR NULLIF(p_wrapped_item_key, '') IS NULL THEN
    RAISE EXCEPTION 'Encrypted share payload is required';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.credentials
    WHERE id = p_credential_id
      AND owner_id = auth.uid()
      AND vault_id IS NULL
  ) THEN
    RAISE EXCEPTION 'Credential is not owned by the caller';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_recipient_id) THEN
    RAISE EXCEPTION 'Recipient does not exist';
  END IF;

  INSERT INTO public.credential_shares (
    sender_id, recipient_id, credential_id, encrypted_item_data, wrapped_item_key
  ) VALUES (
    auth.uid(), p_recipient_id, p_credential_id, p_encrypted_item_data, p_wrapped_item_key
  ) RETURNING id INTO v_share_id;

  RETURN v_share_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public;

REVOKE ALL ON FUNCTION public.create_credential_share(UUID, UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_credential_share(UUID, UUID, TEXT, TEXT) TO authenticated;

-- ---------------------------------------------------------------------------
-- Profile visibility
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.shares_vault_with(p_target_user_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.vault_members mine
    JOIN public.vault_members target ON target.vault_id = mine.vault_id
    WHERE mine.user_id = auth.uid() AND target.user_id = p_target_user_id
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public;

CREATE OR REPLACE FUNCTION public.shares_organization_with(p_target_user_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.org_members mine
    JOIN public.org_members target ON target.org_id = mine.org_id
    WHERE mine.user_id = auth.uid() AND target.user_id = p_target_user_id
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public;

CREATE OR REPLACE FUNCTION public.shares_credential_with(p_target_user_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.credential_shares
    WHERE (sender_id = auth.uid() AND recipient_id = p_target_user_id)
       OR (recipient_id = auth.uid() AND sender_id = p_target_user_id)
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public;

DROP POLICY IF EXISTS "Anyone can read profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can read their own or colleagues' profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;

CREATE POLICY "Users can read their own or colleagues' profiles"
ON public.profiles FOR SELECT USING (
  auth.uid() = id
  OR public.shares_vault_with(id)
  OR public.shares_organization_with(id)
  OR public.shares_credential_with(id)
);

CREATE POLICY "Users can update their own profile"
ON public.profiles FOR UPDATE
USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE OR REPLACE FUNCTION public.get_sharing_recipient(p_email TEXT)
RETURNS TABLE (id UUID, public_key TEXT) AS $$
BEGIN
  IF auth.uid() IS NULL OR NULLIF(BTRIM(p_email), '') IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT p.id, p.public_key
  FROM public.profiles p
  WHERE LOWER(p.email) = LOWER(BTRIM(p_email))
    AND p.public_key IS NOT NULL;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public;

CREATE OR REPLACE FUNCTION public.prepare_share_notification(p_share_id UUID)
RETURNS TEXT AS $$
DECLARE
  v_recipient_email TEXT;
BEGIN
  UPDATE public.credential_shares s
  SET notification_sent_at = NOW()
  FROM public.profiles p
  WHERE s.id = p_share_id
    AND s.sender_id = auth.uid()
    AND s.recipient_id = p.id
    AND s.notification_sent_at IS NULL
  RETURNING p.email INTO v_recipient_email;

  RETURN v_recipient_email;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public;

REVOKE ALL ON FUNCTION public.get_sharing_recipient(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.prepare_share_notification(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_sharing_recipient(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_share_notification(UUID) TO authenticated;

-- ---------------------------------------------------------------------------
-- Organization authorization
-- ---------------------------------------------------------------------------

ALTER TABLE public.org_members
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

CREATE OR REPLACE FUNCTION public.is_org_member(check_org_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM public.org_members
    WHERE org_id = check_org_id AND user_id = auth.uid()
  );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public;

CREATE OR REPLACE FUNCTION public.is_org_superadmin(check_org_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM public.org_members
    WHERE org_id = check_org_id
      AND user_id = auth.uid()
      AND role = 'superadmin'
  );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public;

DROP POLICY IF EXISTS "Anyone can create an org" ON public.organizations;
DROP POLICY IF EXISTS "Superadmins can manage members" ON public.org_members;

-- Organization credential mutation remains disabled until item-key wrapping is
-- implemented end-to-end. Read access for superadmins remains unchanged.
DROP POLICY IF EXISTS "Superadmins can update org credentials" ON public.credentials;
DROP POLICY IF EXISTS "Superadmins can delete org credentials" ON public.credentials;

CREATE OR REPLACE FUNCTION public.create_organization(
  p_name TEXT,
  p_public_key TEXT,
  p_wrapped_org_key TEXT
) RETURNS UUID AS $$
DECLARE
  v_org_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF NULLIF(BTRIM(p_name), '') IS NULL THEN
    RAISE EXCEPTION 'Organization name is required';
  END IF;
  IF NULLIF(p_public_key, '') IS NULL OR NULLIF(p_wrapped_org_key, '') IS NULL THEN
    RAISE EXCEPTION 'Organization key material is required';
  END IF;

  INSERT INTO public.organizations (name, public_key)
  VALUES (BTRIM(p_name), p_public_key)
  RETURNING id INTO v_org_id;

  INSERT INTO public.org_members (org_id, user_id, role, wrapped_org_key)
  VALUES (v_org_id, auth.uid(), 'superadmin', p_wrapped_org_key);

  INSERT INTO public.organization_audit_logs
    (org_id, actor_user_id, action, target_user_id, metadata)
  VALUES
    (v_org_id, auth.uid(), 'organization.created', auth.uid(), '{"initial_superadmin": true}'::jsonb);

  RETURN v_org_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public;

REVOKE ALL ON FUNCTION public.create_organization(TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_organization(TEXT, TEXT, TEXT) TO authenticated;

ALTER FUNCTION public.promote_to_superadmin(UUID, UUID, TEXT)
  SET search_path = pg_catalog, public;
ALTER FUNCTION public.demote_superadmin(UUID, UUID)
  SET search_path = pg_catalog, public;

REVOKE ALL ON FUNCTION public.promote_to_superadmin(UUID, UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.demote_superadmin(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.promote_to_superadmin(UUID, UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.demote_superadmin(UUID, UUID) TO authenticated;
