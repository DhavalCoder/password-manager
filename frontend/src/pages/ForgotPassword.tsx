import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound, LockKeyhole, Mail, Send } from 'lucide-react';
import { AuthShell } from '../components/AuthShell';
import { Button, Field, Notice, TextInput } from '../components/ui';
import { sendPasswordResetEmail } from '../lib/supabase';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    setError('');
    try {
      const { error: resetError } = await sendPasswordResetEmail(email);
      if (resetError) throw resetError;
      setSent(true);
    } catch (err) {
      setError((err as Error).message || 'Failed to send password reset email.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Forgot a password?"
      subtitle="VaultGuru has two passwords: your Account Password and your Master Password."
      footer={<Link to="/login" className="font-semibold text-secure-300 no-underline hover:text-secure-200">Back to sign in</Link>}
    >
      <div className="space-y-6">
        {sent ? (
          <div className="space-y-4">
            <Notice tone="green">
              Reset email sent! Check your inbox at <strong className="text-white">{email}</strong> for instructions to reset your account password.
            </Notice>
            <Button variant="ghost" block onClick={() => { setSent(false); setEmail(''); }}>
              Send to another email
            </Button>
          </div>
        ) : (
          <form onSubmit={handleReset} className="space-y-5">
            <Field label="Your account email" hint="We will send a secure link to reset your account sign-in password.">
              {(p) => (
                <TextInput
                  {...p}
                  type="email"
                  required
                  autoFocus
                  autoComplete="email"
                  inputMode="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                />
              )}
            </Field>

            {error && <Notice tone="red">{error}</Notice>}

            <Button type="submit" variant="primary" size="lg" block icon={Send} loading={loading}>
              Send reset link
            </Button>
          </form>
        )}

        <div className="border-t border-white/10 pt-5 space-y-4">
          <div className="flex gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] text-slate-300">
              <LockKeyhole size={18} aria-hidden="true" />
            </span>
            <div>
              <h2 className="m-0 text-sm font-semibold text-white">Account password</h2>
              <p className="m-0 mt-0.5 text-xs text-slate-400">
                Used to log into your account. Can be reset using the email form above.
              </p>
            </div>
          </div>

          <div className="flex gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] text-slate-300">
              <KeyRound size={18} aria-hidden="true" />
            </span>
            <div>
              <h2 className="m-0 text-sm font-semibold text-white">Master password</h2>
              <p className="m-0 mt-0.5 text-xs text-slate-400">
                Encrypts your vault data locally. Because of Zero-Knowledge encryption, nobody—including VaultGuru—can reset your master password.
              </p>
            </div>
          </div>
        </div>
      </div>
    </AuthShell>
  );
}
