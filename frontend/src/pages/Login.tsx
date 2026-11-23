import React, { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { returnTo } from '../lib/returnTo';
import { AuthShell, GoogleButton } from '../components/AuthShell';
import { Button, Field, Notice, PasswordInput, TextInput } from '../components/ui';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { isAuthenticated } = useAuth();

  if (isAuthenticated) return <Navigate to={returnTo()} replace />;

  const handleGoogleLogin = async () => {
    setLoading(true);
    setError('');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/`,
      },
    });
    if (error) {
      setError(error.message || 'Could not sign in with Google.');
      setLoading(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setError(/invalid login credentials/i.test(error.message) ? 'That email and account password don’t match.' : error.message);
      setLoading(false);
    }
    // On success AuthContext updates and this page redirects.
  };

  return (
    <AuthShell
      title="Sign in"
      subtitle="Welcome back. You'll unlock your vault with your master password next."
      footer={<>New to VaultGuru? <Link to="/signup" className="font-semibold text-secure-300 no-underline hover:text-secure-200">Create a free vault</Link></>}
    >
      <GoogleButton onClick={handleGoogleLogin} disabled={loading} label="Continue with Google" />
      <form onSubmit={handleEmailLogin} className="space-y-5" noValidate={false}>
        <Field label="Email">
          {(p) => <TextInput {...p} type="email" required autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@agency.com" />}
        </Field>
        <Field
          label="Account password"
          aside={<Link to="/forgot-password" className="text-xs font-medium text-slate-400 no-underline hover:text-white">Forgot it?</Link>}
        >
          {(p) => <PasswordInput {...p} required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />}
        </Field>
        {error && <Notice tone="red">{error}</Notice>}
        <Button type="submit" variant="primary" size="lg" block loading={loading}>Sign in</Button>
      </form>
    </AuthShell>
  );
}
