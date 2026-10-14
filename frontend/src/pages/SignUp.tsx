import React, { useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { returnTo } from '../lib/returnTo';
import { MailCheck } from 'lucide-react';
import { usePasswordScore } from '../lib/strength';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { AuthShell, GoogleButton } from '../components/AuthShell';
import { Button, Field, Notice, PasswordInput, TextInput } from '../components/ui';

const MIN_LENGTH = 8;

export default function SignUp() {
  const [searchParams] = useSearchParams();
  const [name, setName] = useState('');
  // Invite links arrive as /signup?email=...
  const [email, setEmail] = useState(() => searchParams.get('email') ?? '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [checkEmail, setCheckEmail] = useState(false);
  const { isAuthenticated } = useAuth();
  // Hooks run on every render, before any early return.
  const score = usePasswordScore(password);

  if (isAuthenticated) return <Navigate to={returnTo()} replace />;

  const mismatch = confirmPassword.length > 0 && confirmPassword !== password;

  const handleGoogleSignup = async () => {
    setLoading(true);
    setError('');
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google' });
    if (error) {
      setError(error.message || 'Could not sign up with Google.');
      setLoading(false);
    }
  };

  const handleEmailSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < MIN_LENGTH) return setError(`Use at least ${MIN_LENGTH} characters for your account password.`);
    if (password !== confirmPassword) return setError('Passwords don’t match.');

    setLoading(true);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: name.trim() } },
    });
    if (error) {
      setError(error.message);
      setLoading(false);
      return;
    }
    // With email confirmation on, there's no session yet: tell the user what to do.
    if (!data.session) {
      setCheckEmail(true);
      setLoading(false);
    }
    // Otherwise AuthContext picks up the session and this page redirects.
  };

  if (checkEmail) {
    return (
      <AuthShell title="Check your email" footer={<Link to="/login" className="font-semibold text-secure-300 no-underline">Back to sign in</Link>}>
        <div className="flex gap-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-secure-400/10 text-secure-300"><MailCheck size={22} aria-hidden="true" /></span>
          <p className="m-0 text-[15px] text-slate-300">
            We sent a confirmation link to <strong className="text-white">{email}</strong>. Open it to activate your account, then sign in and create your master password.
          </p>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Create your free vault"
      subtitle="Free during early access. No credit card."
      footer={<>Already have an account? <Link to="/login" className="font-semibold text-secure-300 no-underline hover:text-secure-200">Sign in</Link></>}
    >
      <GoogleButton onClick={handleGoogleSignup} disabled={loading} label="Sign up with Google" />
      <form onSubmit={handleEmailSignup} className="space-y-5">
        <Field label="Your name">
          {(p) => <TextInput {...p} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Alex Morgan" />}
        </Field>
        <Field label="Work email">
          {(p) => <TextInput {...p} type="email" required autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@agency.com" />}
        </Field>
        <Field
          label="Account password"
          hint={password ? ['Very weak', 'Weak', 'Okay', 'Strong', 'Very strong'][score] + ` · at least ${MIN_LENGTH} characters` : `Used to sign in. At least ${MIN_LENGTH} characters.`}
        >
          {(p) => <PasswordInput {...p} required minLength={MIN_LENGTH} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />}
        </Field>
        <Field label="Confirm account password" error={mismatch ? 'Passwords don’t match.' : undefined}>
          {(p) => <PasswordInput {...p} required autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />}
        </Field>
        <Notice tone="blue">
          After signing up you’ll create a separate <strong>master password</strong> that encrypts your vault. Make it different from this one: we never see the master password.
        </Notice>
        {error && <Notice tone="red">{error}</Notice>}
        <Button type="submit" variant="primary" size="lg" block loading={loading}>Create account</Button>
        <p className="m-0 text-center text-xs text-slate-400">
          By continuing you agree to the <Link to="/legal" className="text-slate-300 underline">terms and privacy policy</Link>.
        </p>
      </form>
    </AuthShell>
  );
}
