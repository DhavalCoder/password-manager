import { useState, type FormEvent } from 'react';
import { verifyTotpStepUp } from '../../lib/org';
import { Modal } from '../Modal';
import { Button, Field, TextInput } from '../ui';

/** Asks for a current authenticator code to raise this session to AAL2. */
export function StepUpDialog({ reason, onClose, onVerified }: { reason: string; onClose: () => void; onVerified: () => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await verifyTotpStepUp(code);
      onVerified();
    } catch (err) {
      setError((err as Error).message || 'That code didn’t work. Try the newest one.');
      setBusy(false);
    }
  };

  return (
    <Modal title="Confirm with your authenticator" description={reason} onClose={onClose} size="sm">
      <form onSubmit={submit} className="space-y-5">
        <Field label="6-digit code" error={error || undefined}>
          {(p) => (
            <TextInput {...p} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} autoFocus
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className="font-mono tracking-[0.3em]" placeholder="000000" />
          )}
        </Field>
        <Button type="submit" variant="primary" block loading={busy} disabled={code.length < 6}>Verify</Button>
      </form>
    </Modal>
  );
}
