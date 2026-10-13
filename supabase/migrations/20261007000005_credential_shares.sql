-- 20261007000005_credential_shares.sql

CREATE TABLE IF NOT EXISTS public.credential_shares (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  sender_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  credential_id UUID REFERENCES public.credentials(id) ON DELETE CASCADE,
  encrypted_item_data TEXT NOT NULL,
  wrapped_item_key TEXT NOT NULL,
  notification_sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.credential_shares ENABLE ROW LEVEL SECURITY;

-- Sender can see shares they sent
DROP POLICY IF EXISTS "Senders can see their sent shares" ON public.credential_shares;
CREATE POLICY "Senders can see their sent shares" ON public.credential_shares FOR SELECT USING (auth.uid() = sender_id);
-- Recipient can see shares they received
DROP POLICY IF EXISTS "Recipients can see their received shares" ON public.credential_shares;
CREATE POLICY "Recipients can see their received shares" ON public.credential_shares FOR SELECT USING (auth.uid() = recipient_id);

-- Recipients can delete shares they received (dismiss)
DROP POLICY IF EXISTS "Recipients can delete shares" ON public.credential_shares;
CREATE POLICY "Recipients can delete shares" ON public.credential_shares FOR DELETE USING (auth.uid() = recipient_id);
-- Senders can revoke shares they sent
DROP POLICY IF EXISTS "Senders can revoke shares" ON public.credential_shares;
CREATE POLICY "Senders can revoke shares" ON public.credential_shares FOR DELETE USING (auth.uid() = sender_id);

-- Share creation validates ownership on the server. The client provides only
-- ciphertext and a recipient-wrapped key; it cannot attach a share to another
-- user's credential.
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
    SELECT 1
    FROM public.credentials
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

-- A caller may look up a specific recipient for encryption, but cannot bulk-read
-- the profile directory or enumerate email addresses through table access.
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
