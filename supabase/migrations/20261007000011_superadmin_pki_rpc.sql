-- 20261007000011_superadmin_pki_rpc.sql

-- 1. Create Organization Audit Logs table
CREATE TABLE IF NOT EXISTS public.organization_audit_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  actor_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.organization_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Superadmins can view org audit logs" ON public.organization_audit_logs;
CREATE POLICY "Superadmins can view org audit logs" ON public.organization_audit_logs
FOR SELECT USING (public.is_org_superadmin(org_id));

-- Organization creation and the first superadmin assignment must happen in a
-- single transaction so no orphan organization or ownerless organization can
-- be created through the Data API.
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

-- 2. Secure RPC for promoting a user to superadmin
CREATE OR REPLACE FUNCTION public.promote_to_superadmin(
  p_org_id UUID,
  p_target_user_id UUID,
  p_wrapped_org_key TEXT
) RETURNS BOOLEAN AS $$
DECLARE
  v_caller_role TEXT;
  v_target_role TEXT;
  v_target_public_key TEXT;
  v_aal TEXT;
BEGIN
  -- 1. Validate Authentication
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- 2. Validate AAL2 (Step-up authentication required)
  v_aal := auth.jwt() ->> 'aal';
  IF v_aal IS DISTINCT FROM 'aal2' THEN
    RAISE EXCEPTION 'MFA verification required (AAL2)';
  END IF;

  -- 3. Validate caller is currently a superadmin for this org
  SELECT role INTO v_caller_role FROM public.org_members WHERE org_id = p_org_id AND user_id = auth.uid();
  IF v_caller_role IS DISTINCT FROM 'superadmin' THEN
    RAISE EXCEPTION 'Unauthorized: Caller must be a superadmin';
  END IF;

  -- 4. Validate target user is a member of this org
  SELECT role INTO v_target_role FROM public.org_members WHERE org_id = p_org_id AND user_id = p_target_user_id;
  IF v_target_role IS NULL THEN
    RAISE EXCEPTION 'Target user is not a member of the organization';
  END IF;
  
  IF v_target_role = 'superadmin' THEN
    RAISE EXCEPTION 'Target user is already a superadmin';
  END IF;

  -- 5. Validate target user has a public key registered in profiles
  SELECT public_key INTO v_target_public_key FROM public.profiles WHERE id = p_target_user_id;
  IF v_target_public_key IS NULL THEN
    RAISE EXCEPTION 'Target user does not have a registered public key (cryptographically unready)';
  END IF;

  -- 6. Validate the wrapped org key payload
  IF p_wrapped_org_key IS NULL OR p_wrapped_org_key = '' THEN
    RAISE EXCEPTION 'Missing wrapped organization key';
  END IF;

  -- 7. Execute Promotion atomically
  UPDATE public.org_members
  SET 
    role = 'superadmin',
    wrapped_org_key = p_wrapped_org_key,
    updated_at = NOW()
  WHERE org_id = p_org_id AND user_id = p_target_user_id;

  -- 8. Insert audit event
  INSERT INTO public.organization_audit_logs (org_id, actor_user_id, action, target_user_id, metadata)
  VALUES (p_org_id, auth.uid(), 'superadmin.promoted', p_target_user_id, '{"reason": "UI Promotion", "wrapped_key_provided": true}'::jsonb);

  RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public;

REVOKE ALL ON FUNCTION public.promote_to_superadmin(UUID, UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.promote_to_superadmin(UUID, UUID, TEXT) TO authenticated;


-- 3. Secure RPC for demoting a superadmin
CREATE OR REPLACE FUNCTION public.demote_superadmin(
  p_org_id UUID,
  p_target_user_id UUID
) RETURNS BOOLEAN AS $$
DECLARE
  v_caller_role TEXT;
  v_target_role TEXT;
  v_superadmin_count INT;
  v_aal TEXT;
BEGIN
  -- 1. Validate Authentication
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- 2. Validate AAL2
  v_aal := auth.jwt() ->> 'aal';
  IF v_aal IS DISTINCT FROM 'aal2' THEN
    RAISE EXCEPTION 'MFA verification required (AAL2)';
  END IF;

  -- 3. Validate caller is superadmin
  SELECT role INTO v_caller_role FROM public.org_members WHERE org_id = p_org_id AND user_id = auth.uid();
  IF v_caller_role IS DISTINCT FROM 'superadmin' THEN
    RAISE EXCEPTION 'Unauthorized: Caller must be a superadmin';
  END IF;

  -- 4. Validate target is superadmin
  SELECT role INTO v_target_role FROM public.org_members WHERE org_id = p_org_id AND user_id = p_target_user_id;
  IF v_target_role IS DISTINCT FROM 'superadmin' THEN
    RAISE EXCEPTION 'Target user is not a superadmin';
  END IF;

  -- 5. Prevent demoting the LAST superadmin
  SELECT COUNT(*) INTO v_superadmin_count FROM public.org_members WHERE org_id = p_org_id AND role = 'superadmin';
  IF v_superadmin_count <= 1 THEN
    RAISE EXCEPTION 'Cannot demote the last active superadmin of the organization';
  END IF;

  -- 6. Execute Demotion
  UPDATE public.org_members
  SET 
    role = 'admin',
    wrapped_org_key = NULL, -- Remove the wrapped key
    updated_at = NOW()
  WHERE org_id = p_org_id AND user_id = p_target_user_id;

  -- 7. Insert audit event
  INSERT INTO public.organization_audit_logs (org_id, actor_user_id, action, target_user_id, metadata)
  VALUES (p_org_id, auth.uid(), 'superadmin.demoted', p_target_user_id, '{"reason": "UI Demotion", "wrapped_key_revoked": true, "note": "Cryptographic material previously obtained cannot be erased"}'::jsonb);

  RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public;

REVOKE ALL ON FUNCTION public.demote_superadmin(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.demote_superadmin(UUID, UUID) TO authenticated;
