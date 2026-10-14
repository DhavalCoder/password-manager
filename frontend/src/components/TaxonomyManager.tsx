import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Briefcase, Folder, FolderOpen, Pencil, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase, logActivity } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { NamedItem, TaxonomyTable, createNamed, deleteNamed, isMissingTable, loadNamed, updateNamed } from '../lib/taxonomy';
import { Modal } from './Modal';
import { Button, EmptyState, Field, IconButton, Notice, PageHeader, Skeleton, TextArea, TextInput } from './ui';
import { NONE, TypeCounts, describeCounts, emptyCounts } from '../lib/folders';
import type { CredentialType } from '../lib/vault';

const COPY = {
  categories: { singular: 'category', title: 'Categories', icon: Folder, param: 'category', none: 'Uncategorized', blurb: 'Group items by what they are, e.g. Work, Social, Infrastructure.' },
  clients: { singular: 'client', title: 'Clients', icon: Briefcase, param: 'client', none: 'No client', blurb: 'Each client is a folder: open it to see all of its logins, API keys, secret keys and notes.' },
} as const;


type Editing = { item: NamedItem | null } | null;

/** List / create / rename / delete encrypted categories or clients. */
export function TaxonomyManager({ table }: { table: TaxonomyTable }) {
  const { user, vaultKey } = useAuth();
  const navigate = useNavigate();
  const copy = COPY[table];
  const [items, setItems] = useState<NamedItem[]>([]);
  const [counts, setCounts] = useState<Map<string, TypeCounts>>(new Map());
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [editing, setEditing] = useState<Editing>(null);
  const [deleting, setDeleting] = useState<NamedItem | null>(null);
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!user || !vaultKey) return;
    try {
      const column = table === 'categories' ? 'category_id' : 'client_id';
      const [list, { data: rows, error }] = await Promise.all([
        loadNamed(table, user.id, vaultKey),
        supabase.from('credentials').select(`${column}, credential_type`).eq('owner_id', user.id).is('vault_id', null).is('deleted_at', null),
      ]);
      if (error) throw error;
      // Per folder, how many items of each type (items without one count under NONE).
      const tally = new Map<string, TypeCounts>();
      for (const row of (rows || []) as Record<string, string | null>[]) {
        const key = row[column] ?? NONE;
        const entry = tally.get(key) ?? emptyCounts();
        const type = (row.credential_type ?? 'password') as CredentialType;
        entry[type in entry ? type : 'password']++;
        tally.set(key, entry);
      }
      setItems(list);
      setCounts(tally);
    } catch (err) {
      if (isMissingTable(err as never)) setMissing(true);
      else toast.error((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [table, user, vaultKey]);

  useEffect(() => { load(); }, [load]);

  const openEditor = (item: NamedItem | null) => {
    setName(item?.name ?? '');
    setNotes(item?.notes ?? '');
    setEditing({ item });
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !vaultKey || !editing || !name.trim()) return;
    const clash = items.find((i) => i.name.toLowerCase() === name.trim().toLowerCase() && i.id !== editing.item?.id);
    if (clash) return toast.error(`A ${copy.singular} called "${clash.name}" already exists.`);
    setBusy(true);
    try {
      if (editing.item) {
        await updateNamed(table, editing.item.id, vaultKey, name, notes);
        logActivity(`Updated ${copy.singular}`, copy.singular, editing.item.id);
      } else {
        const id = await createNamed(table, user.id, vaultKey, name, notes);
        logActivity(`Created ${copy.singular}`, copy.singular, id);
      }
      setEditing(null);
      load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await deleteNamed(table, deleting.id);
      logActivity(`Deleted ${copy.singular}`, copy.singular, deleting.id);
      toast.success(`Deleted "${deleting.name}". Its items were kept.`);
      setDeleting(null);
      load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const Icon = copy.icon;

  return (
    <div className="w-full">
      <PageHeader
        eyebrow="Organize"
        title={copy.title}
        icon={Icon}
        description={`${copy.blurb} Names are encrypted.`}
        actions={!missing && <Button variant="primary" icon={Plus} onClick={() => openEditor(null)}>New {copy.singular}</Button>}
      />

      {missing ? (
        <Notice>{copy.title} need the latest database update (migration 20261013000000).</Notice>
      ) : loading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Decrypting">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24" />)}</div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Icon}
          title={`No ${copy.title.toLowerCase()} yet`}
          description={copy.blurb}
          action={<Button variant="primary" icon={Plus} onClick={() => openEditor(null)}>New {copy.singular}</Button>}
        />
      ) : (
        <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3">
          {[...items.map((item) => ({ item, id: item.id, name: item.name })), ...(counts.get(NONE) ? [{ item: null, id: NONE, name: copy.none }] : [])].map(({ item, id, name: folderName }) => {
            const typeCounts = counts.get(id) ?? emptyCounts();
            const total = Object.values(typeCounts).reduce((n, v) => n + v, 0);
            return (
              <li key={id} className={`group flex items-start gap-1 rounded-2xl border p-2 transition-colors duration-200 hover:border-white/15 hover:bg-ink-750 ${item ? 'border-white/[0.08] bg-ink-750/70' : 'border-dashed border-white/[0.12] bg-transparent'}`}>
                <button onClick={() => navigate(`/?${copy.param}=${id}`)} className="flex min-w-0 flex-1 cursor-pointer items-start gap-3.5 rounded-xl p-3 text-left">
                  <span className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${item ? 'bg-secure-400/10 text-secure-300' : 'bg-white/[0.05] text-slate-400'}`}>
                    <Folder size={20} aria-hidden="true" className="transition-opacity duration-200 group-hover:opacity-0" />
                    <FolderOpen size={20} aria-hidden="true" className="absolute opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
                  </span>
                  <span className="min-w-0">
                    <span className="flex items-baseline gap-2">
                      <span className="truncate text-[15px] font-semibold text-white">{folderName}</span>
                      <span className="shrink-0 font-mono text-xs text-slate-400">{total}</span>
                    </span>
                    <span className="mt-0.5 block text-xs text-slate-400">{describeCounts(typeCounts)}</span>
                    {item?.notes && <span className="mt-1 block text-xs text-slate-500 line-clamp-2">{item.notes}</span>}
                  </span>
                </button>
                {item && (
                  <>
                    <IconButton icon={Pencil} label={`Edit ${item.name}`} onClick={() => openEditor(item)} className="mt-2.5" />
                    <IconButton icon={Trash2} label={`Delete ${item.name}`} tone="danger" onClick={() => setDeleting(item)} className="mt-2.5" />
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {editing && (
        <Modal title={editing.item ? `Edit ${copy.singular}` : `New ${copy.singular}`} onClose={() => setEditing(null)} size="sm">
          <form onSubmit={save} className="space-y-5">
            <Field label="Name">
              {(props) => <TextInput {...props} autoFocus required value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />}
            </Field>
            {table === 'clients' && (
              <Field label="Notes (optional)">
                {(props) => <TextArea {...props} value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="Contact, contract, anything useful" />}
              </Field>
            )}
            <Button type="submit" variant="primary" loading={busy} disabled={!name.trim()} block>{busy ? 'Encrypting...' : 'Save'}</Button>
          </form>
        </Modal>
      )}

      {deleting && (
        <Modal title={`Delete "${deleting.name}"?`} onClose={() => setDeleting(null)} size="sm" tone="danger">
          <p className="m-0 mb-6 text-sm text-slate-300">
            The {copy.singular} is removed. Its items ({describeCounts(counts.get(deleting.id) ?? emptyCounts()).toLowerCase()}) stay in your vault without a {copy.singular}.
          </p>
          <div className="flex gap-3">
            <Button onClick={() => setDeleting(null)} block>Cancel</Button>
            <Button variant="danger" icon={Trash2} loading={busy} onClick={remove} block>Delete</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
