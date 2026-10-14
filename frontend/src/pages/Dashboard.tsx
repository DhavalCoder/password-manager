import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Boxes, Briefcase, Download, FileText, Folder, FolderOpen, Key, KeyRound, Layers, LockKeyhole, Plus, Search, Share2, Star, Trash2, Upload, type LucideIcon } from 'lucide-react';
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
import { ShareFolderDialog } from '../components/vault/ShareFolderDialog';
import { Button, EmptyState, PageHeader, Skeleton, inputBase } from '../components/ui';
import { NamedItem, isMissingTable, loadNamed } from '../lib/taxonomy';
import { NONE, TYPE_GROUPS, describeCounts, emptyCounts, groupByService } from '../lib/folders';
import type { CredentialType } from '../lib/vault';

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
  | { kind: 'shareFolder' }
  | null;

const ITEMS_PER_PAGE = 12;

const GROUP_ICONS: Record<CredentialType, LucideIcon> = {
  password: KeyRound,
  api_key: Key,
  key: LockKeyhole,
  secure_note: FileText,
};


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
          <button className="text-secure-300 underline bg-transparent border-none cursor-pointer" onClick={() => { toast.dismiss(t.id); restore(c); }}>Undo</button>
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

  // Client folders: every client plus "No client", with active-item counts.
  const clientTiles = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of active) counts.set(c.clientId ?? NONE, (counts.get(c.clientId ?? NONE) || 0) + 1);
    const tiles = clientList.map((cl) => ({ id: cl.id, name: cl.name, count: counts.get(cl.id) || 0 }));
    if (tiles.length && counts.get(NONE)) tiles.push({ id: NONE, name: 'No client', count: counts.get(NONE)! });
    return tiles;
  }, [active, clientList]);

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
      .filter((c) => !filterClient || (c.clientId ?? NONE) === filterClient)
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
    : filterClient ? (filterClient === NONE ? 'No client' : clientName.get(filterClient) ?? 'Client') : null;

  // Folder view: a client or category opened from its folder card. Items are
  // shown grouped by type instead of one paged grid.
  const inFolder = !!(filterClient || filterCategory) && viewMode !== 'trash';
  const folderNotes = filterClient ? clientList.find((c) => c.id === filterClient)?.notes : categoryList.find((c) => c.id === filterCategory)?.notes;
  const folderCounts = useMemo(() => {
    const counts = emptyCounts();
    for (const c of displayed) counts[c.type in counts ? c.type : 'password']++;
    return counts;
  }, [displayed]);
  type GroupBy = 'folder' | 'type' | 'service';
  const [groupBy, setGroupBy] = useState<GroupBy>(() => {
    try {
      const saved = localStorage.getItem('vg-folder-group');
      return saved === 'type' || saved === 'service' ? saved : 'folder';
    } catch { return 'folder'; }
  });
  const changeGroupBy = (g: GroupBy) => {
    setGroupBy(g);
    try { localStorage.setItem('vg-folder-group', g); } catch { /* private mode */ }
  };
  const countsOf = (items: Credential[]) => {
    const counts = emptyCounts();
    for (const c of items) counts[c.type in counts ? c.type : 'password']++;
    return counts;
  };
  // Folder sections: like the sheet (a client's categories, each split into
  // company collections), by type (Passwords, API keys…) or by service (Razorpay, AWS…).
  const sections = useMemo((): { id: string; label: string; icon: LucideIcon; detail: string; items: Credential[]; collections?: ReturnType<typeof groupByService<Credential>> }[] => {
    if (!inFolder) return [];
    if (groupBy === 'folder') {
      const byFolder = new Map<string, Credential[]>();
      for (const c of displayed) {
        const name = filterClient
          ? (c.categoryId ? categoryName.get(c.categoryId) ?? 'Uncategorized' : 'Uncategorized')
          : (c.clientId ? clientName.get(c.clientId) ?? 'No client' : 'No client');
        byFolder.set(name, [...(byFolder.get(name) ?? []), c]);
      }
      const last = filterClient ? 'Uncategorized' : 'No client';
      return [...byFolder.entries()]
        .sort(([a, x], [b, y]) => Number(a === last) - Number(b === last) || y.length - x.length || a.localeCompare(b))
        .map(([name, items]) => ({
          id: `folder-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
          label: name,
          icon: (filterClient ? Folder : Briefcase) as LucideIcon,
          detail: describeCounts(countsOf(items)),
          items,
          collections: groupByService(items),
        }));
    }
    if (groupBy === 'service') {
      return groupByService(displayed).map((g) => ({
        id: `svc-${g.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        label: g.name,
        icon: (g.name === 'Other' ? Layers : Boxes) as LucideIcon,
        detail: [g.group, describeCounts(countsOf(g.items))].filter(Boolean).join(' · '),
        items: g.items,
      }));
    }
    return TYPE_GROUPS.filter((g) => folderCounts[g.type]).map((g) => ({
      id: `type-${g.type}`,
      label: g.label,
      icon: GROUP_ICONS[g.type],
      detail: '',
      items: displayed.filter((c) => (c.type in folderCounts ? c.type : 'password') === g.type),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inFolder, groupBy, displayed, folderCounts, filterClient, categoryName, clientName]);
  const renderFolderCard = (c: Credential, label: string) => (
    <CredentialCard
      key={c.id}
      credential={c}
      label={label}
      onEdit={() => setDialog({ kind: 'edit', credential: c })}
      onShare={() => setDialog({ kind: 'share', credential: c })}
      onHistory={() => setDialog({ kind: 'history', credential: c })}
      onToggleFavorite={() => toggleFavorite(c)}
      onTrash={() => moveToTrash(c)}
      onRestore={() => restore(c)}
      onErase={() => setDialog({ kind: 'erase', credential: c })}
    />
  );
  const newItemDefaults = {
    clientId: filterClient && filterClient !== NONE ? filterClient : undefined,
    categoryId: filterCategory && filterCategory !== NONE ? filterCategory : undefined,
  };

  const showOverview = !filterCategory && !filterClient && viewMode === 'all' && !searchQuery;
  const closeDialog = () => setDialog(null);

  return (
    <div className="w-full">
      {filterTitle && (
        <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-1.5 text-sm text-slate-400">
          <button onClick={() => navigate(filterClient ? '/clients' : '/categories')} className="group inline-flex items-center gap-1.5 hover:text-white cursor-pointer">
            <ArrowLeft size={16} aria-hidden="true" data-anim="nudge" /> {filterClient ? 'Clients' : 'Categories'}
          </button>
          <span aria-hidden="true">/</span>
          <span className="truncate text-slate-300">{filterTitle}</span>
        </nav>
      )}
      <PageHeader
        eyebrow={filterClient ? 'Client folder' : filterCategory ? 'Category folder' : 'Your vault'}
        title={filterTitle ?? 'All items'}
        icon={filterClient ? Briefcase : filterCategory ? FolderOpen : undefined}
        description={inFolder ? (folderNotes || describeCounts(folderCounts)) : undefined}
        actions={
          <>
            {inFolder && displayed.length > 0 && <Button icon={Share2} onClick={() => setDialog({ kind: 'shareFolder' })}>Share folder</Button>}
            <Button icon={Upload} onClick={() => setDialog({ kind: 'import' })}>Import</Button>
            <Button icon={Download} onClick={() => setDialog({ kind: 'export' })}>Export</Button>
            <Button variant="primary" icon={Plus} onClick={() => setDialog({ kind: 'add' })}>New item</Button>
          </>
        }
      />

      <div className="mb-8 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <label className="relative block w-full md:max-w-md">
          <span className="sr-only">Search vault</span>
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            placeholder="Search titles, usernames, URLs, notes, clients..."
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
            className={`${inputBase} pl-10`}
          />
        </label>
        <div className="flex shrink-0 self-start rounded-xl border border-white/10 bg-ink-950/40 p-1" role="tablist" aria-label="Filter items">
          {([
            ['all', 'All', null],
            ['favorites', 'Favorites', <Star key="s" size={14} aria-hidden="true" />],
            ['trash', `Trash${trashCount ? ` (${trashCount})` : ''}`, <Trash2 key="t" size={14} aria-hidden="true" />],
          ] as const).map(([mode, label, icon]) => (
            <button
              key={mode}
              role="tab"
              aria-selected={viewMode === mode}
              onClick={() => changeView(mode)}
              className={`flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-sm font-medium transition-colors duration-150 cursor-pointer ${viewMode === mode ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-white'}`}
            >
              {icon}{label}
            </button>
          ))}
        </div>
      </div>

      {taxonomyMissing && (
        <p className="mb-6 p-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-200 text-sm">
          Categories, clients and history need the latest database update (migration 20261013000000). Items still work normally.
        </p>
      )}

      {showOverview && (
        <>
          <section className="mb-10 grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Vault summary">
            {[
              { label: 'Items', value: stats.total, icon: Key },
              { label: 'API keys & tokens', value: stats.keys, icon: KeyRound },
              { label: 'Secure notes', value: stats.notes, icon: FileText },
              { label: 'Shared with me', value: sharedWithMe, icon: Share2, onClick: () => navigate('/inbox') },
            ].map((s) => (
              <button
                key={s.label}
                onClick={s.onClick}
                disabled={!s.onClick}
                className="flex flex-col gap-3 rounded-2xl border border-white/[0.08] bg-ink-750/70 p-5 text-left transition-colors duration-200 enabled:cursor-pointer enabled:hover:border-white/20 disabled:cursor-default"
              >
                <span className="flex w-full items-center justify-between">
                  <span className="text-sm text-slate-400">{s.label}</span>
                  <s.icon size={18} className="text-secure-300" aria-hidden="true" />
                </span>
                <span className="text-3xl font-bold tabular-nums text-white">{s.value}</span>
              </button>
            ))}
          </section>

          {clientTiles.length > 0 && (
            <section className="mb-10">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="m-0 text-sm font-semibold text-slate-300">Clients</h2>
                <button onClick={() => navigate('/clients')} className="text-xs text-slate-400 hover:text-white cursor-pointer">Manage clients</button>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {clientTiles.map(({ id, name, count }) => (
                  <button
                    key={id}
                    onClick={() => { setPage(1); setSearchParams({ client: id }); }}
                    className="group flex min-h-[112px] flex-col justify-between gap-4 rounded-2xl border border-white/[0.08] bg-ink-750/50 p-4 text-left transition-colors duration-200 hover:border-white/20 hover:bg-ink-750 cursor-pointer"
                  >
                    <span className="flex justify-between items-start w-full">
                      <span className="relative flex h-9 w-9 items-center justify-center rounded-lg bg-secure-400/10 text-secure-300">
                        <Folder size={18} aria-hidden="true" className="transition-opacity duration-200 group-hover:opacity-0" />
                        <FolderOpen size={18} aria-hidden="true" className="absolute opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
                      </span>
                      <span className="text-slate-400 text-xs font-mono">{count} item{count === 1 ? '' : 's'}</span>
                    </span>
                    <span className="text-base font-semibold text-white [overflow-wrap:anywhere]">{name}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {categoryTiles.length > 0 && (
            <section className="mb-10">
              <h2 className="m-0 mb-3 text-sm font-semibold text-slate-300">Categories</h2>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {categoryTiles.map(({ id, name, count }) => (
                  <button
                    key={id}
                    onClick={() => openCategory(id)}
                    className="flex min-h-[112px] flex-col justify-between gap-4 rounded-2xl border border-white/[0.08] bg-ink-750/50 p-4 text-left transition-colors duration-200 hover:border-white/20 hover:bg-ink-750 cursor-pointer"
                  >
                    <span className="flex justify-between items-start w-full">
                      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-secure-400/10"><Folder size={18} className="text-secure-300" aria-hidden="true" /></span>
                      <span className="text-slate-400 text-xs font-mono">{count} item{count === 1 ? '' : 's'}</span>
                    </span>
                    <span className="text-base font-semibold text-white [overflow-wrap:anywhere]">{name}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {active.length > 0 && <h2 className="m-0 mb-3 text-sm font-semibold text-slate-300">All items</h2>}
        </>
      )}

      {viewMode === 'trash' && trashCount > 0 && (
        <div className="flex justify-between items-center mb-6 p-4 rounded-2xl border border-red-500/20 bg-red-500/5">
          <span className="text-slate-300 text-sm">Items in Trash can be restored until you delete them.</span>
          <Button size="sm" variant="ghost" className="!text-red-300 hover:!bg-red-500/10" onClick={emptyTrash}>Empty trash</Button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Decrypting your vault">
          {[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-52" />)}
        </div>
      ) : displayed.length === 0 ? (
        <EmptyState
          icon={searchQuery ? Search : viewMode === 'trash' ? Trash2 : viewMode === 'favorites' ? Star : KeyRound}
          title={searchQuery
            ? `No items match "${searchQuery}"`
            : viewMode === 'trash'
              ? 'Trash is empty'
              : viewMode === 'favorites'
                ? 'No favorites yet'
                : filterTitle
                  ? `No items in "${filterTitle}"`
                  : 'Your vault is empty'}
          description={viewMode === 'favorites' ? 'Star an item to pin it here.' : !searchQuery && viewMode === 'all' && !filterTitle ? 'Add your first login, or import a spreadsheet from another password manager.' : undefined}
          action={viewMode === 'all' && !searchQuery && !filterTitle && (
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="primary" icon={Plus} onClick={() => setDialog({ kind: 'add' })}>Add an item</Button>
              <Button icon={Upload} onClick={() => setDialog({ kind: 'import' })}>Import a file</Button>
            </div>
          )}
        />
      ) : inFolder ? (
        <>
          <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <nav aria-label="Sections in this folder" className="flex flex-wrap gap-2">
              {sections.map((sec) => (
                <a key={sec.id} href={`#${sec.id}`} className="group inline-flex h-9 items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3.5 text-sm text-slate-200 no-underline hover:border-white/20 hover:bg-white/[0.06]">
                  <sec.icon size={14} className="text-secure-300" aria-hidden="true" data-anim="pop" />
                  {sec.label}
                  <span className="font-mono text-xs text-slate-400">{sec.items.length}</span>
                </a>
              ))}
            </nav>
            <div className="flex shrink-0 self-start rounded-xl border border-white/10 bg-ink-950/40 p-1" role="tablist" aria-label="Group items by">
              {([['folder', filterClient ? 'By category' : 'By client'], ['type', 'By type'], ['service', 'By service']] as const).map(([g, label]) => (
                <button key={g} role="tab" aria-selected={groupBy === g} onClick={() => changeGroupBy(g)}
                  className={`h-8 rounded-lg px-3 text-sm font-medium transition-colors duration-150 cursor-pointer ${groupBy === g ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-white'}`}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-12">
            {sections.map((sec) => (
              <section key={sec.id} id={sec.id} aria-labelledby={`${sec.id}-title`} className="scroll-mt-24">
                <h2 id={`${sec.id}-title`} className="m-0 mb-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-base font-semibold text-white">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-secure-400/10 text-secure-300"><sec.icon size={16} aria-hidden="true" /></span>
                  {sec.label}
                  <span className="font-mono text-xs font-normal text-slate-400">{sec.items.length}</span>
                  {sec.detail && <span className="w-full pl-[42px] text-xs font-normal text-slate-400 sm:w-auto sm:pl-1">{sec.detail}</span>}
                </h2>
                {sec.collections ? (
                  <div className="space-y-6 border-l border-white/10 pl-4 sm:ml-4">
                    {sec.collections.map((col) => (
                      <div key={col.name}>
                        <h3 className="m-0 mb-3 flex items-center gap-2 text-sm font-medium text-slate-200">
                          <Boxes size={14} className="text-secure-300" aria-hidden="true" />
                          {col.name}
                          <span className="font-mono text-xs font-normal text-slate-400">{col.items.length}</span>
                        </h3>
                        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                          {col.items.map((c) => renderFolderCard(c, ''))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                    {sec.items.map((c) => renderFolderCard(c, filterClient ? (c.categoryId ? categoryName.get(c.categoryId) ?? '' : '') : (c.clientId ? clientName.get(c.clientId) ?? '' : '')))}
                  </div>
                )}
              </section>
            ))}
          </div>
        </>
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

      {!inFolder && totalPages > 1 && (
        <nav className="mt-10 pt-6 border-t border-white/10 flex items-center justify-center gap-6" aria-label="Pagination">
          <Button size="sm" onClick={() => setPage(currentPage - 1)} disabled={currentPage === 1}>Previous</Button>
          <span className="text-sm text-slate-400 tabular-nums">Page {currentPage} of {totalPages}</span>
          <Button size="sm" onClick={() => setPage(currentPage + 1)} disabled={currentPage === totalPages}>Next</Button>
        </nav>
      )}

      <div className="mt-16 pt-6 border-t border-white/5 flex justify-end">
        <button onClick={() => setDialog({ kind: 'deleteVault' })} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium text-red-300 hover:bg-red-500/10 cursor-pointer">
          <Trash2 size={12} /> Delete entire vault
        </button>
      </div>

      {(dialog?.kind === 'add' || dialog?.kind === 'edit') && (
        <Modal title={dialog.kind === 'edit' ? 'Edit Item' : 'New Item'} onClose={closeDialog} size="lg">
          <CredentialForm
            credential={dialog.kind === 'edit' ? dialog.credential : null}
            categories={categoryList}
            clients={clientList}
            defaults={dialog.kind === 'add' ? newItemDefaults : undefined}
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
          <p className="text-slate-300 text-sm mb-6">"{dialog.credential.title}" will be permanently deleted. This cannot be undone.</p>
          <div className="flex gap-3">
            <button onClick={closeDialog} className="flex-1 px-4 py-3 bg-white/5 hover:bg-white/10 rounded-xl text-white text-sm font-semibold border-none cursor-pointer">Cancel</button>
            <button onClick={() => erase(dialog.credential)} className="flex-1 px-4 py-3 bg-red-500 hover:bg-red-600 rounded-xl text-white text-sm font-semibold border-none cursor-pointer">Delete</button>
          </div>
        </Modal>
      )}
      {dialog?.kind === 'import' && <ImportDialog onClose={closeDialog} onImported={() => { closeDialog(); reload(); }} />}
      {dialog?.kind === 'shareFolder' && filterTitle && (
        <ShareFolderDialog
          folderName={filterTitle}
          // The whole folder, not just what the search box shows.
          items={credentials.filter((c) => !c.deletedAt
            && (!filterCategory || (c.categoryId ?? NONE) === filterCategory)
            && (!filterClient || (c.clientId ?? NONE) === filterClient))}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'export' && <ExportDialog
          credentials={credentials}
          labels={(c) => ({ category: categoryName.get(c.categoryId ?? '') ?? '', client: clientName.get(c.clientId ?? '') ?? '' })}
          onClose={closeDialog}
        />}
      {dialog?.kind === 'deleteVault' && <DeleteVaultDialog onClose={closeDialog} onDeleted={() => { closeDialog(); setCredentials([]); }} />}
    </div>
  );
}
