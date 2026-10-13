-- 20261007000007_audit_logs.sql

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  details JSONB,
  ip_address TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own company audit logs" ON public.audit_logs;
CREATE POLICY "Users can view their own company audit logs" ON public.audit_logs
FOR SELECT USING (
  -- For now, users can see their own logs. In enterprise, admins see all company logs.
  auth.uid() = user_id
);

DROP POLICY IF EXISTS "System can insert audit logs" ON public.audit_logs;
CREATE POLICY "System can insert audit logs" ON public.audit_logs
FOR INSERT WITH CHECK (auth.uid() = user_id);
