import React, { useState } from 'react';
import { Key, Lock, Eye, EyeOff } from 'lucide-react';
import zxcvbn from 'zxcvbn';
import { useAuth } from '../context/AuthContext';
import { WrongMasterPasswordError } from '../lib/vault';

const MIN_MASTER_LENGTH = 10;

/**
 * Renders its children only while the vault is unlocked. Otherwise shows the
 * unlock form, or the "create master password" form for brand-new accounts.
 */
export function VaultGate({ children }: { children: React.ReactNode }) {
  const { isUnlocked, hasVault } = useAuth();

  if (isUnlocked) return <>{children}</>;
  if (hasVault === null) {
    return <div className="min-h-[60vh] flex items-center justify-center text-white/50">Checking vault...</div>;
  }
  return (
    <div className="min-h-[70vh] flex items-center justify-center p-4">
      {hasVault ? <UnlockForm /> : <CreateVaultForm />}
    </div>
  );
}

const inputClass =
  'w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 pr-11 text-white outline-none focus:border-indigo-500 transition-colors';

function PasswordInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input {...props} type={visible ? 'text' : 'password'} className={inputClass} autoComplete="off" />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white bg-transparent border-none cursor-pointer"
      >
        {visible ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}

function Card({ icon, title, subtitle, children }: { icon: React.ReactNode; title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="bg-slate-900/90 border border-indigo-500/30 p-8 rounded-3xl w-full max-w-md shadow-2xl">
      <h3 className="text-2xl font-serif font-bold text-white mb-2 flex items-center gap-2">{icon} {title}</h3>
      <p className="text-white/60 text-sm mb-6">{subtitle}</p>
      {children}
    </div>
  );
}

const submitClass =
  'w-full py-3 bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-400 hover:to-purple-400 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl text-white font-display text-xs uppercase tracking-widest transition-all shadow-lg cursor-pointer border-none';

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
    <Card icon={<Key className="text-indigo-400" />} title="Unlock Vault" subtitle="Enter your master password to decrypt your vault. It never leaves this device.">
      <form onSubmit={submit} className="space-y-4">
        <PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Master password" autoFocus />
        {error && <p className="text-red-400 text-sm" role="alert">{error}</p>}
        <button type="submit" disabled={!password || busy} className={submitClass}>
          {busy ? 'Decrypting...' : 'Unlock'}
        </button>
      </form>
    </Card>
  );
}

function CreateVaultForm() {
  const { createVault } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const score = password ? zxcvbn(password).score : 0;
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

  const hint = tooShort
    ? `At least ${MIN_MASTER_LENGTH} characters.`
    : score < 2 ? 'Too easy to guess. Add more words or characters.' : 'Strong enough.';

  return (
    <Card
      icon={<Lock className="text-indigo-400" />}
      title="Create Master Password"
      subtitle="This password encrypts your vault on this device. We can't see it and can't reset it. If you forget it, your vault can't be recovered."
    >
      <form onSubmit={submit} className="space-y-4">
        <div>
          <PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Master password" autoFocus />
          <div className="flex gap-1 mt-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className={`h-1 flex-1 rounded-full ${password && score > i ? (score < 2 ? 'bg-red-500' : score < 3 ? 'bg-yellow-500' : 'bg-green-500') : 'bg-white/10'}`} />
            ))}
          </div>
          <p className="text-white/50 text-xs mt-2">{hint}</p>
        </div>
        <div>
          <PasswordInput value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Confirm master password" />
          {mismatch && <p className="text-red-400 text-xs mt-2">Passwords don't match.</p>}
        </div>
        {error && <p className="text-red-400 text-sm" role="alert">{error}</p>}
        <button type="submit" disabled={busy || tooShort || score < 2 || password !== confirm} className={submitClass}>
          {busy ? 'Creating vault...' : 'Create Vault'}
        </button>
      </form>
    </Card>
  );
}
