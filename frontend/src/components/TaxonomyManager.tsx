import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Briefcase, Folder, Pencil, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase, logActivity } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { NamedItem, TaxonomyTable, createNamed, deleteNamed, isMissingTable, loadNamed, updateNamed } from '../lib/taxonomy';
import { Modal } from './Modal';
import { Button, EmptyState, Field, IconButton, Notice, PageHeader, Skeleton, TextArea, TextInput } from './ui';
import { iconAnim } from './ui/iconAnim';

const COPY = {
  categories: { singular: 'category', title: 'Categories', icon: Folder, param: 'category', blurb: 'Group items by what they are, e.g. Work, Social, Infrastructure.' },
  clients: { singular: 'client', title: 'Clients', icon: Briefcase, param: 'client', blurb: 'Keep each client\'s logins, keys and notes together.' },
} as const;


type Editing = { item: NamedItem | null } | null;

/** List / create / rename / delete encrypted categories or clients. */
export function TaxonomyManager({ table }: { table: TaxonomyTable }) {
  const { user, vaultKey } = useAuth();
  const navigate = useNavigate();
  const copy = COPY[table];
  const [items, setItems] = useState<NamedItem[]>([]);
  const [counts, setCounts] = useState<Map<string, number>>(new Map());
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
        supabase.from('credentials').select(column).eq('owner_id', user.id).is('vault_id', null).is('deleted_at', null).not(column, 'is', null),
      ]);
      if (error) throw error;
      const tally = new Map<string, number>();
      for (const row of (rows || []) as Record<string, string>[]) tally.set(row[column], (tally.get(row[column]) || 0) + 1);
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
          {items.map((item) => {
            const count = counts.get(item.id) || 0;
            return (
              <li key={item.id} className="group flex items-start gap-1 rounded-2xl border border-white/[0.08] bg-ink-750/70 p-2 transition-colors duration-200 hover:border-white/15 hover:bg-ink-750">
                <button onClick={() => navigate(`/?${copy.param}=${item.id}`)} className="flex min-w-0 flex-1 cursor-pointer items-start gap-3.5 rounded-xl p-3 text-left">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secure-400/10 text-secure-300">
                    <Icon size={18} aria-hidden="true" data-anim={iconAnim(Icon)} />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-semibold text-white">{item.name}</span>
                    <span className="text-xs text-slate-400">{count} item{count === 1 ? '' : 's'}</span>
                    {item.notes && <span className="mt-1 block text-xs text-slate-400 line-clamp-2">{item.notes}</span>}
                  </span>
                </button>
                <IconButton icon={Pencil} label={`Edit ${item.name}`} onClick={() => openEditor(item)} className="mt-2.5" />
                <IconButton icon={Trash2} label={`Delete ${item.name}`} tone="danger" onClick={() => setDeleting(item)} className="mt-2.5" />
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
            The {copy.singular} is removed. Its {counts.get(deleting.id) || 0} item{(counts.get(deleting.id) || 0) === 1 ? '' : 's'} stay in your vault without a {copy.singular}.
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
