import { useEffect, useRef, useState } from 'react';
import { CheckCircle } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { supabase } from '../../lib/supabase';
import { clearUnverifiedTotp } from '../../lib/org';
import { Modal } from '../Modal';
import { Button, Field, Notice, Spinner, TextInput } from '../ui';

// Enrollment attempts run one at a time (React may mount the dialog twice in
// development), so one attempt's cleanup can never remove another's factor.
let queue: Promise<unknown> = Promise.resolve();

/** Enroll an authenticator app (TOTP) for step-up verification. */
export function TotpSetupDialog({ onClose, onEnabled }: { onClose: () => void; onEnabled: () => void }) {
  const [step, setStep] = useState<'loading' | 'scan' | 'done'>('loading');
  const [factorId, setFactorId] = useState('');
  const [uri, setUri] = useState('');
  const [secret, setSecret] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // The factor this dialog enrolled, until it's verified: removed again if the
  // dialog closes early so no half-finished enrollment is left on the account.
  const pending = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    queue = queue.then(async () => {
      if (cancelled) return;
      try {
        await clearUnverifiedTotp();
        const { data, error: enrollError } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: `VaultGuru ${crypto.randomUUID().slice(0, 8)}` });
        if (enrollError) throw enrollError;
        if (cancelled) { await supabase.auth.mfa.unenroll({ factorId: data.id }); return; }
        pending.current = data.id;
        setFactorId(data.id);
        setUri(data.totp.uri);
        setSecret(data.totp.secret);
      } catch (err) {
        if (!cancelled) setError((err as Error).message || 'Could not start authenticator setup.');
      } finally {
        if (!cancelled) setStep('scan');
      }
    });
    return () => {
      cancelled = true;
      if (pending.current) supabase.auth.mfa.unenroll({ factorId: pending.current });
    };
  }, []);

  const verify = async () => {
    setBusy(true);
    setError('');
    try {
      const challenge = await supabase.auth.mfa.challenge({ factorId });
      if (challenge.error) throw challenge.error;
      const result = await supabase.auth.mfa.verify({ factorId, challengeId: challenge.data.id, code });
      if (result.error) throw result.error;
      pending.current = null;
      setStep('done');
      onEnabled();
    } catch (err) {
      setError((err as Error).message || 'That code didn’t work. Try the newest one.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Set up authenticator app" onClose={onClose} size="sm">
      {step === 'loading' ? (
        <div className="flex justify-center py-10"><Spinner label="Generating secret" /></div>
      ) : step === 'done' ? (
        <div className="text-center">
          <CheckCircle size={40} className="mx-auto text-secure-300" aria-hidden="true" />
          <p className="m-0 mt-4 text-lg font-semibold text-white">Authenticator enabled</p>
          <p className="m-0 mt-1 text-sm text-slate-400">You’ll be asked for a code before sensitive admin actions.</p>
          <Button className="mt-6" onClick={onClose}>Done</Button>
        </div>
      ) : (
        <div className="space-y-5">
          <p className="m-0 text-sm text-slate-300">1. Scan with Google Authenticator, Authy, 1Password or any TOTP app.</p>
          {uri && (
            <div className="flex justify-center">
              <div className="rounded-xl bg-white p-4"><QRCodeSVG value={uri} size={176} level="M" /></div>
            </div>
          )}
          {secret && (
            <p className="m-0 text-sm text-slate-400">
              Can’t scan? Enter this key: <code className="break-all rounded-md bg-ink-950/60 px-2 py-1 font-mono text-secure-300">{secret}</code>
            </p>
          )}
          <Field label="2. Enter the 6-digit code" error={error || undefined}>
            {(p) => (
              <TextInput {...p} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className="font-mono tracking-[0.3em]" placeholder="000000" autoFocus />
            )}
          </Field>
          {!factorId && error && <Notice tone="red">{error}</Notice>}
          <Button variant="primary" block loading={busy} disabled={code.length < 6 || !factorId} onClick={verify}>Verify & enable</Button>
        </div>
      )}
    </Modal>
  );
}
