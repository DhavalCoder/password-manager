-- 20261007000010_organizations.sql

CREATE TABLE IF NOT EXISTS public.organizations (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  public_key TEXT NOT NULL, -- The organization's public key (to encrypt items for the org)
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.org_members (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('superadmin', 'admin', 'user')),
  wrapped_org_key TEXT, -- The org's private key, encrypted with this member's public key (only for superadmins)
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(org_id, user_id)
);

ALTER TABLE public.org_members ENABLE ROW LEVEL SECURITY;

-- Add org_id to credentials so we know which org they belong to
ALTER TABLE public.credentials ADD COLUMN IF NOT EXISTS org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE;
-- The org's copy of the credential key, encrypted with the org's public key
ALTER TABLE public.credentials ADD COLUMN IF NOT EXISTS org_encrypted_key TEXT; 

-- RLS Policies for Organizations
CREATE OR REPLACE FUNCTION public.is_org_member(check_org_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.org_members
    WHERE org_id = check_org_id AND user_id = auth.uid()
  );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public;

CREATE OR REPLACE FUNCTION public.is_org_superadmin(check_org_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.org_members
    WHERE org_id = check_org_id AND user_id = auth.uid() AND role = 'superadmin'
  );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public;

DROP POLICY IF EXISTS "Members can view their orgs" ON public.organizations;
CREATE POLICY "Members can view their orgs" ON public.organizations
FOR SELECT USING (public.is_org_member(id));

-- RLS Policies for org_members
DROP POLICY IF EXISTS "Members can view other members in their org" ON public.org_members;
CREATE POLICY "Members can view other members in their org" ON public.org_members
FOR SELECT USING (public.is_org_member(org_id));

-- Add policy for superadmins to see all credentials in their org
DROP POLICY IF EXISTS "Superadmins can view all org credentials" ON public.credentials;
CREATE POLICY "Superadmins can view all org credentials" ON public.credentials
FOR SELECT USING (
  org_id IS NOT NULL AND public.is_org_superadmin(org_id)
);

DROP POLICY IF EXISTS "Superadmins can update org credentials" ON public.credentials;
CREATE POLICY "Superadmins can update org credentials" ON public.credentials
FOR UPDATE USING (
  org_id IS NOT NULL AND public.is_org_superadmin(org_id)
);

DROP POLICY IF EXISTS "Superadmins can delete org credentials" ON public.credentials;
CREATE POLICY "Superadmins can delete org credentials" ON public.credentials
FOR DELETE USING (
  org_id IS NOT NULL AND public.is_org_superadmin(org_id)
);
