import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, Copy, Mail, RefreshCw, Send, Trash2, UserCheck, UserPlus } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { Team, canManageItems, loadTeams, unwrapTeamKey } from '../lib/teams';
import {
  Invite, completeInvite, createInvite, describeEmailOutcome, inviteLink, loadInvites, revokeInvite, sendInviteEmail,
} from '../lib/invites';

const inputClass = 'w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-indigo-500';
const action = 'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] uppercase tracking-widest font-display bg-transparent border-none cursor-pointer text-white/60 hover:text-white hover:bg-white/10 disabled:opacity-40';

const STATUS = {
  waiting: { label: 'Waiting for sign-up', icon: Clock, className: 'text-amber-300 bg-amber-500/10' },
  ready: { label: 'Signed up: ready to add', icon: UserCheck, className: 'text-emerald-300 bg-emerald-500/10' },
  joined: { label: 'Signed up', icon: CheckCircle2, className: 'text-white/60 bg-white/5' },
} as const;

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
        <button className="text-indigo-300 underline bg-transparent border-none cursor-pointer text-left p-0" onClick={() => { toast.dismiss(t.id); copyLink(invite.email); }}>Copy invite link</button>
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
      <div className="mb-10 border-b border-white/10 pb-6">
        <span className="text-white/50 tracking-[0.2em] text-[10px] uppercase font-display block">People</span>
        <h2 className="text-4xl font-serif bg-gradient-to-r from-blue-400 to-purple-400 text-transparent bg-clip-text m-0">Invite People</h2>
        <p className="text-white/50 text-sm mt-2 mb-0 max-w-2xl">
          Invite colleagues to VaultGuru, optionally straight into one of your teams. Everyone creates their own master password.
          Never share yours: team access is granted with encryption keys, not passwords.
        </p>
      </div>

      {needsMigration && (
        <p className="mb-6 p-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-200 text-sm">
          Invitations need the latest database update (migration 20261013000002_invites).
        </p>
      )}

      <form onSubmit={submit} className="mb-10 p-5 md:p-6 rounded-3xl border border-white/10 bg-white/5 grid grid-cols-1 md:grid-cols-[1fr_auto_auto_auto] gap-3 items-end">
        <label className="block">
          <span className="text-xs text-white/70 block mb-1.5">Email</span>
          <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="colleague@company.com" className={inputClass} />
        </label>
        <label className="block">
          <span className="text-xs text-white/70 block mb-1.5">Team (optional)</span>
          <select value={teamId} onChange={(e) => setTeamId(e.target.value)} className={`${inputClass} appearance-none md:w-48`}>
            <option value="" className="bg-[#111]">No team</option>
            {manageableTeams.map((t) => <option key={t.id} value={t.id} className="bg-[#111]">{t.name}</option>)}
          </select>
        </label>
        {selectedTeam?.role === 'owner' && (
          <label className="block">
            <span className="text-xs text-white/70 block mb-1.5">Role</span>
            <select value={role} onChange={(e) => setRole(e.target.value as 'member' | 'admin')} className={`${inputClass} appearance-none md:w-40`}>
              <option value="member" className="bg-[#111]">Member</option>
              <option value="admin" className="bg-[#111]">Admin</option>
            </select>
          </label>
        )}
        <button type="submit" disabled={busy === 'new' || !email.trim()} className="h-[50px] px-5 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white text-xs uppercase tracking-widest font-display border-none cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50">
          <Send size={14} /> {busy === 'new' ? 'Sending...' : 'Invite'}
        </button>
      </form>

      <h3 className="text-white/40 font-display text-[10px] uppercase tracking-[0.2em] mb-4">Invitations</h3>
      {loading ? (
        <p className="text-white/40 font-serif italic">Loading...</p>
      ) : invites.length === 0 ? (
        <div className="text-center py-12 border border-dashed border-white/15 rounded-3xl">
          <UserPlus size={28} className="mx-auto text-white/30 mb-3" />
          <p className="text-white/50 m-0">No invitations yet.</p>
        </div>
      ) : (
        <ul className="space-y-3 list-none p-0 m-0">
          {invites.map((invite) => {
            const status = STATUS[invite.status];
            return (
              <li key={invite.id} className="p-4 rounded-2xl bg-white/5 border border-white/10 flex flex-col md:flex-row md:items-center gap-3 justify-between">
                <div className="min-w-0">
                  <span className="text-white font-mono text-sm block truncate">{invite.email}</span>
                  <span className="text-white/40 text-xs">
                    {invite.teamId ? `${teamName(invite.teamId) ?? 'Team'} · ${invite.role}` : 'VaultGuru account only'}
                    {invite.sentAt && ` · emailed ${new Date(invite.sentAt).toLocaleDateString()}`}
                  </span>
                </div>
                <div className="flex items-center gap-1 flex-wrap">
                  <span className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] uppercase tracking-widest font-display mr-2 ${status.className}`}>
                    <status.icon size={12} /> {status.label}
                  </span>
                  {invite.status === 'ready' && (
                    <button onClick={() => addToTeam(invite)} disabled={busy === invite.id} className={`${action} text-emerald-300`}><UserPlus size={14} /> Add to team</button>
                  )}
                  {invite.status === 'waiting' && (
                    <>
                      <button onClick={() => send(invite)} disabled={busy === invite.id} className={action}><Mail size={14} /> Resend</button>
                      <button onClick={() => copyLink(invite.email)} className={action}><Copy size={14} /> Link</button>
                    </>
                  )}
                  <button onClick={() => revoke(invite)} aria-label={`Cancel invitation for ${invite.email}`} className={`${action} hover:text-red-400`}><Trash2 size={14} /></button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {invites.some((i) => i.status === 'waiting') && (
        <button onClick={load} className={`${action} mt-4`}><RefreshCw size={12} /> Check status</button>
      )}
    </div>
  );
}
