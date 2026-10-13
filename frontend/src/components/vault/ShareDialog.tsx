import { useCallback, useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase, logActivity } from '../../lib/supabase';
import { Credential } from '../../lib/vault';
import { Modal } from '../Modal';
import { ShareCredentialForm } from '../ShareCredentialForm';
import { IconButton } from '../ui';

interface ActiveShare {
  id: string;
  email: string;
  createdAt: string;
}

/** Lists who a credential is shared with, and shares it with someone new. */
export function ShareDialog({ credential, onClose }: { credential: Credential; onClose: () => void }) {
  const [shares, setShares] = useState<ActiveShare[]>([]);

  const loadShares = useCallback(async () => {
    const { data, error } = await supabase
      .from('credential_shares')
      .select('id, created_at, profiles!recipient_id(email)')
      .eq('credential_id', credential.id);
    if (error) {
      toast.error('Could not load existing shares');
      return;
    }
    setShares((data || []).map((s: any) => ({ id: s.id, email: s.profiles?.email || 'Unknown user', createdAt: s.created_at })));
  }, [credential.id]);

  useEffect(() => { loadShares(); }, [loadShares]);

  const revoke = async (share: ActiveShare) => {
    const { error } = await supabase.from('credential_shares').delete().eq('id', share.id);
    if (error) return toast.error(`Failed to revoke access: ${error.message}`);
    setShares((prev) => prev.filter((s) => s.id !== share.id));
    logActivity('Revoked Share', 'credential', credential.id);
    toast.success(`Access revoked for ${share.email}`);
  };

  return (
    <Modal title={`Share "${credential.title}"`} onClose={onClose} size="lg">
      {shares.length > 0 && (
        <div className="mb-6">
          <h3 className="m-0 mb-3 text-sm font-semibold text-slate-200">Shared with</h3>
          <ul className="space-y-2 list-none p-0 m-0">
            {shares.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-ink-950/30 py-2.5 pl-3.5 pr-1.5">
                <div className="min-w-0">
                  <span className="text-slate-200 text-sm font-mono block truncate">{s.email}</span>
                  <span className="text-slate-400 text-xs">Shared {new Date(s.createdAt).toLocaleDateString()} · read-only copy</span>
                </div>
                <IconButton icon={Trash2} label={`Revoke access for ${s.email}`} tone="danger" onClick={() => revoke(s)} className="shrink-0" />
              </li>
            ))}
          </ul>
          <p className="text-slate-400 text-xs mt-3">Shares are snapshots: if you edit this item later, share it again to send the update.</p>
          <div className="my-6 border-t border-white/[0.08]" />
        </div>
      )}
      <h3 className="m-0 mb-4 text-sm font-semibold text-slate-200">Share with someone new</h3>
      <ShareCredentialForm credential={credential} onSuccess={loadShares} />
    </Modal>
  );
}
