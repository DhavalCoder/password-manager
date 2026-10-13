import { useCallback, useEffect, useState } from 'react';
import { Inbox as InboxIcon, Save, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase, logActivity } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { decryptWithPrivateKey, decryptItemDataV2 } from '../lib/crypto';
import { Credential, CredentialType, encryptCredentialFields } from '../lib/vault';
import { CredentialCard } from '../components/vault/CredentialCard';
import { ensureNamed, loadNamed } from '../lib/taxonomy';
import { Button, EmptyState, IconButton, Notice, PageHeader, Skeleton } from '../components/ui';

interface Share {
  id: string;
  senderEmail: string;
  credential: Credential;
}

/** Shared share-payload JSON → in-memory credential shape. */
function fromSharePayload(id: string, createdAt: string, data: Record<string, unknown>): Credential {
  const str = (k: string) => (typeof data[k] === 'string' ? (data[k] as string) : '');
  const apiKey = str('api_key');
  const secretKey = str('secret_key');
  const password = str('password');
  const type: CredentialType = apiKey ? 'api_key' : secretKey && !password ? 'key' : !password && !str('username') && str('notes') ? 'secure_note' : 'password';
  return {
    id, type, createdAt,
    title: str('title') || 'Shared item',
    username: str('username'), password, apiKey, secretKey,
    phone: str('phone'), url: str('url'), notes: str('notes'), totpSecret: str('totp_secret'),
    categoryId: null, clientId: null, vaultId: null, isFavorite: false, deletedAt: null, updatedAt: null,
  };
}

export default function Inbox() {
  const { user, privateKey, vaultKey } = useAuth();
  const [shares, setShares] = useState<Share[]>([]);
  const [loading, setLoading] = useState(true);
  const [failedCount, setFailedCount] = useState(0);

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
          return { id: share.id, senderEmail: share.profiles?.email || 'Unknown sender', credential: fromSharePayload(share.id, share.created_at, payload) };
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

  const saveToVault = async (share: Share) => {
    if (!user || !vaultKey) return;
    const c = share.credential;
    try {
      // File it under an (encrypted) "Shared with me" category when available.
      const categoryId = await loadNamed('categories', user.id, vaultKey)
        .then((cats) => ensureNamed('categories', user.id, vaultKey, 'Shared with me', cats))
        .catch(() => null);
      const { error } = await supabase.from('credentials').insert({
        ...(await encryptCredentialFields(c, vaultKey)),
        owner_id: user.id,
        credential_type: c.type,
        category_id: categoryId,
      });
      if (error) throw error;
    } catch (err) {
      return toast.error((err as Error).message);
    }
    logActivity('Saved Shared Item', 'credential');
    toast.success(`Saved "${c.title}" to your vault`);
  };

  const dismiss = async (share: Share) => {
    if (!confirm(`Remove "${share.credential.title}" from your inbox?`)) return;
    const { error } = await supabase.from('credential_shares').delete().eq('id', share.id);
    if (error) return toast.error(error.message || 'Failed to remove share');
    setShares((list) => list.filter((s) => s.id !== share.id));
    toast.success('Removed from inbox');
  };

  return (
    <div className="w-full">
      <PageHeader eyebrow="Shared with you" title="Inbox" icon={InboxIcon} description="Items colleagues shared with you, end-to-end encrypted. Save any of them to your own vault." />

      {failedCount > 0 && (
        <div className="mb-6"><Notice>
          {failedCount} shared item{failedCount === 1 ? '' : 's'} couldn't be decrypted. They may have been sent to an older key. Ask the sender to share again.
        </Notice></div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5" aria-label="Decrypting shared items">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-48" />)}</div>
      ) : shares.length === 0 ? (
        <EmptyState icon={InboxIcon} title="Nothing shared with you yet" description="When a colleague shares an item with you, it arrives here encrypted to your key." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {shares.map((share) => (
            <CredentialCard
              key={share.id}
              credential={share.credential}
              readOnly
              label={`From ${share.senderEmail}`}
              actions={
                <>
                  <Button size="sm" variant="ghost" icon={Save} onClick={() => saveToVault(share)} className="text-secure-300 hover:text-secure-200">Save to my vault</Button>
                  <IconButton icon={Trash2} label="Remove from inbox" tone="danger" onClick={() => dismiss(share)} />
                </>
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
