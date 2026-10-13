import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Folder, Pencil } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase, logActivity } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { Modal } from '../components/Modal';

export default function Categories() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [categories, setCategories] = useState<[string, number][]>([]);
  const [loading, setLoading] = useState(true);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [newName, setNewName] = useState('');

  const load = useCallback(async () => {
    if (!user) return;
    const { data, error } = await supabase
      .from('credentials')
      .select('category')
      .eq('owner_id', user.id)
      .is('deleted_at', null);
    if (error) toast.error('Failed to load categories');
    const counts = new Map<string, number>();
    for (const row of data || []) if (row.category) counts.set(row.category, (counts.get(row.category) || 0) + 1);
    setCategories([...counts.entries()].sort(([a], [b]) => a.localeCompare(b)));
    setLoading(false);
  }, [user]);

  useEffect(() => { load(); }, [load]);

  const rename = async () => {
    const target = newName.trim();
    if (!user || !renaming || !target || target === renaming) return setRenaming(null);
    const { error } = await supabase.from('credentials').update({ category: target }).eq('owner_id', user.id).eq('category', renaming);
    if (error) return toast.error(error.message);
    logActivity('Renamed Category', 'category');
    toast.success(`Renamed to "${target}"`);
    setRenaming(null);
    load();
  };

  return (
    <div className="w-full">
      <div className="mb-10 border-b border-white/10 pb-6">
        <span className="text-white/50 tracking-[0.2em] text-[10px] uppercase font-display block">Organization</span>
        <h2 className="text-4xl font-serif bg-gradient-to-r from-blue-400 to-purple-400 text-transparent bg-clip-text m-0">Categories</h2>
        <p className="text-white/50 text-sm mt-2">Set an item's category when you add or edit it. Categories with items appear here.</p>
      </div>

      {loading ? (
        <p className="text-white/40 font-serif italic">Loading...</p>
      ) : categories.length === 0 ? (
        <p className="text-white/40 font-serif italic text-xl">No categories yet.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {categories.map(([name, count]) => (
            <div key={name} className="p-5 border border-white/15 bg-white/5 hover:bg-white/10 rounded-3xl transition-colors flex items-center gap-4">
              <button onClick={() => navigate(`/?category=${encodeURIComponent(name)}`)} className="flex items-center gap-4 flex-1 min-w-0 text-left bg-transparent border-none cursor-pointer p-0">
                <span className="p-2.5 bg-indigo-500/20 rounded-2xl"><Folder size={20} className="text-indigo-400" /></span>
                <span className="min-w-0">
                  <span className="block font-serif text-xl text-white truncate">{name}</span>
                  <span className="text-white/40 text-xs">{count} item{count === 1 ? '' : 's'}</span>
                </span>
              </button>
              <button onClick={() => { setRenaming(name); setNewName(name); }} aria-label={`Rename ${name}`} className="text-white/40 hover:text-white bg-transparent border-none cursor-pointer p-2"><Pencil size={14} /></button>
            </div>
          ))}
        </div>
      )}

      {renaming && (
        <Modal title="Rename Category" onClose={() => setRenaming(null)} size="sm">
          <form onSubmit={(e) => { e.preventDefault(); rename(); }} className="space-y-4">
            <input autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={80} className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-indigo-500" />
            <button type="submit" className="w-full py-3 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white text-sm border-none cursor-pointer">Rename</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
