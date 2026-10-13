import { useState } from 'react';
import { CheckCircle, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Membership, OrgMember, promoteToSuperadmin, verifyTotpStepUp } from '../../lib/org';
import { Modal } from '../Modal';
import { Button, Field, Notice, TextInput } from '../ui';

/**
 * Grants superadmin: requires a fresh authenticator code (unless the session is
 * already AAL2), then re-wraps the organization key for the target user.
 */
export function PromoteDialog({ membership, target, needsCode, onClose, onDone }: {
  membership: Membership;
  target: OrgMember;
  needsCode: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const { privateKey } = useAuth();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async () => {
    if (!privateKey) return setError('Unlock your vault first.');
    setBusy(true);
    setError('');
    try {
      if (needsCode) await verifyTotpStepUp(code);
      await promoteToSuperadmin(membership, privateKey, target);
      setDone(true);
      onDone();
    } catch (err) {
      setError((err as Error).message || 'Promotion failed.');
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <Modal title="Superadmin granted" onClose={onClose} size="sm">
        <div className="text-center">
          <CheckCircle size={40} className="mx-auto text-secure-300" aria-hidden="true" />
          <p className="m-0 mt-4 text-sm text-slate-300">The organization key was wrapped for <strong className="text-white">{target.email}</strong>.</p>
          <Button className="mt-6" onClick={onClose}>Done</Button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title="Grant superadmin access" description={`For ${target.email}`} onClose={onClose} size="sm">
      <div className="space-y-5">
        <Notice tone="amber">
          Superadmins can decrypt the organization key and manage other admins. Demoting someone later removes their rights, but they may already hold the key.
        </Notice>
        <ul className="m-0 space-y-2 p-0 list-none text-sm text-slate-300">
          <li className="flex items-center gap-2"><ShieldCheck size={16} className="text-secure-300" aria-hidden="true" /> Their encryption key is ready</li>
          <li className="flex items-center gap-2"><ShieldCheck size={16} className="text-secure-300" aria-hidden="true" /> The org key is re-wrapped in your browser</li>
        </ul>
        {needsCode && (
          <Field label="Authenticator code" hint="From the app you set up under Two-factor.">
            {(p) => (
              <TextInput {...p} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className="font-mono tracking-[0.3em]" placeholder="000000" autoFocus />
            )}
          </Field>
        )}
        {error && <Notice tone="red">{error}</Notice>}
        <div className="flex gap-3">
          <Button block onClick={onClose}>Cancel</Button>
          <Button block variant="primary" loading={busy} disabled={needsCode && code.length < 6} onClick={submit}>Grant access</Button>
        </div>
      </div>
    </Modal>
  );
}
