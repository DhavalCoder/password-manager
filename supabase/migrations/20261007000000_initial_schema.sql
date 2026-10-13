-- 0001_initial_schema.sql
-- Baseline schema based on VaultGuru frontend requirements

-- 1. Create Tables
CREATE TABLE IF NOT EXISTS credentials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title TEXT,
    username TEXT,
    password_hash TEXT, -- Warning: This currently holds AES-GCM ciphertext, to be renamed in Phase 0
    access_url TEXT,
    notes TEXT,
    category TEXT,
    credential_type TEXT DEFAULT 'password',
    tags TEXT,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS team_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vault_owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    member_email TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE(vault_owner_id, member_email)
);

CREATE TABLE IF NOT EXISTS activity_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    action TEXT NOT NULL,
    details TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 2. Enable Row Level Security (RLS)
ALTER TABLE credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_logs ENABLE ROW LEVEL SECURITY;

-- 3. RLS Policies (Users can only access their own data)

-- Credentials Policies
DROP POLICY IF EXISTS "Users can insert their own credentials" ON credentials;
CREATE POLICY "Users can insert their own credentials" 
ON credentials FOR INSERT 
WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Users can view their own credentials" ON credentials;
CREATE POLICY "Users can view their own credentials" 
ON credentials FOR SELECT 
USING (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Users can update their own credentials" ON credentials;
CREATE POLICY "Users can update their own credentials" 
ON credentials FOR UPDATE 
USING (auth.uid() = owner_id)
WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Users can delete their own credentials" ON credentials;
CREATE POLICY "Users can delete their own credentials" 
ON credentials FOR DELETE 
USING (auth.uid() = owner_id);

-- Team Members Policies
DROP POLICY IF EXISTS "Users can insert team members for their vault" ON team_members;
CREATE POLICY "Users can insert team members for their vault" 
ON team_members FOR INSERT 
WITH CHECK (auth.uid() = vault_owner_id);

DROP POLICY IF EXISTS "Users can view their team members" ON team_members;
CREATE POLICY "Users can view their team members" 
ON team_members FOR SELECT 
USING (auth.uid() = vault_owner_id);

DROP POLICY IF EXISTS "Users can delete their team members" ON team_members;
CREATE POLICY "Users can delete their team members" 
ON team_members FOR DELETE 
USING (auth.uid() = vault_owner_id);

-- Activity Logs Policies
DROP POLICY IF EXISTS "Users can insert their own logs" ON activity_logs;
CREATE POLICY "Users can insert their own logs" 
ON activity_logs FOR INSERT 
WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Users can view their own logs" ON activity_logs;
CREATE POLICY "Users can view their own logs" 
ON activity_logs FOR SELECT 
USING (auth.uid() = owner_id);
