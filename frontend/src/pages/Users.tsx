import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, Copy, Mail, RefreshCw, Send, Trash2, UserCheck, UserPlus } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { Team, canManageItems, loadTeams, unwrapTeamKey } from '../lib/teams';
import { Badge, Button, Card, EmptyState, Field, IconButton, Notice, PageHeader, Select, Skeleton, TextInput } from '../components/ui';
import {
  Invite, completeInvite, createInvite, describeEmailOutcome, inviteLink, loadInvites, revokeInvite, sendInviteEmail,
} from '../lib/invites';


const STATUS = {
  waiting: { label: 'Waiting for sign-up', icon: Clock, tone: 'amber' },
  ready: { label: 'Signed up: ready to add', icon: UserCheck, tone: 'green' },
  joined: { label: 'Signed up', icon: CheckCircle2, tone: 'neutral' },
} as const satisfies Record<string, { label: string; icon: typeof Clock; tone: 'amber' | 'green' | 'neutral' }>;

export default function Users() {
  const { user, privateKey } = useAuth();
  const [invites, setInvites] = useState<Invite[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [teamId, setTeamId] = useState('');
  const [role, setRole] = useState<'member' | 'admin'>('member');
  const [busy, setBusy] = useState<string | null>(null);
  const [needsMigration, setNeedsMigration] = useState(false);

  const manageableTeams = teams.filter((t) => canManageItems(t.role));
  const selectedTeam = teams.find((t) => t.id === teamId);
  const teamName = (id: string | null) => teams.find((t) => t.id === id)?.name;

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const [inv, tms] = await Promise.all([loadInvites(user.id), loadTeams(user.id)]);
      setInvites(inv);
      setTeams(tms);
    } catch (err) {
      // 42703 = column missing: the invites migration hasn't been applied yet.
      if ((err as { code?: string }).code === '42703') setNeedsMigration(true);
      else toast.error((err as Error).message || 'Failed to load invitations');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { load(); }, [load]);

  const copyLink = async (address: string) => {
    try {
      await navigator.clipboard.writeText(inviteLink(address));
      toast.success('Invite link copied');
    } catch {
      toast.error('Clipboard blocked. Link: ' + inviteLink(address), { duration: 10000 });
    }
  };

  const send = async (invite: { id: string; email: string }) => {
    setBusy(invite.id);
    const outcome = await sendInviteEmail(invite.id);
    setBusy(null);
    const message = describeEmailOutcome(outcome, invite.email);
    if (outcome.sent) toast.success(message);
    else toast((t) => (
      <span className="flex flex-col gap-2">
        {message}
        <button className="text-secure-300 underline bg-transparent border-none cursor-pointer text-left p-0" onClick={() => { toast.dismiss(t.id); copyLink(invite.email); }}>Copy invite link</button>
      </span>
    ), { icon: '✉️', duration: 10000 });
    load();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (email.trim().toLowerCase() === user.email?.toLowerCase()) return toast.error("That's your own email.");
    setBusy('new');
    try {
      const id = await createInvite(user.id, email, teamId || null, selectedTeam?.role === 'owner' ? role : 'member');
      const invited = email.trim().toLowerCase();
      setEmail('');
      await send({ id, email: invited });
    } catch (err) {
      toast.error((err as Error).message);
      setBusy(null);
    }
  };

  const addToTeam = async (invite: Invite) => {
    const team = teams.find((t) => t.id === invite.teamId);
    if (!team || !privateKey) return;
    setBusy(invite.id);
    try {
      await completeInvite(invite, team, await unwrapTeamKey(team.wrappedKey, privateKey));
      toast.success(`${invite.email} added to ${team.name}`);
      load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const revoke = async (invite: Invite) => {
    if (!confirm(`Cancel the invitation for ${invite.email}?`)) return;
    try {
      await revokeInvite(invite.id);
      setInvites((list) => list.filter((i) => i.id !== invite.id));
      toast.success('Invitation cancelled');
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  return (
    <div className="w-full">
      <PageHeader
        eyebrow="People"
        title="Invite people"
        icon={UserPlus}
        description="Invite colleagues to VaultGuru, optionally straight into one of your teams. Everyone creates their own master password: team access is granted with encryption keys, never by sharing passwords."
      />

      {needsMigration && (
        <div className="mb-6"><Notice>Invitations need the latest database update (migration 20261013000002_invites).</Notice></div>
      )}

      <Card className="mb-10 p-5 md:p-6">
        <form onSubmit={submit} className="grid grid-cols-1 items-end gap-4 md:grid-cols-[1fr_auto_auto_auto]">
          <Field label="Email">
            {(props) => <TextInput {...props} required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="colleague@company.com" />}
          </Field>
          <Field label="Team (optional)">
            {(props) => (
              <Select {...props} value={teamId} onChange={(e) => setTeamId(e.target.value)} className="md:w-48">
                <option value="" className="bg-ink-800">No team</option>
                {manageableTeams.map((t) => <option key={t.id} value={t.id} className="bg-ink-800">{t.name}</option>)}
              </Select>
            )}
          </Field>
          {selectedTeam?.role === 'owner' && (
            <Field label="Role">
              {(props) => (
                <Select {...props} value={role} onChange={(e) => setRole(e.target.value as 'member' | 'admin')} className="md:w-40">
                  <option value="member" className="bg-ink-800">Member</option>
                  <option value="admin" className="bg-ink-800">Admin</option>
                </Select>
              )}
            </Field>
          )}
          <Button type="submit" variant="primary" icon={Send} loading={busy === 'new'} disabled={!email.trim()}>
            {busy === 'new' ? 'Sending...' : 'Send invite'}
          </Button>
        </form>
      </Card>

      <h2 className="m-0 mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">Invitations</h2>
      {loading ? (
        <div className="space-y-2">{[0, 1].map((i) => <Skeleton key={i} className="h-20" />)}</div>
      ) : invites.length === 0 ? (
        <EmptyState icon={UserPlus} title="No invitations yet" description="Invite a colleague above. Once they sign up, you can add them to a team in one click." />
      ) : (
        <ul className="m-0 list-none space-y-2 p-0">
          {invites.map((invite) => {
            const status = STATUS[invite.status];
            return (
              <li key={invite.id} className="flex flex-col justify-between gap-3 rounded-2xl border border-white/[0.08] bg-ink-750/70 p-4 md:flex-row md:items-center">
                <div className="min-w-0">
                  <span className="block truncate text-sm font-medium text-white">{invite.email}</span>
                  <span className="text-xs text-slate-400">
                    {invite.teamId ? `${teamName(invite.teamId) ?? 'Team'} · ${invite.role}` : 'VaultGuru account only'}
                    {invite.sentAt && ` · emailed ${new Date(invite.sentAt).toLocaleDateString()}`}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <span className="mr-2"><Badge tone={status.tone} icon={status.icon}>{status.label}</Badge></span>
                  {invite.status === 'ready' && (
                    <Button size="sm" variant="ghost" icon={UserPlus} loading={busy === invite.id} onClick={() => addToTeam(invite)} className="text-secure-300 hover:text-secure-200">Add to team</Button>
                  )}
                  {invite.status === 'waiting' && (
                    <>
                      <Button size="sm" variant="ghost" icon={Mail} loading={busy === invite.id} onClick={() => send(invite)}>Resend</Button>
                      <Button size="sm" variant="ghost" icon={Copy} onClick={() => copyLink(invite.email)}>Copy link</Button>
                    </>
                  )}
                  <IconButton icon={Trash2} label={`Cancel invitation for ${invite.email}`} tone="danger" onClick={() => revoke(invite)} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {invites.some((i) => i.status === 'waiting') && (
        <div className="mt-4"><Button size="sm" variant="ghost" icon={RefreshCw} onClick={load}>Check status</Button></div>
      )}
    </div>
  );
}
