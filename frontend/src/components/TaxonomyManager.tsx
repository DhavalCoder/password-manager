import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Briefcase, Folder, Pencil, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase, logActivity } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { NamedItem, TaxonomyTable, createNamed, deleteNamed, isMissingTable, loadNamed, updateNamed } from '../lib/taxonomy';
import { Modal } from './Modal';

const COPY = {
  categories: { singular: 'category', title: 'Categories', icon: Folder, param: 'category', blurb: 'Group items by what they are, e.g. Work, Social, Infrastructure.' },
  clients: { singular: 'client', title: 'Clients', icon: Briefcase, param: 'client', blurb: 'Keep each client\'s logins, keys and notes together.' },
} as const;

const inputClass = 'w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-indigo-500';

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
      <div className="mb-10 border-b border-white/10 pb-6 flex justify-between items-end flex-wrap gap-4">
        <div>
          <span className="text-white/50 tracking-[0.2em] text-[10px] uppercase font-display block">Organization</span>
          <h2 className="text-4xl font-serif bg-gradient-to-r from-blue-400 to-purple-400 text-transparent bg-clip-text m-0">{copy.title}</h2>
          <p className="text-white/50 text-sm mt-2 mb-0">{copy.blurb} Names are encrypted.</p>
        </div>
        {!missing && (
          <button onClick={() => openEditor(null)} className="bg-gradient-to-r from-purple-500 to-pink-500 border-none px-5 py-3 rounded-full text-xs font-display uppercase tracking-widest text-white flex items-center gap-2 cursor-pointer">
            <Plus size={14} /> New {copy.singular}
          </button>
        )}
      </div>

      {missing ? (
        <p className="p-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-200 text-sm">
          {copy.title} need the latest database update (migration 20261013000000).
        </p>
      ) : loading ? (
        <p className="text-white/40 font-serif italic">Decrypting...</p>
      ) : items.length === 0 ? (
        <div className="text-center py-16 border border-dashed border-white/15 rounded-3xl">
          <p className="text-white/50 font-serif text-xl mb-4">No {copy.title.toLowerCase()} yet.</p>
          <button onClick={() => openEditor(null)} className="border border-white/20 hover:border-white/60 px-4 py-2 rounded-full text-xs font-display uppercase tracking-widest bg-transparent text-white/70 cursor-pointer inline-flex items-center gap-2"><Plus size={12} /> Create one</button>
        </div>
      ) : (
        <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 list-none p-0 m-0">
          {items.map((item) => {
            const count = counts.get(item.id) || 0;
            return (
              <li key={item.id} className="p-5 border border-white/15 bg-white/5 hover:bg-white/10 rounded-3xl transition-colors flex items-start gap-3">
                <button onClick={() => navigate(`/?${copy.param}=${item.id}`)} className="flex items-start gap-4 flex-1 min-w-0 text-left bg-transparent border-none cursor-pointer p-0">
                  <span className="p-2.5 bg-indigo-500/20 rounded-2xl shrink-0"><Icon size={20} className="text-indigo-400" /></span>
                  <span className="min-w-0">
                    <span className="block font-serif text-xl text-white truncate">{item.name}</span>
                    <span className="text-white/40 text-xs">{count} item{count === 1 ? '' : 's'}</span>
                    {item.notes && <span className="block text-white/50 text-xs mt-1 line-clamp-2">{item.notes}</span>}
                  </span>
                </button>
                <button onClick={() => openEditor(item)} aria-label={`Edit ${item.name}`} className="text-white/40 hover:text-white bg-transparent border-none cursor-pointer p-2"><Pencil size={14} /></button>
                <button onClick={() => setDeleting(item)} aria-label={`Delete ${item.name}`} className="text-white/40 hover:text-red-400 bg-transparent border-none cursor-pointer p-2"><Trash2 size={14} /></button>
              </li>
            );
          })}
        </ul>
      )}

      {editing && (
        <Modal title={editing.item ? `Edit ${copy.singular}` : `New ${copy.singular}`} onClose={() => setEditing(null)} size="sm">
          <form onSubmit={save} className="space-y-4">
            <label className="block">
              <span className="text-xs text-white/70 block mb-1.5">Name</span>
              <input autoFocus required value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className={inputClass} />
            </label>
            {table === 'clients' && (
              <label className="block">
                <span className="text-xs text-white/70 block mb-1.5">Notes (optional)</span>
                <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} className={`${inputClass} resize-y`} placeholder="Contact, contract, anything useful" />
              </label>
            )}
            <button type="submit" disabled={busy || !name.trim()} className="w-full py-3 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white text-sm border-none cursor-pointer disabled:opacity-50">
              {busy ? 'Encrypting...' : 'Save'}
            </button>
          </form>
        </Modal>
      )}

      {deleting && (
        <Modal title={`Delete "${deleting.name}"?`} onClose={() => setDeleting(null)} size="sm" tone="danger">
          <p className="text-white/60 text-sm mb-6">
            The {copy.singular} is removed. Its {counts.get(deleting.id) || 0} item(s) stay in your vault without a {copy.singular}.
          </p>
          <div className="flex gap-3">
            <button onClick={() => setDeleting(null)} className="flex-1 px-4 py-3 bg-white/5 hover:bg-white/10 rounded-xl text-white text-xs uppercase tracking-widest font-display border-none cursor-pointer">Cancel</button>
            <button onClick={remove} disabled={busy} className="flex-1 px-4 py-3 bg-red-500 hover:bg-red-600 rounded-xl text-white text-xs uppercase tracking-widest font-display border-none cursor-pointer disabled:opacity-50">Delete</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
