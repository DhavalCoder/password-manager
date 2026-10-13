import { useEffect, useState } from 'react';
import { Eye, EyeOff, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import { Credential, CredentialFields } from '../../lib/vault';
import { HistoryVersion, loadHistory, restoreVersion } from '../../lib/history';
import { isMissingTable } from '../../lib/taxonomy';
import { Modal } from '../Modal';

const FIELDS: { key: keyof CredentialFields; label: string; secret?: boolean }[] = [
  { key: 'title', label: 'Title' },
  { key: 'username', label: 'Username' },
  { key: 'password', label: 'Password', secret: true },
  { key: 'apiKey', label: 'API Key', secret: true },
  { key: 'secretKey', label: 'Secret Key', secret: true },
  { key: 'totpSecret', label: 'TOTP Secret', secret: true },
  { key: 'phone', label: 'Phone' },
  { key: 'url', label: 'URL' },
  { key: 'notes', label: 'Notes' },
];

interface HistoryDialogProps {
  credential: Credential;
  /** The key the credential is encrypted with (personal or team). */
  encryptionKey: CryptoKey;
  /** False for read-only team members. */
  canRestore: boolean;
  onClose: () => void;
  onRestored: () => void;
}

export function HistoryDialog({ credential, encryptionKey, canRestore, onClose, onRestored }: HistoryDialogProps) {
  const [versions, setVersions] = useState<HistoryVersion[] | null>(null);
  const [error, setError] = useState('');
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [restoring, setRestoring] = useState<string | null>(null);

  useEffect(() => {
    loadHistory(credential, encryptionKey)
      .then(setVersions)
      .catch((err) => setError(isMissingTable(err) ? 'Version history needs the latest database update.' : err.message));
  }, [credential, encryptionKey]);

  const toggle = (id: string) => setRevealed((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const restore = async (version: HistoryVersion) => {
    setRestoring(version.id);
    try {
      await restoreVersion(credential.id, version);
      toast.success('Version restored. The previous content was saved to history.');
      onRestored();
    } catch (err) {
      toast.error((err as Error).message);
      setRestoring(null);
    }
  };

  return (
    <Modal title={`History: ${credential.title}`} onClose={onClose} size="lg">
      {error ? (
        <p className="text-amber-300/80 text-sm">{error}</p>
      ) : versions === null ? (
        <p className="text-white/50 text-sm">Decrypting history...</p>
      ) : versions.length === 0 ? (
        <p className="text-white/50 font-serif italic">No earlier versions yet. A version is saved each time this item's content changes.</p>
      ) : (
        <ol className="space-y-4 list-none p-0 m-0">
          {versions.map((v, i) => {
            const changed = FIELDS.filter((f) => v.credential[f.key] !== credential[f.key]);
            return (
              <li key={v.id} className="border border-white/10 rounded-2xl p-4 bg-white/5">
                <div className="flex justify-between items-start gap-3 mb-3">
                  <div>
                    <span className="text-white text-sm block">{new Date(v.createdAt).toLocaleString()}</span>
                    <span className="text-white/40 text-xs">Version {versions.length - i} · {changed.length ? `differs in ${changed.map((f) => f.label).join(', ')}` : 'same as current'}</span>
                  </div>
                  {canRestore && changed.length > 0 && (
                    <button
                      onClick={() => restore(v)}
                      disabled={restoring !== null}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] uppercase tracking-widest font-display text-indigo-300 hover:bg-indigo-500/10 bg-transparent border border-indigo-500/30 cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      <RotateCcw size={12} /> {restoring === v.id ? 'Restoring...' : 'Restore'}
                    </button>
                  )}
                </div>
                {v.credential.decryptError ? (
                  <p className="text-amber-300/70 text-xs m-0">This version was encrypted with an older key and can't be shown.</p>
                ) : (
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 m-0">
                    {changed.map((f) => {
                      const value = v.credential[f.key];
                      const id = `${v.id}:${f.key}`;
                      return (
                        <div key={f.key} className="min-w-0">
                          <dt className="text-white/40 text-[10px] uppercase tracking-widest">{f.label}</dt>
                          <dd className="m-0 flex items-center gap-2 min-w-0">
                            <span className="text-white/80 text-sm font-mono truncate">
                              {!value ? <em className="text-white/30 not-italic">(empty)</em> : f.secret && !revealed.has(id) ? '••••••••' : value}
                            </span>
                            {f.secret && value && (
                              <button onClick={() => toggle(id)} aria-label={revealed.has(id) ? 'Hide' : 'Reveal'} className="text-white/40 hover:text-white bg-transparent border-none cursor-pointer shrink-0">
                                {revealed.has(id) ? <EyeOff size={12} /> : <Eye size={12} />}
                              </button>
                            )}
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </Modal>
  );
}
