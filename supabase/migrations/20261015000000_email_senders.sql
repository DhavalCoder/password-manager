-- 20261015000000_email_senders.sql
--
-- "Connect Google / Connect Microsoft" in Settings: VaultGuru's share and
-- invite emails are sent from the connected mailbox. One sender per
-- organization (connected by a superadmin or admin), or per person for users
-- without an organization.
--
-- The OAuth refresh token is encrypted by the Edge Function (EMAIL_TOKEN_KEY)
-- before it is stored, and this table has no client policies at all: only the
-- Edge Functions (service role) read or write it. Clients see the status
-- through get_email_sender(), which never returns the token.

CREATE TABLE IF NOT EXISTS public.email_senders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID UNIQUE REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('google', 'microsoft')),
  email TEXT NOT NULL,
  encrypted_refresh_token TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'needs_reconnect')),
  connected_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT email_senders_one_owner CHECK ((org_id IS NULL) <> (user_id IS NULL))
);

ALTER TABLE public.email_senders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.email_senders FROM anon, authenticated;

/**
 * The sender that applies to the caller: their organization's, or their own if
 * they have no organization. can_manage says whether they may connect/disconnect.
 */
CREATE OR REPLACE FUNCTION public.get_email_sender()
RETURNS JSONB AS $$
DECLARE
  v_user UUID := auth.uid();
  v_org UUID;
  v_role TEXT;
  v_row public.email_senders%ROWTYPE;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;
  SELECT org_id, role INTO v_org, v_role FROM public.org_members
  WHERE user_id = v_user ORDER BY created_at LIMIT 1;

  IF v_org IS NOT NULL THEN
    SELECT * INTO v_row FROM public.email_senders WHERE org_id = v_org;
  ELSE
    SELECT * INTO v_row FROM public.email_senders WHERE user_id = v_user;
  END IF;

  RETURN jsonb_build_object(
    'scope', CASE WHEN v_org IS NULL THEN 'personal' ELSE 'organization' END,
    'can_manage', v_org IS NULL OR v_role IN ('superadmin', 'admin'),
    'provider', v_row.provider,
    'email', v_row.email,
    'status', v_row.status,
    'connected_at', v_row.updated_at
  );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public;

REVOKE ALL ON FUNCTION public.get_email_sender() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_email_sender() TO authenticated;
