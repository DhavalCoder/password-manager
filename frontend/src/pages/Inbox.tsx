import { useCallback, useEffect, useMemo, useState } from 'react';
import { Folder, FolderDown, Inbox as InboxIcon, Save, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase, logActivity } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { decryptWithPrivateKey, decryptItemDataV2 } from '../lib/crypto';
import { Credential, CredentialType, encryptCredentialFields } from '../lib/vault';
import { CredentialCard } from '../components/vault/CredentialCard';
import { ensureNamed, loadNamed, NamedItem } from '../lib/taxonomy';
import { Modal } from '../components/Modal';
import { Button, EmptyState, Field, IconButton, Notice, PageHeader, Skeleton, TextInput } from '../components/ui';

interface Share {
  id: string;
  senderEmail: string;
  folderName?: string;
  credential: Credential;
}

/** Shared share-payload JSON → in-memory credential shape + folder metadata. */
function fromSharePayload(id: string, createdAt: string, data: Record<string, unknown>): { credential: Credential; folderName?: string } {
  const str = (k: string) => (typeof data[k] === 'string' ? (data[k] as string) : '');
  const apiKey = str('api_key');
  const secretKey = str('secret_key');
  const password = str('password');
  const folderName = str('folder_name');
  const type: CredentialType = apiKey ? 'api_key' : secretKey && !password ? 'key' : !password && !str('username') && str('notes') ? 'secure_note' : 'password';
  return {
    folderName: folderName || undefined,
    credential: {
      id,
      type,
      createdAt,
      title: str('title') || 'Shared item',
      username: str('username'),
      password,
      apiKey,
      secretKey,
      phone: str('phone'),
      url: str('url'),
      notes: str('notes'),
      totpSecret: str('totp_secret'),
      categoryId: null,
      clientId: null,
      vaultId: null,
      isFavorite: false,
      deletedAt: null,
      updatedAt: null,
    },
  };
}

/** Modal dialog allowing bulk-saving shared items into a vault folder/category. */
function SaveToVaultDialog({
  items,
  defaultFolder,
  onClose,
  onSaved,
}: {
  items: Share[];
  defaultFolder?: string;
  onClose: () => void;
  onSaved: (savedIds: string[]) => void;
}) {
  const { user, vaultKey } = useAuth();
  const [folderName, setFolderName] = useState(defaultFolder || 'Shared with me');
  const [clientName, setClientName] = useState('');
  const [removeFromInbox, setRemoveFromInbox] = useState(true);
  const [categories, setCategories] = useState<NamedItem[]>([]);
  const [clients, setClients] = useState<NamedItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user || !vaultKey) return;
    loadNamed('categories', user.id, vaultKey).then(setCategories).catch(() => undefined);
    loadNamed('clients', user.id, vaultKey).then(setClients).catch(() => undefined);
  }, [user, vaultKey]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !vaultKey) return;
    setSaving(true);
    setError('');
    setProgress('Preparing folder...');

    try {
      const targetFolder = folderName.trim() || 'Shared with me';
      const categoryId = await ensureNamed('categories', user.id, vaultKey, targetFolder, [...categories]);
      const clientId = clientName.trim()
        ? await ensureNamed('clients', user.id, vaultKey, clientName.trim(), [...clients])
        : null;

      const rows = [];
      for (let i = 0; i < items.length; i++) {
        setProgress(`Encrypting item ${i + 1} of ${items.length}...`);
        const c = items[i].credential;
        const encrypted = await encryptCredentialFields(c, vaultKey);
        rows.push({
          ...encrypted,
          owner_id: user.id,
          credential_type: c.type,
          category_id: categoryId,
          client_id: clientId,
        });
      }

      setProgress('Saving to your vault...');
      const { error: insertError } = await supabase.from('credentials').insert(rows);
      if (insertError) throw insertError;

      const itemIds = items.map((s) => s.id);
      if (removeFromInbox) {
        setProgress('Cleaning up inbox...');
        const { error: deleteError } = await supabase.from('credential_shares').delete().in('id', itemIds);
        if (deleteError) console.error('Failed to remove shares from inbox', deleteError);
      }

      logActivity('Saved Shared Folder', 'credential', undefined, { count: items.length, folder: targetFolder });
      toast.success(`Saved ${items.length} item${items.length === 1 ? '' : 's'} to "${targetFolder}"!`);
      onSaved(itemIds);
      onClose();
    } catch (err) {
      setError((err as Error).message || 'Failed to save items to vault');
    } finally {
      setSaving(false);
      setProgress('');
    }
  };

  return (
    <Modal
      title={items.length === 1 ? 'Save item to vault' : 'Save full folder to vault'}
      description={`Saving ${items.length} item${items.length === 1 ? '' : 's'} to your personal vault.`}
      onClose={saving ? () => undefined : onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && <Notice tone="red">{error}</Notice>}

        <Field
          label="Category / Folder name"
          hint="Items will be organized under this category in your vault. Type a new name or pick an existing one."
        >
          {(props) => (
            <>
              <TextInput
                {...props}
                list="inbox-categories-datalist"
                required
                value={folderName}
                onChange={(e) => setFolderName(e.target.value)}
                placeholder="e.g. Acme Corp, Marketing, Shared with me"
                disabled={saving}
              />
              <datalist id="inbox-categories-datalist">
                {categories.map((c) => (
                  <option key={c.id} value={c.name} />
                ))}
              </datalist>
            </>
          )}
        </Field>

        <Field
          label="Client (optional)"
          hint="Optionally link these items to a client in your vault."
        >
          {(props) => (
            <>
              <TextInput
                {...props}
                list="inbox-clients-datalist"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="e.g. Acme Industries (optional)"
                disabled={saving}
              />
              <datalist id="inbox-clients-datalist">
                {clients.map((c) => (
                  <option key={c.id} value={c.name} />
                ))}
              </datalist>
            </>
          )}
        </Field>

        <div className="rounded-xl border border-white/10 bg-ink-950/40 p-4">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={removeFromInbox}
              onChange={(e) => setRemoveFromInbox(e.target.checked)}
              disabled={saving}
              className="mt-0.5 h-4 w-4 rounded border-white/20 bg-ink-900 text-secure-400 focus:ring-secure-400/30 cursor-pointer"
            />
            <div>
              <span className="block text-sm font-medium text-white">Remove from Inbox after saving</span>
              <span className="block text-xs text-slate-400 mt-0.5">Recommended. Keeps your inbox clean once items are copied to your vault.</span>
            </div>
          </label>
        </div>

        {progress && (
          <p className="m-0 text-sm font-medium text-secure-300" role="status">
            {progress}
          </p>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" icon={FolderDown} loading={saving}>
            {saving ? 'Saving...' : `Save ${items.length} item${items.length === 1 ? '' : 's'} to vault`}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default function Inbox() {
  const { user, privateKey, vaultKey } = useAuth();
  const [shares, setShares] = useState<Share[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [failedCount, setFailedCount] = useState(0);
  const [saveModal, setSaveModal] = useState<{ items: Share[]; defaultFolder?: string } | null>(null);

  const loadShares = useCallback(async () => {
    if (!user || !privateKey) return;
    try {
      const { data, error } = await supabase
        .from('credential_shares')
        .select('id, encrypted_item_data, wrapped_item_key, created_at, profiles!sender_id(email)')
        .eq('recipient_id', user.id)
        .order('created_at', { ascending: false });
      if (error) throw error;

      const decrypted = await Promise.all((data || []).map(async (share: any): Promise<Share | null> => {
        try {
          // 1. Unwrap the one-time item key with our RSA private key.
          const itemKeyBase64 = await decryptWithPrivateKey(privateKey, share.wrapped_item_key);
          const rawItemKey = Uint8Array.from(atob(itemKeyBase64), (ch) => ch.charCodeAt(0));
          const itemKey = await crypto.subtle.importKey('raw', rawItemKey, 'AES-GCM', false, ['decrypt']);
          // 2. Decrypt the payload with the item key.
          const payload = JSON.parse(await decryptItemDataV2(share.encrypted_item_data, itemKey));
          const parsed = fromSharePayload(share.id, share.created_at, payload);
          return {
            id: share.id,
            senderEmail: share.profiles?.email || 'Unknown sender',
            folderName: parsed.folderName,
            credential: parsed.credential,
          };
        } catch (err) {
          console.error('Failed to decrypt share', share.id, err);
          return null;
        }
      }));
      setShares(decrypted.filter((s): s is Share => s !== null));
      setFailedCount(decrypted.filter((s) => s === null).length);
    } catch (e) {
      toast.error((e as Error).message || 'Failed to load inbox');
    } finally {
      setLoading(false);
    }
  }, [user, privateKey]);

  useEffect(() => { loadShares(); }, [loadShares]);

  // Group shares by folder / sender
  const groups = useMemo(() => {
    const map = new Map<string, { key: string; label: string; sender: string; folderName?: string; items: Share[] }>();
    for (const share of shares) {
      const key = share.folderName ? `${share.senderEmail}:${share.folderName}` : share.senderEmail;
      const label = share.folderName || (shares.every((s) => s.senderEmail === share.senderEmail) ? 'Shared items' : `Shared by ${share.senderEmail}`);
      if (!map.has(key)) {
        map.set(key, { key, label, sender: share.senderEmail, folderName: share.folderName, items: [] });
      }
      map.get(key)!.items.push(share);
    }
    return Array.from(map.values());
  }, [shares]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const selectAll = () => {
    setSelectedIds(new Set(shares.map((s) => s.id)));
  };

  const toggleGroupSelection = (items: Share[]) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      const allIn = items.every((i) => next.has(i.id));
      if (allIn) {
        items.forEach((i) => next.delete(i.id));
      } else {
        items.forEach((i) => next.add(i.id));
      }
      return next;
    });
  };

  const saveToVault = async (share: Share) => {
    if (!user || !vaultKey) return;
    const c = share.credential;
    const targetFolder = share.folderName || 'Shared with me';
    try {
      const categoryId = await loadNamed('categories', user.id, vaultKey)
        .then((cats) => ensureNamed('categories', user.id, vaultKey, targetFolder, cats))
        .catch(() => null);
      const { error } = await supabase.from('credentials').insert({
        ...(await encryptCredentialFields(c, vaultKey)),
        owner_id: user.id,
        credential_type: c.type,
        category_id: categoryId,
      });
      if (error) throw error;
      // Remove the share from the inbox so it doesn't clutter
      await supabase.from('credential_shares').delete().eq('id', share.id);
      setShares((list) => list.filter((s) => s.id !== share.id));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(share.id);
        return next;
      });
    } catch (err) {
      return toast.error((err as Error).message);
    }
    logActivity('Saved Shared Item', 'credential');
    toast.success(`Saved "${c.title}" to folder "${targetFolder}"`);
  };

  const dismiss = async (share: Share) => {
    if (!confirm(`Remove "${share.credential.title}" from your inbox?`)) return;
    const { error } = await supabase.from('credential_shares').delete().eq('id', share.id);
    if (error) return toast.error(error.message || 'Failed to remove share');
    setShares((list) => list.filter((s) => s.id !== share.id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(share.id);
      return next;
    });
    toast.success('Removed from inbox');
  };

  const dismissMultiple = async (itemsToDismiss: Share[]) => {
    if (!confirm(`Remove ${itemsToDismiss.length} item${itemsToDismiss.length === 1 ? '' : 's'} from your inbox?`)) return;
    const ids = itemsToDismiss.map((s) => s.id);
    const { error } = await supabase.from('credential_shares').delete().in('id', ids);
    if (error) return toast.error(error.message || 'Failed to remove items');
    setShares((list) => list.filter((s) => !ids.includes(s.id)));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => next.delete(id));
      return next;
    });
    toast.success(`Removed ${ids.length} item${ids.length === 1 ? '' : 's'} from inbox`);
  };

  const handleSavedBatch = (savedIds: string[]) => {
    setShares((list) => list.filter((s) => !savedIds.includes(s.id)));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      savedIds.forEach((id) => next.delete(id));
      return next;
    });
  };

  return (
    <div className="w-full">
      <PageHeader
        eyebrow="Shared with you"
        title="Inbox"
        icon={InboxIcon}
        description="Items colleagues shared with you, end-to-end encrypted. Save any of them to your own vault individually or save the full folder in one click."
        actions={
          shares.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {selectedIds.size > 0 ? (
                <>
                  <span className="text-xs text-slate-400 mr-1 font-medium">{selectedIds.size} of {shares.length} selected</span>
                  <Button
                    size="sm"
                    variant="primary"
                    icon={FolderDown}
                    onClick={() => setSaveModal({ items: shares.filter((s) => selectedIds.has(s.id)) })}
                  >
                    Save selected ({selectedIds.size}) to vault
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    icon={Trash2}
                    onClick={() => dismissMultiple(shares.filter((s) => selectedIds.has(s.id)))}
                  >
                    Remove selected
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setSelectedIds(new Set())}
                  >
                    Clear
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={selectAll}
                  >
                    Select all ({shares.length})
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    icon={FolderDown}
                    onClick={() => setSaveModal({ items: shares, defaultFolder: shares[0]?.folderName })}
                  >
                    Save full folder ({shares.length}) to vault
                  </Button>
                </>
              )}
            </div>
          )
        }
      />

      {failedCount > 0 && (
        <div className="mb-6"><Notice>
          {failedCount} shared item{failedCount === 1 ? '' : 's'} couldn't be decrypted. They may have been sent to an older key. Ask the sender to share again.
        </Notice></div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5" aria-label="Decrypting shared items">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-48" />)}</div>
      ) : shares.length === 0 ? (
        <EmptyState icon={InboxIcon} title="Nothing shared with you yet" description="When a colleague shares an item or folder with you, it arrives here encrypted to your key." />
      ) : (
        <div className="space-y-8">
          {groups.map((group) => (
            <div key={group.key} className="space-y-4">
              {(groups.length > 1 || group.folderName) && (
                <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl border border-white/[0.08] bg-ink-800/70 backdrop-blur-sm">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-secure-400/10 text-secure-300 shrink-0">
                      <Folder size={18} />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h2 className="m-0 text-base font-semibold text-white truncate">{group.label}</h2>
                        <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-xs text-slate-300 font-medium shrink-0">
                          {group.items.length} item{group.items.length === 1 ? '' : 's'}
                        </span>
                      </div>
                      <p className="m-0 text-xs text-slate-400 truncate">From {group.sender}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => toggleGroupSelection(group.items)}
                    >
                      {group.items.every((item) => selectedIds.has(item.id)) ? 'Deselect group' : 'Select group'}
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      icon={FolderDown}
                      onClick={() => setSaveModal({ items: group.items, defaultFolder: group.folderName })}
                    >
                      Save folder to vault
                    </Button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {group.items.map((share) => (
                  <div key={share.id} className="relative group/card-wrapper">
                    <div className="absolute top-3.5 right-3.5 z-10 flex items-center">
                      <button
                        type="button"
                        onClick={() => toggleSelect(share.id)}
                        className={`flex items-center gap-1.5 cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                          selectedIds.has(share.id)
                            ? 'bg-secure-400 text-secure-950 font-semibold shadow-sm'
                            : 'bg-ink-900/90 text-slate-300 border border-white/10 hover:border-white/25 hover:text-white'
                        }`}
                      >
                        <span>{selectedIds.has(share.id) ? 'Selected' : 'Select'}</span>
                      </button>
                    </div>
                    <CredentialCard
                      credential={share.credential}
                      readOnly
                      label={share.folderName ? `Folder: ${share.folderName} · From ${share.senderEmail}` : `From ${share.senderEmail}`}
                      actions={
                        <>
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={Save}
                            onClick={() => saveToVault(share)}
                            className="text-secure-300 hover:text-secure-200"
                          >
                            Save to my vault
                          </Button>
                          <IconButton
                            icon={Trash2}
                            label="Remove from inbox"
                            tone="danger"
                            onClick={() => dismiss(share)}
                          />
                        </>
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {saveModal && (
        <SaveToVaultDialog
          items={saveModal.items}
          defaultFolder={saveModal.defaultFolder}
          onClose={() => setSaveModal(null)}
          onSaved={handleSavedBatch}
        />
      )}
    </div>
  );
}
