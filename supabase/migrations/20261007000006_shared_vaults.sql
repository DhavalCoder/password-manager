-- 20261007000006_shared_vaults.sql

CREATE TABLE IF NOT EXISTS public.shared_vaults (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.shared_vaults ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.vault_members (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  vault_id UUID REFERENCES public.shared_vaults(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'member')),
  wrapped_vault_key TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(vault_id, user_id)
);

ALTER TABLE public.vault_members ENABLE ROW LEVEL SECURITY;

-- Add vault_id to credentials
ALTER TABLE public.credentials ADD COLUMN IF NOT EXISTS vault_id UUID REFERENCES public.shared_vaults(id) ON DELETE CASCADE;

-- Update RLS for credentials
-- A user can see a credential if they own it, OR if they are a member of the vault it belongs to.
CREATE OR REPLACE FUNCTION public.is_vault_member(check_vault_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.vault_members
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

-- Drop old select policy and create new one
DROP POLICY IF EXISTS "Users can view their own credentials" ON public.credentials;
DROP POLICY IF EXISTS "Users can read own credentials" ON public.credentials;
DROP POLICY IF EXISTS "Users can read own or shared vault credentials" ON public.credentials;
CREATE POLICY "Users can read own or shared vault credentials" ON public.credentials 
FOR SELECT USING (
  auth.uid() = owner_id OR 
  (vault_id IS NOT NULL AND public.is_vault_member(vault_id))
);

-- Drop old insert policy
DROP POLICY IF EXISTS "Users can insert their own credentials" ON public.credentials;
DROP POLICY IF EXISTS "Users can insert own or shared vault credentials" ON public.credentials;
CREATE POLICY "Users can insert own or shared vault credentials" ON public.credentials 
FOR INSERT WITH CHECK (
  auth.uid() = owner_id AND (
    vault_id IS NULL OR public.vault_role(vault_id) IN ('owner', 'admin')
  )
);

-- Drop old update policy
DROP POLICY IF EXISTS "Users can update their own credentials" ON public.credentials;
DROP POLICY IF EXISTS "Users can update own or shared vault credentials" ON public.credentials;
CREATE POLICY "Users can update own or shared vault credentials" ON public.credentials 
FOR UPDATE USING (
  (vault_id IS NULL AND auth.uid() = owner_id) OR
  (vault_id IS NOT NULL AND public.vault_role(vault_id) IN ('owner', 'admin'))
) WITH CHECK (
  auth.uid() = owner_id AND (
    vault_id IS NULL OR public.vault_role(vault_id) IN ('owner', 'admin')
  )
);

-- Drop old delete policy
DROP POLICY IF EXISTS "Users can delete their own credentials" ON public.credentials;
DROP POLICY IF EXISTS "Users can delete own or shared vault credentials" ON public.credentials;
CREATE POLICY "Users can delete own or shared vault credentials" ON public.credentials 
FOR DELETE USING (
  (vault_id IS NULL AND auth.uid() = owner_id) OR
  (vault_id IS NOT NULL AND public.vault_role(vault_id) IN ('owner', 'admin'))
);

-- Shared Vault RLS
DROP POLICY IF EXISTS "Users can see vaults they are members of" ON public.shared_vaults;
CREATE POLICY "Users can see vaults they are members of" ON public.shared_vaults
FOR SELECT USING (public.is_vault_member(id));

DROP POLICY IF EXISTS "Owners and admins can update vaults" ON public.shared_vaults;
CREATE POLICY "Owners and admins can update vaults" ON public.shared_vaults
FOR UPDATE USING (
  EXISTS (
    SELECT 1 FROM public.vault_members 
    WHERE vault_id = id AND user_id = auth.uid() AND role IN ('owner', 'admin')
  )
);

DROP POLICY IF EXISTS "Only owners can delete vaults" ON public.shared_vaults;
CREATE POLICY "Only owners can delete vaults" ON public.shared_vaults
FOR DELETE USING (
  EXISTS (
    SELECT 1 FROM public.vault_members 
    WHERE vault_id = id AND user_id = auth.uid() AND role = 'owner'
  )
);

-- Vault Members RLS
DROP POLICY IF EXISTS "Members can see other members of their vaults" ON public.vault_members;
CREATE POLICY "Members can see other members of their vaults" ON public.vault_members
FOR SELECT USING (public.is_vault_member(vault_id));

DROP POLICY IF EXISTS "Owners and admins can invite vault members" ON public.vault_members;
CREATE POLICY "Owners and admins can invite vault members" ON public.vault_members
FOR INSERT WITH CHECK (
  (public.vault_role(vault_id) = 'owner' AND role IN ('admin', 'member')) OR
  (public.vault_role(vault_id) = 'admin' AND role = 'member')
);

DROP POLICY IF EXISTS "Owners can update non-owner roles" ON public.vault_members;
CREATE POLICY "Owners can update non-owner roles" ON public.vault_members
FOR UPDATE USING (
  public.vault_role(vault_id) = 'owner' AND role <> 'owner'
) WITH CHECK (
  public.vault_role(vault_id) = 'owner' AND role IN ('admin', 'member')
);

DROP POLICY IF EXISTS "Members can leave, Admins/Owners can remove" ON public.vault_members;
CREATE POLICY "Members can leave, Admins/Owners can remove" ON public.vault_members
FOR DELETE USING (
  (auth.uid() = user_id AND role <> 'owner') OR
  public.vault_role(vault_id) = 'owner' OR
  (public.vault_role(vault_id) = 'admin' AND role = 'member')
);

-- Vault creation and initial owner assignment must be atomic. Direct client
-- inserts cannot safely prove that the caller created the referenced vault.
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
