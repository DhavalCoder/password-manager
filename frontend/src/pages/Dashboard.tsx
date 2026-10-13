import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Briefcase, Download, FileText, Folder, Key, KeyRound, Plus, Search, Share2, Star, Trash2, Upload } from 'lucide-react';
import { supabase, logActivity } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { Credential, loadCredentials } from '../lib/vault';
import { CredentialForm } from '../components/CredentialForm';
import { Modal } from '../components/Modal';
import { CredentialCard } from '../components/vault/CredentialCard';
import { ShareDialog } from '../components/vault/ShareDialog';
import { ImportDialog } from '../components/vault/ImportDialog';
import { DeleteVaultDialog, ExportDialog } from '../components/vault/VaultDialogs';
import { HistoryDialog } from '../components/vault/HistoryDialog';
import { NamedItem, isMissingTable, loadNamed } from '../lib/taxonomy';

type ViewMode = 'all' | 'favorites' | 'trash';
type DialogState =
  | { kind: 'add' }
  | { kind: 'edit'; credential: Credential }
  | { kind: 'share'; credential: Credential }
  | { kind: 'history'; credential: Credential }
  | { kind: 'erase'; credential: Credential }
  | { kind: 'import' }
  | { kind: 'export' }
  | { kind: 'deleteVault' }
  | null;

const ITEMS_PER_PAGE = 12;
/** URL value for the "no category" filter. */
const NONE = 'none';

const pillButton = 'border border-white/20 hover:border-white/60 px-4 py-2 rounded-full text-xs font-display uppercase tracking-widest transition-all flex items-center gap-2 cursor-pointer bg-transparent text-white/60 hover:text-white';

export default function Dashboard() {
  const { user, vaultKey } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const filterCategory = searchParams.get('category');
  const filterClient = searchParams.get('client');

  const [credentials, setCredentials] = useState<Credential[]>([]);
  const [loading, setLoading] = useState(true);
  const [sharedWithMe, setSharedWithMe] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('all');
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [categoryList, setCategoryList] = useState<NamedItem[]>([]);
  const [clientList, setClientList] = useState<NamedItem[]>([]);
  const [taxonomyMissing, setTaxonomyMissing] = useState(false);

  const reload = useCallback(async () => {
    if (!user || !vaultKey) return;
    try {
      const [{ credentials: loaded, fromCache }, cats, clis] = await Promise.all([
        loadCredentials(user.id, vaultKey),
        loadNamed('categories', user.id, vaultKey).catch((err) => { if (isMissingTable(err)) { setTaxonomyMissing(true); return []; } throw err; }),
        loadNamed('clients', user.id, vaultKey).catch((err) => { if (isMissingTable(err)) return []; throw err; }),
      ]);
      setCredentials(loaded);
      setCategoryList(cats);
      setClientList(clis);
      if (fromCache) toast('You are offline: showing your last synced vault (read-only).', { icon: '✈️' });
    } catch (err) {
      toast.error((err as Error).message || 'Failed to load your vault');
    } finally {
      setLoading(false);
    }
    const { count } = await supabase
      .from('credential_shares')
      .select('id', { count: 'exact', head: true })
      .eq('recipient_id', user.id);
    setSharedWithMe(count ?? 0);
  }, [user, vaultKey]);

  useEffect(() => { reload(); }, [reload]);

  const updateCredential = async (id: string, patch: Record<string, unknown>, local: Partial<Credential>) => {
    const previous = credentials;
    setCredentials((list) => list.map((c) => (c.id === id ? { ...c, ...local } : c)));
    const { error } = await supabase.from('credentials').update(patch).eq('id', id);
    if (error) {
      setCredentials(previous);
      toast.error(`Couldn't save change: ${error.message}`);
      return false;
    }
    return true;
  };

  const toggleFavorite = (c: Credential) => updateCredential(c.id, { is_favorite: !c.isFavorite }, { isFavorite: !c.isFavorite });

  const moveToTrash = async (c: Credential) => {
    const now = new Date().toISOString();
    if (await updateCredential(c.id, { deleted_at: now }, { deletedAt: now })) {
      logActivity('Moved to Trash', 'credential', c.id);
      toast((t) => (
        <span className="flex items-center gap-3">
          Moved to Trash
          <button className="text-indigo-300 underline bg-transparent border-none cursor-pointer" onClick={() => { toast.dismiss(t.id); restore(c); }}>Undo</button>
        </span>
      ));
    }
  };

  const restore = async (c: Credential) => {
    if (await updateCredential(c.id, { deleted_at: null }, { deletedAt: null })) toast.success('Restored');
  };

  const erase = async (c: Credential) => {
    const { error } = await supabase.from('credentials').delete().eq('id', c.id);
    if (error) return toast.error(error.message || 'Failed to delete');
    setCredentials((list) => list.filter((x) => x.id !== c.id));
    logActivity('Erased Password', 'credential', c.id);
    toast.success('Permanently deleted');
    setDialog(null);
  };

  const emptyTrash = async () => {
    const trashed = credentials.filter((c) => c.deletedAt);
    if (!trashed.length || !confirm(`Permanently delete ${trashed.length} item(s) in Trash?`)) return;
    const { error } = await supabase.from('credentials').delete().in('id', trashed.map((c) => c.id));
    if (error) return toast.error(error.message);
    setCredentials((list) => list.filter((c) => !c.deletedAt));
    logActivity('Emptied Trash', 'vault', undefined, { count: trashed.length });
    toast.success('Trash emptied');
  };

  // --- derived data -------------------------------------------------------
  const active = useMemo(() => credentials.filter((c) => !c.deletedAt), [credentials]);
  const trashCount = credentials.length - active.length;

  const categoryName = useMemo(() => new Map(categoryList.map((c) => [c.id, c.name])), [categoryList]);
  const clientName = useMemo(() => new Map(clientList.map((c) => [c.id, c.name])), [clientList]);
  const labelFor = (c: Credential) =>
    [c.categoryId ? categoryName.get(c.categoryId) : null, c.clientId ? clientName.get(c.clientId) : null].filter(Boolean).join(' · ');

  // Category tiles: every category plus "Uncategorized", with active-item counts.
  const categoryTiles = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of active) counts.set(c.categoryId ?? NONE, (counts.get(c.categoryId ?? NONE) || 0) + 1);
    const tiles = categoryList.map((cat) => ({ id: cat.id, name: cat.name, count: counts.get(cat.id) || 0 }));
    if (counts.get(NONE)) tiles.push({ id: NONE, name: 'Uncategorized', count: counts.get(NONE)! });
    return tiles;
  }, [active, categoryList]);

  const stats = useMemo(() => ({
    total: active.length,
    notes: active.filter((c) => c.type === 'secure_note').length,
    keys: active.filter((c) => c.type === 'api_key' || c.type === 'key').length,
  }), [active]);

  const displayed = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return credentials
      .filter((c) => (viewMode === 'trash' ? !!c.deletedAt : !c.deletedAt))
      .filter((c) => viewMode !== 'favorites' || c.isFavorite)
      .filter((c) => !filterCategory || (c.categoryId ?? NONE) === filterCategory)
      .filter((c) => !filterClient || c.clientId === filterClient)
      .filter((c) => !q || [c.title, c.username, c.url, c.notes, categoryName.get(c.categoryId ?? '') ?? '', clientName.get(c.clientId ?? '') ?? '']
        .some((v) => v.toLowerCase().includes(q)))
      .sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite) || a.title.localeCompare(b.title));
  }, [credentials, viewMode, filterCategory, filterClient, searchQuery, categoryName, clientName]);

  const totalPages = Math.max(1, Math.ceil(displayed.length / ITEMS_PER_PAGE));
  const currentPage = Math.min(page, totalPages);
  const paged = displayed.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);

  const changeView = (mode: ViewMode) => { setViewMode(mode); setPage(1); };
  const openCategory = (id: string | null) => {
    setPage(1);
    setSearchParams(id ? { category: id } : {});
  };
  const filterTitle = filterCategory
    ? (filterCategory === NONE ? 'Uncategorized' : categoryName.get(filterCategory) ?? 'Category')
    : filterClient ? clientName.get(filterClient) ?? 'Client' : null;

  const showOverview = !filterCategory && !filterClient && viewMode === 'all' && !searchQuery;
  const closeDialog = () => setDialog(null);

  return (
    <div className="w-full">
      <header className="mb-8 border-b border-white/10 pb-6">
        <div className="flex justify-between items-end flex-wrap gap-4">
          <div>
            <span className="text-white/50 tracking-[0.2em] text-[10px] uppercase font-display block">Secure Repository</span>
            <div className="flex items-center gap-3">
              {filterTitle && (
                <button onClick={() => openCategory(null)} className="text-white/50 hover:text-white bg-transparent border-none cursor-pointer p-0" aria-label="Back to all items"><ArrowLeft size={18} /></button>
              )}
              <h2 className="text-4xl font-serif bg-gradient-to-r from-blue-400 to-purple-400 text-transparent bg-clip-text m-0">
                {filterTitle ?? 'Vault'}
              </h2>
              {filterClient && <Briefcase size={20} className="text-white/40" aria-label="Client" />}
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button onClick={() => setDialog({ kind: 'import' })} className={pillButton}><Upload size={12} /> Import</button>
            <button onClick={() => setDialog({ kind: 'export' })} className={pillButton}><Download size={12} /> Export</button>
            <button onClick={() => setDialog({ kind: 'add' })} className="bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-400 hover:to-pink-400 border-none px-6 py-3 rounded-full text-xs font-display uppercase tracking-widest transition-all text-white flex items-center gap-2 cursor-pointer shadow-lg">
              <Plus size={14} /> New Item
            </button>
          </div>
        </div>

        <div className="mt-6 flex flex-col md:flex-row gap-4 items-stretch md:items-center justify-between">
          <label className="relative w-full max-w-md">
            <Search size={14} className="absolute left-0 top-1/2 -translate-y-1/2 text-white/30" />
            <span className="sr-only">Search vault</span>
            <input
              type="search"
              placeholder="Search titles, usernames, URLs, notes..."
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
              className="w-full bg-transparent border-0 border-b border-white/20 pl-6 pr-0 py-2 text-white focus:outline-none focus:border-white transition-colors text-sm placeholder:text-white/30"
            />
          </label>
          <div className="flex bg-white/5 rounded-full p-1 border border-white/10 shrink-0 self-start" role="tablist">
            {([
              ['all', 'All', null],
              ['favorites', 'Favorites', <Star key="s" size={10} />],
              ['trash', `Trash${trashCount ? ` (${trashCount})` : ''}`, <Trash2 key="t" size={10} />],
            ] as const).map(([mode, label, icon]) => (
              <button
                key={mode}
                role="tab"
                aria-selected={viewMode === mode}
                onClick={() => changeView(mode)}
                className={`px-4 py-1.5 rounded-full text-xs font-display uppercase tracking-widest transition-colors border-none cursor-pointer flex items-center gap-1 ${viewMode === mode ? (mode === 'trash' ? 'bg-red-500/20 text-red-300' : 'bg-white/20 text-white') : 'bg-transparent text-white/50 hover:text-white/80'}`}
              >
                {icon}{label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {taxonomyMissing && (
        <p className="mb-6 p-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-200 text-sm">
          Categories, clients and history need the latest database update (migration 20261013000000). Items still work normally.
        </p>
      )}

      {showOverview && (
        <>
          <section className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-10" aria-label="Vault summary">
            {[
              { label: 'Items', value: stats.total, icon: Key, color: 'text-blue-400' },
              { label: 'API Keys & Tokens', value: stats.keys, icon: KeyRound, color: 'text-amber-400' },
              { label: 'Secure Notes', value: stats.notes, icon: FileText, color: 'text-purple-400' },
              { label: 'Shared with Me', value: sharedWithMe, icon: Share2, color: 'text-cyan-400', onClick: () => navigate('/inbox') },
            ].map((s) => (
              <button
                key={s.label}
                onClick={s.onClick}
                disabled={!s.onClick}
                className="text-left border border-white/15 p-5 bg-white/[0.07] rounded-3xl flex flex-col justify-between gap-3 enabled:hover:bg-white/[0.12] enabled:cursor-pointer disabled:cursor-default transition-colors"
              >
                <span className="flex justify-between items-start w-full">
                  <span className="text-white/60 text-[10px] uppercase tracking-[0.2em] font-display">{s.label}</span>
                  <s.icon size={18} className={s.color} />
                </span>
                <span className={`text-4xl font-serif font-bold ${s.color}`}>{s.value}</span>
              </button>
            ))}
          </section>

          {categoryTiles.length > 0 && (
            <section className="mb-10">
              <h3 className="text-white/40 font-display text-[10px] uppercase tracking-[0.2em] mb-4">Categories</h3>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {categoryTiles.map(({ id, name, count }) => (
                  <button
                    key={id}
                    onClick={() => openCategory(id)}
                    className="text-left p-5 border border-white/15 bg-white/5 hover:bg-white/10 rounded-3xl cursor-pointer transition-colors flex flex-col justify-between gap-4 min-h-[120px]"
                  >
                    <span className="flex justify-between items-start w-full">
                      <span className="p-2.5 bg-indigo-500/20 rounded-2xl"><Folder size={20} className="text-indigo-400" /></span>
                      <span className="text-white/40 text-xs font-mono">{count} item{count === 1 ? '' : 's'}</span>
                    </span>
                    <span className="font-serif text-xl font-bold text-white tracking-tight [overflow-wrap:anywhere]">{name}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {active.length > 0 && <h3 className="text-white/40 font-display text-[10px] uppercase tracking-[0.2em] mb-4">All Items</h3>}
        </>
      )}

      {viewMode === 'trash' && trashCount > 0 && (
        <div className="flex justify-between items-center mb-6 p-4 rounded-2xl border border-red-500/20 bg-red-500/5">
          <span className="text-white/60 text-sm">Items in Trash can be restored until you delete them.</span>
          <button onClick={emptyTrash} className="text-red-300 hover:text-red-200 text-xs uppercase tracking-widest font-display bg-transparent border-none cursor-pointer">Empty Trash</button>
        </div>
      )}

      {loading ? (
        <p className="text-white/40 font-serif italic text-xl">Decrypting your vault...</p>
      ) : displayed.length === 0 ? (
        <div className="text-center py-16 border border-dashed border-white/15 rounded-3xl">
          <p className="text-white/50 font-serif text-xl mb-4">
            {searchQuery
              ? `No items match "${searchQuery}".`
              : viewMode === 'trash'
                ? 'Trash is empty.'
                : viewMode === 'favorites'
                  ? 'No favorites yet. Star an item to pin it here.'
                  : filterTitle
                    ? `No items in "${filterTitle}".`
                    : 'Your vault is empty.'}
          </p>
          {viewMode === 'all' && !searchQuery && !filterTitle && (
            <div className="flex gap-3 justify-center">
              <button onClick={() => setDialog({ kind: 'add' })} className={pillButton}><Plus size={12} /> Add an item</button>
              <button onClick={() => setDialog({ kind: 'import' })} className={pillButton}><Upload size={12} /> Import a file</button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {paged.map((c) => (
            <CredentialCard
              key={c.id}
              credential={c}
              label={labelFor(c)}
              onEdit={() => setDialog({ kind: 'edit', credential: c })}
              onShare={() => setDialog({ kind: 'share', credential: c })}
              onHistory={() => setDialog({ kind: 'history', credential: c })}
              onToggleFavorite={() => toggleFavorite(c)}
              onTrash={() => moveToTrash(c)}
              onRestore={() => restore(c)}
              onErase={() => setDialog({ kind: 'erase', credential: c })}
            />
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <nav className="mt-10 pt-6 border-t border-white/10 flex items-center justify-center gap-6" aria-label="Pagination">
          <button onClick={() => setPage(currentPage - 1)} disabled={currentPage === 1} className={`${pillButton} disabled:opacity-30 disabled:cursor-not-allowed`}>Previous</button>
          <span className="text-white/40 font-display text-xs tracking-widest uppercase">Page {currentPage} of {totalPages}</span>
          <button onClick={() => setPage(currentPage + 1)} disabled={currentPage === totalPages} className={`${pillButton} disabled:opacity-30 disabled:cursor-not-allowed`}>Next</button>
        </nav>
      )}

      <div className="mt-16 pt-6 border-t border-white/5 flex justify-end">
        <button onClick={() => setDialog({ kind: 'deleteVault' })} className="text-red-400/60 hover:text-red-400 text-[10px] uppercase tracking-widest font-display bg-transparent border-none cursor-pointer flex items-center gap-2">
          <Trash2 size={12} /> Delete entire vault
        </button>
      </div>

      {(dialog?.kind === 'add' || dialog?.kind === 'edit') && (
        <Modal title={dialog.kind === 'edit' ? 'Edit Item' : 'New Item'} onClose={closeDialog} size="lg">
          <CredentialForm
            credential={dialog.kind === 'edit' ? dialog.credential : null}
            categories={categoryList}
            clients={clientList}
            onSuccess={() => { closeDialog(); reload(); toast.success('Saved'); }}
          />
        </Modal>
      )}
      {dialog?.kind === 'share' && <ShareDialog credential={dialog.credential} onClose={closeDialog} />}
      {dialog?.kind === 'history' && vaultKey && (
        <HistoryDialog credential={dialog.credential} encryptionKey={vaultKey} canRestore onClose={closeDialog} onRestored={() => { closeDialog(); reload(); }} />
      )}
      {dialog?.kind === 'erase' && (
        <Modal title="Delete forever?" onClose={closeDialog} size="sm" tone="danger">
          <p className="text-white/60 text-sm mb-6">"{dialog.credential.title}" will be permanently deleted. This cannot be undone.</p>
          <div className="flex gap-3">
            <button onClick={closeDialog} className="flex-1 px-4 py-3 bg-white/5 hover:bg-white/10 rounded-xl text-white text-xs uppercase tracking-widest font-display border-none cursor-pointer">Cancel</button>
            <button onClick={() => erase(dialog.credential)} className="flex-1 px-4 py-3 bg-red-500 hover:bg-red-600 rounded-xl text-white text-xs uppercase tracking-widest font-display border-none cursor-pointer">Delete</button>
          </div>
        </Modal>
      )}
      {dialog?.kind === 'import' && <ImportDialog onClose={closeDialog} onImported={() => { closeDialog(); reload(); }} />}
      {dialog?.kind === 'export' && <ExportDialog
          credentials={credentials}
          labels={(c) => ({ category: categoryName.get(c.categoryId ?? '') ?? '', client: clientName.get(c.clientId ?? '') ?? '' })}
          onClose={closeDialog}
        />}
      {dialog?.kind === 'deleteVault' && <DeleteVaultDialog onClose={closeDialog} onDeleted={() => { closeDialog(); setCredentials([]); }} />}
    </div>
  );
}
