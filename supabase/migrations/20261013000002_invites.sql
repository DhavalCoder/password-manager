-- Phase 3: real invitations.
--
-- team_members used to be a list of emails that granted nothing (and the old
-- invite email told people to share their master password). It now holds
-- pending invitations: optionally into a team with a role. Access is still
-- granted only by wrapping the team key for the invitee once they've set up
-- their vault (vault_members), never by this table.

ALTER TABLE public.team_members
  ADD COLUMN IF NOT EXISTS team_id UUID REFERENCES public.shared_vaults(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'member',
  ADD COLUMN IF NOT EXISTS invite_sent_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'team_members_role_check'
  ) THEN
    ALTER TABLE public.team_members
      ADD CONSTRAINT team_members_role_check CHECK (role IN ('member', 'admin'));
  END IF;
END $$;

-- Inviting into a team requires being able to add members to it.
DROP POLICY IF EXISTS "Users can insert team members for their vault" ON public.team_members;
CREATE POLICY "Users can insert team members for their vault"
ON public.team_members FOR INSERT WITH CHECK (
  auth.uid() = vault_owner_id
  AND (
    team_id IS NULL
    OR (public.vault_role(team_id) = 'owner')
    OR (public.vault_role(team_id) = 'admin' AND role = 'member')
  )
);

DROP POLICY IF EXISTS "Users can update their invitations" ON public.team_members;
CREATE POLICY "Users can update their invitations"
ON public.team_members FOR UPDATE
USING (auth.uid() = vault_owner_id)
WITH CHECK (
  auth.uid() = vault_owner_id
  AND (
    team_id IS NULL
    OR (public.vault_role(team_id) = 'owner')
    OR (public.vault_role(team_id) = 'admin' AND role = 'member')
  )
);

-- Called by the send-invite Edge Function as the inviting user. Returns what
-- the email needs and records the send; refuses resends within 10 minutes.
CREATE OR REPLACE FUNCTION public.prepare_invite_email(p_invite_id UUID)
RETURNS TABLE (recipient_email TEXT, inviter_email TEXT, team_name TEXT) AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  RETURN QUERY
  UPDATE public.team_members t
  SET invite_sent_at = NOW()
  FROM auth.users u
  WHERE t.id = p_invite_id
    AND t.vault_owner_id = auth.uid()
    AND u.id = auth.uid()
    AND (t.invite_sent_at IS NULL OR t.invite_sent_at < NOW() - INTERVAL '10 minutes')
  RETURNING
    t.member_email,
    u.email::text,
    (SELECT v.name FROM public.shared_vaults v WHERE v.id = t.team_id);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public;

REVOKE ALL ON FUNCTION public.prepare_invite_email(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.prepare_invite_email(UUID) TO authenticated;
