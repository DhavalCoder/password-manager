import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Building2, LogOut, ScrollText, Shield, ShieldCheck, Trash2, UserPlus, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import {
  AuditEntry, Membership, OrgMember, addOrgMember, createOrganization, demoteSuperadmin, hasVerifiedTotp, removeOrgMember, loadAuditLog, loadMembers, loadMembership,
} from '../lib/org';
import { AuthShell, GoogleButton } from '../components/AuthShell';
import { VaultGate } from '../components/VaultGate';
import { PromoteDialog } from '../components/admin/PromoteDialog';
import { TotpSetupDialog } from '../components/admin/TotpSetupDialog';
import { StepUpDialog } from '../components/admin/StepUpDialog';
import { Badge, Button, Card, EmptyState, Field, IconButton, Notice, PageHeader, PasswordInput, Select, Spinner, TextInput } from '../components/ui';

type Tab = 'members' | 'mfa' | 'audit';

const AUDIT_LABELS: Record<string, string> = {
  'organization.created': 'Organization created',
  'superadmin.promoted': 'Promoted to superadmin',
  'superadmin.demoted': 'Superadmin demoted',
  'member.added': 'Member added',
  'member.removed': 'Member removed',
};

/** Organization security console for superadmins. */
export default function AdminPanel() {
  const { user } = useAuth();
  if (!user) return <AdminLogin />;
  return (
    <AdminFrame>
      <VaultGate>
        <AdminConsole userId={user.id} />
      </VaultGate>
    </AdminFrame>
  );
}

function AdminFrame({ children }: { children: React.ReactNode }) {
  const { logout } = useAuth();
  return (
    <div className="min-h-screen bg-ink-900 text-slate-100">
      <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 h-72 bg-gradient-to-b from-trust/25 to-transparent" />
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-ink-900/85 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="group flex items-center gap-2 text-sm text-slate-300 no-underline hover:text-white"><ArrowLeft size={16} aria-hidden="true" data-anim="nudge" /> Back to vault</Link>
          <span className="flex items-center gap-2 text-sm font-semibold text-white"><Shield size={16} className="text-secure-300" aria-hidden="true" /> Admin console</span>
          <Button size="sm" variant="ghost" icon={LogOut} onClick={() => logout()}>Sign out</Button>
        </div>
      </header>
      <main className="relative mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:py-12">{children}</main>
    </div>
  );
}

function AdminLogin() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (authError) {
      setError(/invalid login credentials/i.test(authError.message) ? 'That email and account password don’t match.' : authError.message);
      setLoading(false);
    }
  };
  const google = async () => {
    setLoading(true);
    const { error: authError } = await supabase.auth.signInWithOAuth({ provider: 'google' });
    if (authError) { setError(authError.message); setLoading(false); }
  };

  return (
    <AuthShell title="Admin console" subtitle="Sign in with an organization admin account. Sensitive actions also need your authenticator app.">
      <GoogleButton onClick={google} disabled={loading} label="Continue with Google" />
      <form onSubmit={signIn} className="space-y-5">
        <Field label="Email">{(p) => <TextInput {...p} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
        <Field label="Account password">{(p) => <PasswordInput {...p} required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
        {error && <Notice tone="red">{error}</Notice>}
        <Button type="submit" variant="primary" size="lg" block loading={loading}>Sign in</Button>
      </form>
    </AuthShell>
  );
}

function AdminConsole({ userId }: { userId: string }) {
  const [membership, setMembership] = useState<Membership | null | undefined>(undefined);
  const [members, setMembers] = useState<OrgMember[]>([]);
  const [audit, setAudit] = useState<AuditEntry[] | null>(null);
  const [aal2, setAal2] = useState(false);
  const [hasTotp, setHasTotp] = useState(false);
  const [stepUp, setStepUp] = useState<{ reason: string; then: () => void } | null>(null);
  const [tab, setTab] = useState<Tab>('members');
  const [promoting, setPromoting] = useState<OrgMember | null>(null);
  const [settingUpMfa, setSettingUpMfa] = useState(false);
  const [orgName, setOrgName] = useState('');
  const [creating, setCreating] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<'admin' | 'user'>('user');
  const [adding, setAdding] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const m = await loadMembership(userId);
      setMembership(m);
      if (m) setMembers(await loadMembers(m.orgId));
      const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      setAal2(data?.currentLevel === 'aal2');
      setHasTotp(await hasVerifiedTotp());
    } catch (err) {
      toast.error((err as Error).message || 'Failed to load organization');
      setMembership(null);
    }
  }, [userId]);

  useEffect(() => { refresh(); }, [refresh]);

  useEffect(() => {
    if (tab !== 'audit' || !membership || membership.role !== 'superadmin') return;
    loadAuditLog(membership.orgId).then(setAudit).catch(() => setAudit([]));
  }, [tab, membership]);

  const emailOf = (id: string | null) => (id ? members.find((m) => m.id === id)?.email ?? `${id.slice(0, 8)}…` : '—');

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      await createOrganization(userId, orgName);
      toast.success(`Organization "${orgName.trim()}" created`);
      refresh();
    } catch (err) {
      toast.error((err as Error).message || 'Failed to create organization');
    } finally {
      setCreating(false);
    }
  };

  /** Runs `action` now if this session is AAL2, otherwise after an authenticator code. */
  const withStepUp = (reason: string, action: () => void) => {
    if (aal2) return action();
    if (!hasTotp) { setTab('mfa'); toast.error('Set up your authenticator app first.'); return; }
    setStepUp({ reason, then: action });
  };

  const addMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!membership) return;
    const email = newEmail.trim();
    withStepUp(`Add ${email} to the organization`, async () => {
      setAdding(true);
      try {
        await addOrgMember(membership.orgId, email, newRole);
        toast.success(`${email} added`);
        setNewEmail('');
        refresh();
      } catch (err) {
        toast.error((err as Error).message || 'Could not add member');
      } finally {
        setAdding(false);
      }
    });
  };

  const removeMember = (member: OrgMember) => {
    if (!membership || !confirm(`Remove ${member.email} from the organization?`)) return;
    withStepUp(`Remove ${member.email}`, async () => {
      try {
        await removeOrgMember(membership.orgId, member.id);
        toast.success(`${member.email} removed`);
        refresh();
      } catch (err) {
        toast.error((err as Error).message || 'Could not remove member');
      }
    });
  };

  const demote = async (member: OrgMember) => {
    if (!membership || !confirm(`Demote ${member.email}? They lose superadmin rights, but may already hold the organization key.`)) return;
    // The database only accepts demotions from a session verified with an authenticator code.
    withStepUp(`Demote ${member.email}`, () => demoteNow(member));
  };

  const demoteNow = async (member: OrgMember) => {
    if (!membership) return;
    try {
      await demoteSuperadmin(membership.orgId, member.id);
      toast.success(`${member.email} demoted`);
      refresh();
    } catch (err) {
      toast.error((err as Error).message || 'Demotion failed');
    }
  };

  if (membership === undefined) return <div className="flex justify-center py-20"><Spinner label="Loading organization" /></div>;

  if (membership === null) {
    return (
      <Card className="mx-auto max-w-md p-7 sm:p-8">
        <span className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl bg-secure-400/10 text-secure-300"><Building2 size={22} aria-hidden="true" /></span>
        <h1 className="m-0 text-2xl font-bold tracking-tight text-white">Create your organization</h1>
        <p className="m-0 mt-2 mb-6 text-[15px] text-slate-400">A new key pair is generated for the organization in your browser. You become its first superadmin.</p>
        <form onSubmit={create} className="space-y-5">
          <Field label="Organization name">{(p) => <TextInput {...p} required maxLength={80} value={orgName} onChange={(e) => setOrgName(e.target.value)} placeholder="e.g. Northwind Studio" />}</Field>
          <Button type="submit" variant="primary" size="lg" block loading={creating} disabled={!orgName.trim()}>{creating ? 'Generating keys...' : 'Create organization'}</Button>
        </form>
      </Card>
    );
  }

  const isSuper = membership.role === 'superadmin';
  const TABS: { id: Tab; label: string; icon: typeof Users }[] = [
    { id: 'members', label: 'Members & roles', icon: Users },
    { id: 'mfa', label: 'Two-factor', icon: ShieldCheck },
    ...(isSuper ? [{ id: 'audit' as const, label: 'Audit log', icon: ScrollText }] : []),
  ];

  return (
    <>
      <PageHeader eyebrow="Organization security" title="Admin console" icon={Building2} description="Manage superadmins. Sensitive actions require an authenticator code and happen in your browser." />

      <div className="hide-scrollbar mb-6 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-white/[0.08]" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={`group -mb-px flex h-11 items-center gap-2 whitespace-nowrap border-b-2 px-4 text-sm font-medium transition-colors cursor-pointer ${tab === t.id ? 'border-secure-400 text-white' : 'border-transparent text-slate-400 hover:text-white'}`}>
            <t.icon size={16} aria-hidden="true" data-anim="pop" /> {t.label}
          </button>
        ))}
      </div>

      {tab === 'members' && isSuper && (
        <Card className="mb-4 p-5">
          <form onSubmit={addMember} className="grid grid-cols-1 items-end gap-4 sm:grid-cols-[1fr_auto_auto]">
            <Field label="Add a member by email">
              {(p) => <TextInput {...p} type="email" required value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="colleague@company.com" />}
            </Field>
            <Field label="Role">
              {(p) => (
                <Select {...p} value={newRole} onChange={(e) => setNewRole(e.target.value as 'admin' | 'user')} className="sm:w-36">
                  <option value="user" className="bg-ink-800">User</option>
                  <option value="admin" className="bg-ink-800">Admin</option>
                </Select>
              )}
            </Field>
            <Button type="submit" variant="primary" icon={UserPlus} loading={adding} disabled={!newEmail.trim()}>Add</Button>
          </form>
          <p className="m-0 mt-2 text-xs text-slate-400">They need a VaultGuru account. No account yet? Use Invite people first, then add them here.</p>
        </Card>
      )}

      {tab === 'members' && (
        <Card className="overflow-hidden">
          <ul className="m-0 divide-y divide-white/[0.06] p-0 list-none">
            {members.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div className="min-w-0">
                  <p className="m-0 truncate text-sm font-medium text-white">{m.email}{m.id === userId && <span className="text-slate-400"> (you)</span>}</p>
                  <p className="m-0 mt-0.5 text-xs text-slate-400">Joined {new Date(m.joined).toLocaleDateString()}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {m.role === 'superadmin' ? <Badge tone="green" icon={Shield}>Superadmin</Badge> : <Badge>{m.role}</Badge>}
                  {!m.publicKey && <Badge tone="amber">Vault not set up</Badge>}
                  {isSuper && m.role !== 'superadmin' && (
                    <Button size="sm" icon={Shield} disabled={!m.publicKey} onClick={() => setPromoting(m)}>Promote</Button>
                  )}
                  {isSuper && m.role === 'superadmin' && m.id !== userId && (
                    <Button size="sm" variant="ghost" className="!text-red-300 hover:!bg-red-500/10" onClick={() => demote(m)}>Demote</Button>
                  )}
                  {isSuper && m.role !== 'superadmin' && m.id !== userId && (
                    <IconButton icon={Trash2} label={`Remove ${m.email}`} tone="danger" onClick={() => removeMember(m)} />
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {tab === 'mfa' && (
        <Card className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="m-0 text-lg font-semibold text-white">Authenticator app</h2>
            <p className="m-0 mt-1 max-w-lg text-sm text-slate-400">Required before adding, removing, promoting or demoting people. Codes are verified by Supabase Auth.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {hasTotp ? <Badge tone="green" icon={ShieldCheck}>Set up</Badge> : <Badge tone="amber">Not set up</Badge>}
              {hasTotp && (aal2 ? <Badge tone="green">Verified this session</Badge> : <Badge>Not verified this session</Badge>)}
            </div>
          </div>
          {!hasTotp ? (
            <Button variant="primary" icon={ShieldCheck} onClick={() => setSettingUpMfa(true)} className="shrink-0 whitespace-nowrap">Set up authenticator</Button>
          ) : !aal2 ? (
            <Button variant="primary" icon={ShieldCheck} className="shrink-0 whitespace-nowrap" onClick={() => setStepUp({ reason: 'Verify this session for admin actions', then: () => undefined })}>Enter code</Button>
          ) : null}
        </Card>
      )}

      {tab === 'audit' && (
        audit === null ? <div className="flex justify-center py-12"><Spinner /></div> :
        audit.length === 0 ? <EmptyState icon={ScrollText} title="No audit entries yet" /> : (
          <Card className="overflow-hidden">
            <ul className="m-0 divide-y divide-white/[0.06] p-0 list-none">
              {audit.map((a) => (
                <li key={a.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
                  <div>
                    <p className="m-0 text-sm font-medium text-white">{AUDIT_LABELS[a.action] ?? a.action}</p>
                    <p className="m-0 mt-0.5 text-xs text-slate-400">{new Date(a.createdAt).toLocaleString()}</p>
                  </div>
                  <p className="m-0 text-right text-xs text-slate-400">
                    By {emailOf(a.actorId)}
                    {a.targetId && a.targetId !== a.actorId && <><br />For {emailOf(a.targetId)}</>}
                  </p>
                </li>
              ))}
            </ul>
          </Card>
        )
      )}

      {promoting && (
        <PromoteDialog membership={membership} target={promoting} needsCode={!aal2}
          onClose={() => setPromoting(null)} onDone={() => { setAal2(true); refresh(); }} />
      )}
      {settingUpMfa && <TotpSetupDialog onClose={() => setSettingUpMfa(false)} onEnabled={() => { setAal2(true); setHasTotp(true); }} />}
      {stepUp && (
        <StepUpDialog reason={stepUp.reason} onClose={() => setStepUp(null)}
          onVerified={() => { const next = stepUp.then; setStepUp(null); setAal2(true); next(); }} />
      )}
    </>
  );
}
