import React, { useState } from 'react';
import Papa from 'papaparse';
import toast from 'react-hot-toast';
import { supabase, logActivity } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { Credential, verifyMasterPassword } from '../../lib/vault';
import { Modal } from '../Modal';

const inputClass = 'w-full bg-black/20 border border-white/15 rounded-xl px-4 py-3 text-white outline-none focus:border-indigo-500 transition-colors';
const buttonBase = 'flex-1 px-4 py-3 rounded-xl text-white font-display text-xs uppercase tracking-widest transition-colors cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed';

/** Shared "confirm with master password" form body. */
function useMasterPasswordCheck() {
  const { user } = useAuth();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const check = async () => {
    if (!user) return false;
    setBusy(true);
    try {
      const ok = await verifyMasterPassword(user.id, password);
      if (!ok) toast.error('Incorrect master password.');
      return ok;
    } finally {
      setBusy(false);
    }
  };
  const field = (
    <div className="mb-5">
      <label htmlFor="confirm-master" className="block text-white/50 text-[10px] uppercase tracking-widest mb-2 font-display">Master password</label>
      <input id="confirm-master" type="password" autoFocus autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} />
    </div>
  );
  return { password, busy, setBusy, check, field };
}

export function ExportDialog({ credentials, labels, onClose }: {
  credentials: Credential[];
  /** Decrypted category / client names for the CSV. */
  labels: (c: Credential) => { category: string; client: string };
  onClose: () => void;
}) {
  const { password, busy, check, field } = useMasterPasswordCheck();
  const active = credentials.filter((c) => !c.deletedAt && !c.decryptError);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(await check())) return;
    const csv = Papa.unparse(active.map((c) => ({
      Title: c.title,
      Type: c.type,
      Category: labels(c).category,
      Client: labels(c).client,
      Username: c.username,
      Password: c.password,
      'API Key': c.apiKey,
      'Secret Key': c.secretKey,
      'TOTP Secret': c.totpSecret,
      Phone: c.phone,
      URL: c.url,
      Notes: c.notes,
      Favorite: c.isFavorite ? 'yes' : '',
    })));
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `vaultguru-export-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    logActivity('Exported Vault', 'vault', undefined, { count: active.length });
    toast.success(`Exported ${active.length} items`);
    onClose();
  };

  return (
    <Modal title="Export Vault" onClose={onClose} size="sm">
      <form onSubmit={submit}>
        <p className="text-white/60 text-sm mb-5">
          This downloads <strong className="text-white">{active.length} items as an unencrypted CSV</strong>. Anyone with the file can read every password.
          Store it somewhere safe and delete it when you're done.
        </p>
        {field}
        <div className="flex gap-3">
          <button type="button" onClick={onClose} className={`${buttonBase} bg-white/5 hover:bg-white/10`}>Cancel</button>
          <button type="submit" disabled={!password || busy} className={`${buttonBase} bg-indigo-500 hover:bg-indigo-600`}>{busy ? 'Checking...' : 'Download CSV'}</button>
        </div>
      </form>
    </Modal>
  );
}

const NUKE_PHRASE = 'delete my vault';

export function DeleteVaultDialog({ onClose, onDeleted }: { onClose: () => void; onDeleted: () => void }) {
  const { user } = useAuth();
  const { password, busy, setBusy, check, field } = useMasterPasswordCheck();
  const [phrase, setPhrase] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || phrase !== NUKE_PHRASE || !(await check())) return;
    setBusy(true);
    try {
      const { error } = await supabase.from('credentials').delete().eq('owner_id', user.id);
      if (error) throw error;
      const { error: folderError } = await supabase.from('folders').delete().eq('owner_id', user.id);
      if (folderError) throw folderError;
      await logActivity('Deleted Entire Vault', 'vault');
      toast.success('Vault permanently erased.');
      onDeleted();
    } catch (err) {
      toast.error((err as Error).message || 'Failed to delete vault');
      setBusy(false);
    }
  };

  return (
    <Modal title="Delete Entire Vault?" onClose={onClose} size="sm" tone="danger">
      <form onSubmit={submit}>
        <p className="text-white/60 text-sm mb-5">Every item and folder in your vault will be permanently deleted. This cannot be undone. Items you shared with others stay in their inbox.</p>
        {field}
        <div className="mb-6">
          <label htmlFor="nuke-phrase" className="block text-white/50 text-[10px] uppercase tracking-widest mb-2 font-display">Type "{NUKE_PHRASE}" to confirm</label>
          <input id="nuke-phrase" value={phrase} onChange={(e) => setPhrase(e.target.value)} className={inputClass} autoComplete="off" />
        </div>
        <div className="flex gap-3">
          <button type="button" onClick={onClose} className={`${buttonBase} bg-white/5 hover:bg-white/10`}>Cancel</button>
          <button type="submit" disabled={phrase !== NUKE_PHRASE || !password || busy} className={`${buttonBase} bg-red-500 hover:bg-red-600`}>{busy ? 'Deleting...' : 'Delete Everything'}</button>
        </div>
      </form>
    </Modal>
  );
}
