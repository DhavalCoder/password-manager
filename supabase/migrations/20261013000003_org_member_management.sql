-- 20261013000003_org_member_management.sql
--
-- Organizations could only ever contain their creator: direct writes to
-- org_members were (rightly) closed in 20261008000000_security_hardening, and
-- nothing replaced them. These two functions are the only way in or out.
--
-- Both require: an authenticated superadmin of the organization, and a session
-- verified with an authenticator code (AAL2), like promote/demote. Members get
-- no organization key; only superadmins hold one (promote_to_superadmin).

CREATE OR REPLACE FUNCTION public.add_org_member(p_org_id UUID, p_email TEXT, p_role TEXT DEFAULT 'user')
RETURNS UUID AS $$
DECLARE
  v_actor UUID := auth.uid();
  v_target UUID;
  v_member_id UUID;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;
  IF NOT public.is_org_superadmin(p_org_id) THEN
    RAISE EXCEPTION 'Only superadmins can add members' USING ERRCODE = '42501';
  END IF;
  IF (auth.jwt() ->> 'aal') IS DISTINCT FROM 'aal2' THEN
    RAISE EXCEPTION 'Confirm with your authenticator app first' USING ERRCODE = '42501';
  END IF;
  IF p_role NOT IN ('admin', 'user') THEN
    RAISE EXCEPTION 'Role must be admin or user (use Promote for superadmin)' USING ERRCODE = '22023';
  END IF;

  SELECT id INTO v_target FROM public.profiles WHERE lower(email) = lower(btrim(p_email)) LIMIT 1;
  IF v_target IS NULL THEN
    RAISE EXCEPTION 'No VaultGuru account uses that email yet. Invite them first, then add them here.' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.org_members (org_id, user_id, role)
  VALUES (p_org_id, v_target, p_role)
  ON CONFLICT (org_id, user_id) DO NOTHING
  RETURNING id INTO v_member_id;
  IF v_member_id IS NULL THEN
    RAISE EXCEPTION 'That person is already a member' USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.organization_audit_logs (org_id, actor_user_id, action, target_user_id, metadata)
  VALUES (p_org_id, v_actor, 'member.added', v_target, jsonb_build_object('role', p_role));

  RETURN v_member_id;
END;
$$ LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, public;

CREATE OR REPLACE FUNCTION public.remove_org_member(p_org_id UUID, p_user_id UUID)
RETURNS VOID AS $$
DECLARE
  v_actor UUID := auth.uid();
  v_role TEXT;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;
  IF NOT public.is_org_superadmin(p_org_id) THEN
    RAISE EXCEPTION 'Only superadmins can remove members' USING ERRCODE = '42501';
  END IF;
  IF (auth.jwt() ->> 'aal') IS DISTINCT FROM 'aal2' THEN
    RAISE EXCEPTION 'Confirm with your authenticator app first' USING ERRCODE = '42501';
  END IF;
  IF p_user_id = v_actor THEN
    RAISE EXCEPTION 'You can''t remove yourself' USING ERRCODE = '22023';
  END IF;

  SELECT role INTO v_role FROM public.org_members WHERE org_id = p_org_id AND user_id = p_user_id;
  IF v_role IS NULL THEN
    RAISE EXCEPTION 'That person isn''t a member' USING ERRCODE = 'P0002';
  END IF;
  IF v_role = 'superadmin' THEN
    RAISE EXCEPTION 'Demote this superadmin before removing them' USING ERRCODE = '22023';
  END IF;

  DELETE FROM public.org_members WHERE org_id = p_org_id AND user_id = p_user_id;

  INSERT INTO public.organization_audit_logs (org_id, actor_user_id, action, target_user_id, metadata)
  VALUES (p_org_id, v_actor, 'member.removed', p_user_id, jsonb_build_object('role', v_role));
END;
$$ LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, public;

REVOKE ALL ON FUNCTION public.add_org_member(UUID, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.remove_org_member(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.add_org_member(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_org_member(UUID, UUID) TO authenticated;
