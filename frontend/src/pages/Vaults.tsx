import React, { useCallback, useEffect, useState } from 'react';
import { History, LogOut, Pencil, Plus, Shield, Trash2, UserMinus, UserPlus, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase, logActivity } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { Credential } from '../lib/vault';
import {
  Team, TeamMember, TeamRole, canManageItems, createTeam, inviteMember, loadMembers,
  leaveTeam, loadTeamItems, loadTeams, removeMemberAndRotate, rotateTeamKey, unwrapTeamKey,
} from '../lib/teams';
import { CredentialForm } from '../components/CredentialForm';
import { CredentialCard } from '../components/vault/CredentialCard';
import { HistoryDialog } from '../components/vault/HistoryDialog';
import { Modal } from '../components/Modal';

const inputClass = 'w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-emerald-500';
const primary = 'px-4 py-2.5 bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-white rounded-xl font-display text-xs uppercase tracking-widest cursor-pointer border-none flex items-center gap-2 disabled:opacity-50';
const ghost = 'px-3 py-2 bg-white/5 hover:bg-white/10 text-white/80 rounded-lg font-display text-[10px] uppercase tracking-widest cursor-pointer border-none flex items-center gap-2';
const smallAction = 'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] uppercase tracking-widest font-display bg-transparent border-none cursor-pointer text-white/60 hover:text-white hover:bg-white/10';

type Dialog =
  | { kind: 'createTeam' }
  | { kind: 'rename' }
  | { kind: 'deleteTeam' }
  | { kind: 'invite' }
  | { kind: 'remove'; member: TeamMember }
  | { kind: 'item'; credential: Credential | null }
  | { kind: 'eraseItem'; credential: Credential }
  | { kind: 'history'; credential: Credential }
  | null;

export default function Vaults() {
  const { user, privateKey } = useAuth();
  const [teams, setTeams] = useState<Team[]>([]);
  const [active, setActive] = useState<Team | null>(null);
  const [teamKey, setTeamKey] = useState<CryptoKey | null>(null);
  const [items, setItems] = useState<Credential[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [tab, setTab] = useState<'items' | 'members'>('items');
  const [dialog, setDialog] = useState<Dialog>(null);
  const [text, setText] = useState('');
  const [inviteRole, setInviteRole] = useState<'member' | 'admin'>('member');
  const [busy, setBusy] = useState(false);

  const refreshTeams = useCallback(async () => {
    if (!user) return [];
    try {
      const list = await loadTeams(user.id);
      setTeams(list);
      return list;
    } catch (err) {
      toast.error((err as Error).message || 'Failed to load teams');
      return [];
    }
  }, [user]);

  useEffect(() => { refreshTeams(); }, [refreshTeams]);

  const openTeam = useCallback(async (team: Team) => {
    if (!privateKey) return;
    setActive(team);
    setItems([]);
    setMembers([]);
    try {
      let key = await unwrapTeamKey(team.wrappedKey, privateKey);
      if (team.keyRotationNeeded && canManageItems(team.role)) {
        // Someone left or was removed since the last rotation: re-key now.
        key = await rotateTeamKey(team.id, key);
        toast.success('A member left this team, so its key was rotated.');
      }
      setTeamKey(key);
      const [loadedItems, loadedMembers] = await Promise.all([loadTeamItems(team.id, key), loadMembers(team.id)]);
      setItems(loadedItems);
      setMembers(loadedMembers);
    } catch (err) {
      setTeamKey(null);
      toast.error(`Couldn't open "${team.name}": ${(err as Error).message}`);
    }
  }, [privateKey]);

  const reopen = async (teamId: string) => {
    const list = await refreshTeams();
    const team = list.find((t) => t.id === teamId);
    if (team) await openTeam(team); else { setActive(null); setTeamKey(null); }
  };

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try { await action(); setDialog(null); setText(''); }
    catch (err) { toast.error((err as Error).message); }
    finally { setBusy(false); }
  };

  const manager = active ? canManageItems(active.role) : false;
  const isOwner = active?.role === 'owner';
  const canRemove = (m: TeamMember) => m.userId !== user?.id && m.role !== 'owner' && (isOwner || (active?.role === 'admin' && m.role === 'member'));

  const changeRole = (m: TeamMember, role: Exclude<TeamRole, 'owner'>) => run(async () => {
    const { error } = await supabase.from('vault_members').update({ role }).eq('id', m.id);
    if (error) throw error;
    logActivity('Changed Team Role', 'team', active!.id, { role });
    setMembers(await loadMembers(active!.id));
  });

  return (
    <div className="w-full">
      <div className="mb-10 border-b border-white/10 pb-6 flex justify-between items-end flex-wrap gap-4">
        <div className="flex items-center gap-4">
          <Users size={32} className="text-white/50" />
          <div>
            <span className="text-white/50 tracking-[0.2em] text-[10px] uppercase font-display block">End-to-end encrypted</span>
            <h2 className="text-4xl font-serif bg-gradient-to-r from-teal-400 to-emerald-400 text-transparent bg-clip-text m-0">Teams</h2>
          </div>
        </div>
        <button onClick={() => { setText(''); setDialog({ kind: 'createTeam' }); }} className={primary}><Plus size={16} /> New Team</button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <aside className="lg:col-span-1 space-y-3">
          {teams.length === 0 && <p className="text-white/40 italic font-serif">You aren't in any teams yet. Create one to share items with colleagues.</p>}
          {teams.map((t) => (
            <button
              key={t.id}
              onClick={() => { setTab('items'); openTeam(t); }}
              className={`w-full text-left p-5 rounded-2xl cursor-pointer transition-all border ${active?.id === t.id ? 'bg-white/10 border-emerald-500/50' : 'bg-white/5 border-white/10 hover:bg-white/10'}`}
            >
              <span className="text-xl font-serif text-white font-bold flex items-center gap-2"><Shield size={16} className="text-emerald-400 shrink-0" /> <span className="truncate">{t.name}</span></span>
              <span className="text-white/40 text-[10px] uppercase tracking-widest font-display">{t.role}</span>
            </button>
          ))}
        </aside>

        {active && (
          <section className="lg:col-span-2 bg-[#0a0a0a]/80 border border-white/10 rounded-3xl p-6 md:p-8 min-w-0">
            <div className="flex justify-between items-start gap-4 flex-wrap mb-6 border-b border-white/10 pb-6">
              <div className="min-w-0">
                <h3 className="text-3xl font-serif text-white m-0 truncate">{active.name}</h3>
                <span className="text-emerald-400/80 text-xs">You are {/^[aeiou]/.test(active.role) ? 'an' : 'a'} {active.role} · {manager ? 'can add and edit items' : 'read-only access'}</span>
              </div>
              <div className="flex gap-2 flex-wrap">
                {manager && <button onClick={() => { setText(active.name); setDialog({ kind: 'rename' }); }} className={ghost}><Pencil size={12} /> Rename</button>}
                {isOwner
                  ? <button onClick={() => setDialog({ kind: 'deleteTeam' })} className={`${ghost} hover:text-red-300`}><Trash2 size={12} /> Delete</button>
                  : <button onClick={() => run(async () => {
                      const me = members.find((m) => m.userId === user?.id);
                      if (!me || !confirm(`Leave "${active.name}"? You'll lose access to its items.`)) return;
                      await leaveTeam(active.id, me.id);
                      await reopen(active.id);
                    })} className={`${ghost} hover:text-red-300`}><LogOut size={12} /> Leave</button>}
              </div>
            </div>

            <div className="flex gap-1 mb-6 bg-white/5 rounded-full p-1 border border-white/10 w-fit" role="tablist">
              {(['items', 'members'] as const).map((t) => (
                <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
                  className={`px-4 py-1.5 rounded-full text-xs font-display uppercase tracking-widest border-none cursor-pointer ${tab === t ? 'bg-white/20 text-white' : 'bg-transparent text-white/50'}`}>
                  {t === 'items' ? `Items (${items.length})` : `Members (${members.length})`}
                </button>
              ))}
            </div>

            {tab === 'items' ? (
              <>
                {manager && <button onClick={() => setDialog({ kind: 'item', credential: null })} className={`${primary} mb-6`}><Plus size={14} /> Add team item</button>}
                {!teamKey ? (
                  <p className="text-white/50 text-sm">Decrypting team key...</p>
                ) : items.length === 0 ? (
                  <p className="text-white/40 font-serif italic">No items in this team yet.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {items.map((c) => manager ? (
                      <CredentialCard key={c.id} credential={c} label={active.name}
                        onEdit={() => setDialog({ kind: 'item', credential: c })}
                        onHistory={() => setDialog({ kind: 'history', credential: c })}
                        onToggleFavorite={() => undefined}
                        onTrash={() => setDialog({ kind: 'eraseItem', credential: c })}
                        onRestore={() => undefined}
                        onErase={() => undefined}
                      />
                    ) : (
                      <CredentialCard key={c.id} credential={c} label={active.name} readOnly
                        actions={<button onClick={() => setDialog({ kind: 'history', credential: c })} className={smallAction}><History size={14} /> History</button>}
                      />
                    ))}
                  </div>
                )}
              </>
            ) : (
              <>
                {manager && <button onClick={() => { setText(''); setInviteRole('member'); setDialog({ kind: 'invite' }); }} className={`${primary} mb-6`}><UserPlus size={14} /> Invite</button>}
                <ul className="space-y-3 list-none p-0 m-0">
                  {members.map((m) => (
                    <li key={m.id} className="flex items-center justify-between gap-3 p-4 rounded-xl bg-white/5 border border-white/5 flex-wrap">
                      <span className="text-white font-mono text-sm truncate min-w-0">{m.email}{m.userId === user?.id && <span className="text-white/40"> (you)</span>}</span>
                      <span className="flex items-center gap-2">
                        {isOwner && m.role !== 'owner' ? (
                          <select value={m.role} onChange={(e) => changeRole(m, e.target.value as 'admin' | 'member')} disabled={busy} aria-label={`Role for ${m.email}`}
                            className="bg-white/5 border border-white/10 rounded-md px-2 py-1 text-white/80 text-[10px] uppercase tracking-widest">
                            <option value="member" className="bg-[#111]">Member</option>
                            <option value="admin" className="bg-[#111]">Admin</option>
                          </select>
                        ) : (
                          <span className="text-white/40 text-[10px] uppercase tracking-widest font-display px-2 py-1 bg-white/5 rounded-md">{m.role}</span>
                        )}
                        {canRemove(m) && (
                          <button onClick={() => setDialog({ kind: 'remove', member: m })} aria-label={`Remove ${m.email}`} className="text-white/40 hover:text-red-400 bg-transparent border-none cursor-pointer p-1"><UserMinus size={16} /></button>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="text-white/40 text-xs mt-4">Members can read items. Admins can also add, edit and invite members. Only the owner can manage admins or delete the team.</p>
              </>
            )}
          </section>
        )}
      </div>

      {dialog?.kind === 'createTeam' && (
        <Modal title="Create Team" onClose={() => setDialog(null)} size="sm">
          <form onSubmit={(e: React.FormEvent) => { e.preventDefault(); run(async () => { const id = await createTeam(user!.id, text); toast.success('Team created'); await reopen(id); }); }} className="space-y-4">
            <p className="text-white/50 text-sm m-0">A new encryption key is generated for this team. Only members can decrypt its items.</p>
            <input required autoFocus value={text} onChange={(e) => setText(e.target.value)} maxLength={80} className={inputClass} placeholder="e.g. Engineering" aria-label="Team name" />
            <button type="submit" disabled={busy || !text.trim()} className={`${primary} w-full justify-center`}>{busy ? 'Creating...' : 'Create'}</button>
          </form>
        </Modal>
      )}

      {dialog?.kind === 'rename' && active && (
        <Modal title="Rename Team" onClose={() => setDialog(null)} size="sm">
          <form onSubmit={(e: React.FormEvent) => { e.preventDefault(); run(async () => {
            const { data, error } = await supabase.from('shared_vaults').update({ name: text.trim(), updated_at: new Date().toISOString() }).eq('id', active.id).select('id');
            if (error) throw error;
            if (!data?.length) throw new Error('Rename needs the latest database update (migration 20261013000000).');
            await reopen(active.id);
          }); }} className="space-y-4">
            <input required autoFocus value={text} onChange={(e) => setText(e.target.value)} maxLength={80} className={inputClass} aria-label="Team name" />
            <button type="submit" disabled={busy || !text.trim()} className={`${primary} w-full justify-center`}>Save</button>
          </form>
        </Modal>
      )}

      {dialog?.kind === 'deleteTeam' && active && (
        <Modal title={`Delete "${active.name}"?`} onClose={() => setDialog(null)} size="sm" tone="danger">
          <p className="text-white/60 text-sm mb-6">All {items.length} team item(s) are permanently deleted for every member. This cannot be undone.</p>
          <button disabled={busy} onClick={() => run(async () => {
            const { data, error } = await supabase.from('shared_vaults').delete().eq('id', active.id).select('id');
            if (error) throw error;
            if (!data?.length) throw new Error('Delete needs the latest database update (migration 20261013000000).');
            logActivity('Deleted Team', 'team', active.id);
            setActive(null); setTeamKey(null);
            await refreshTeams();
          })} className="w-full py-3 rounded-xl bg-red-500 hover:bg-red-600 text-white text-xs uppercase tracking-widest font-display border-none cursor-pointer disabled:opacity-50">Delete team</button>
        </Modal>
      )}

      {dialog?.kind === 'invite' && active && teamKey && (
        <Modal title="Invite to Team" onClose={() => setDialog(null)} size="sm">
          <form onSubmit={(e: React.FormEvent) => { e.preventDefault(); run(async () => {
            await inviteMember(active.id, teamKey, text, inviteRole);
            toast.success(`${text} added`);
            setMembers(await loadMembers(active.id));
          }); }} className="space-y-4">
            <p className="text-white/50 text-sm m-0">They must already have a VaultGuru account with a master password set.</p>
            <input required autoFocus type="email" value={text} onChange={(e) => setText(e.target.value)} className={inputClass} placeholder="colleague@company.com" aria-label="Email" />
            {isOwner && (
              <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value as 'member' | 'admin')} className={inputClass} aria-label="Role">
                <option value="member" className="bg-[#111]">Member (read-only)</option>
                <option value="admin" className="bg-[#111]">Admin (can edit and invite)</option>
              </select>
            )}
            <button type="submit" disabled={busy || !text.trim()} className={`${primary} w-full justify-center`}>{busy ? 'Encrypting...' : 'Invite'}</button>
          </form>
        </Modal>
      )}

      {dialog?.kind === 'remove' && active && teamKey && (
        <Modal title={`Remove ${dialog.member.email}?`} onClose={() => setDialog(null)} size="sm" tone="danger">
          <p className="text-white/60 text-sm mb-6">
            They lose access immediately. VaultGuru then re-encrypts all {items.length} team item(s) with a new key, so any copy they kept of the old key is useless.
          </p>
          <button disabled={busy} onClick={() => run(async () => {
            await removeMemberAndRotate(active.id, teamKey, dialog.member);
            toast.success('Member removed and team key rotated');
            await reopen(active.id);
          })} className="w-full py-3 rounded-xl bg-red-500 hover:bg-red-600 text-white text-xs uppercase tracking-widest font-display border-none cursor-pointer disabled:opacity-50">
            {busy ? 'Re-encrypting...' : 'Remove & rotate key'}
          </button>
        </Modal>
      )}

      {dialog?.kind === 'item' && active && teamKey && (
        <Modal title={dialog.credential ? 'Edit Team Item' : `New item in ${active.name}`} onClose={() => setDialog(null)} size="lg">
          <CredentialForm credential={dialog.credential} team={{ id: active.id, key: teamKey }}
            onSuccess={async () => { setDialog(null); toast.success('Saved'); setItems(await loadTeamItems(active.id, teamKey)); }} />
        </Modal>
      )}

      {dialog?.kind === 'eraseItem' && active && teamKey && (
        <Modal title="Delete team item?" onClose={() => setDialog(null)} size="sm" tone="danger">
          <p className="text-white/60 text-sm mb-6">"{dialog.credential.title}" is deleted for everyone in {active.name}.</p>
          <button disabled={busy} onClick={() => run(async () => {
            const { error } = await supabase.from('credentials').delete().eq('id', dialog.credential.id);
            if (error) throw error;
            logActivity('Deleted Team Item', 'credential', dialog.credential.id);
            setItems(await loadTeamItems(active.id, teamKey));
          })} className="w-full py-3 rounded-xl bg-red-500 hover:bg-red-600 text-white text-xs uppercase tracking-widest font-display border-none cursor-pointer disabled:opacity-50">Delete</button>
        </Modal>
      )}

      {dialog?.kind === 'history' && teamKey && active && (
        <HistoryDialog credential={dialog.credential} encryptionKey={teamKey} canRestore={manager}
          onClose={() => setDialog(null)}
          onRestored={async () => { setDialog(null); setItems(await loadTeamItems(active.id, teamKey)); }} />
      )}
    </div>
  );
}
