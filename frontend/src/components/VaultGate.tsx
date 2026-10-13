import React, { useState } from 'react';
import { KeyRound, LockKeyhole } from 'lucide-react';
import zxcvbn from 'zxcvbn';
import { useAuth } from '../context/AuthContext';
import { WrongMasterPasswordError } from '../lib/vault';
import { Button, Card, Field, Notice, PasswordInput, Spinner } from './ui';

const MIN_MASTER_LENGTH = 10;

/**
 * Renders its children only while the vault is unlocked. Otherwise shows the
 * unlock form, or the "create master password" form for brand-new accounts.
 */
export function VaultGate({ children }: { children: React.ReactNode }) {
  const { isUnlocked, hasVault } = useAuth();

  if (isUnlocked) return <>{children}</>;
  if (hasVault === null) {
    return <div className="flex min-h-[60vh] items-center justify-center"><Spinner label="Checking your vault" /></div>;
  }
  return (
    <div className="flex min-h-[70vh] items-center justify-center">
      {hasVault ? <UnlockForm /> : <CreateVaultForm />}
    </div>
  );
}

function GateCard({ icon: Icon, title, subtitle, children }: { icon: typeof KeyRound; title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <Card className="w-full max-w-md p-7 sm:p-8 shadow-2xl shadow-black/30">
      <span className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl bg-secure-400/10 text-secure-300"><Icon size={22} aria-hidden="true" /></span>
      <h1 className="m-0 text-2xl font-bold tracking-tight text-white">{title}</h1>
      <p className="m-0 mt-2 mb-7 text-[15px] text-slate-400">{subtitle}</p>
      {children}
    </Card>
  );
}

function UnlockForm() {
  const { unlock } = useAuth();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await unlock(password);
    } catch (err) {
      setError(err instanceof WrongMasterPasswordError ? 'Incorrect master password. Try again.' : (err as Error).message);
      setBusy(false);
    }
  };

  return (
    <GateCard icon={KeyRound} title="Unlock your vault" subtitle="Enter your master password. It decrypts your vault on this device and is never sent anywhere.">
      <form onSubmit={submit} className="space-y-5">
        <Field label="Master password" error={error}>
          {(p) => <PasswordInput {...p} value={password} onChange={(e) => setPassword(e.target.value)} autoFocus autoComplete="current-password" />}
        </Field>
        <Button type="submit" variant="primary" size="lg" block loading={busy} disabled={!password}>
          {busy ? 'Decrypting...' : 'Unlock'}
        </Button>
      </form>
    </GateCard>
  );
}

const STRENGTH = ['Very weak', 'Weak', 'Okay', 'Strong', 'Very strong'];

function CreateVaultForm() {
  const { createVault } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const score = password ? zxcvbn(password.slice(0, 100)).score : 0;
  const tooShort = password.length < MIN_MASTER_LENGTH;
  const mismatch = confirm.length > 0 && confirm !== password;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (tooShort || password !== confirm || score < 2) return;
    setBusy(true);
    setError('');
    try {
      await createVault(password);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const hint = tooShort ? `At least ${MIN_MASTER_LENGTH} characters.` : score < 2 ? 'Too easy to guess. Add more words or characters.' : 'Strong enough.';

  return (
    <GateCard icon={LockKeyhole} title="Create your master password" subtitle="It encrypts your vault on this device. We never see it and can't reset it, so pick one you'll remember.">
      <form onSubmit={submit} className="space-y-5">
        <Field label="Master password" hint={hint}>
          {(p) => <PasswordInput {...p} value={password} onChange={(e) => setPassword(e.target.value)} autoFocus autoComplete="new-password" />}
        </Field>
        {password && (
          <div className="-mt-2 flex items-center gap-3" aria-live="polite">
            <div className="flex flex-1 gap-1" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className={`h-1.5 flex-1 rounded-full ${score > i ? (score < 2 ? 'bg-red-400' : score < 3 ? 'bg-amber-300' : 'bg-secure-400') : 'bg-white/10'}`} />
              ))}
            </div>
            <span className="text-xs text-slate-400 w-20 text-right">{STRENGTH[score]}</span>
          </div>
        )}
        <Field label="Confirm master password" error={mismatch ? "Passwords don't match." : undefined}>
          {(p) => <PasswordInput {...p} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />}
        </Field>
        {error && <Notice tone="red">{error}</Notice>}
        <Button type="submit" variant="primary" size="lg" block loading={busy} disabled={tooShort || score < 2 || password !== confirm}>
          {busy ? 'Creating vault...' : 'Create vault'}
        </Button>
      </form>
    </GateCard>
  );
}
