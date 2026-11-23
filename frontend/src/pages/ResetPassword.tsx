import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, Lock } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase } from '../lib/supabase';
import { AuthShell } from '../components/AuthShell';
import { Button, Field, Notice, PasswordInput } from '../components/ui';

export default function ResetPassword() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const navigate = useNavigate();

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setSuccess(true);
      toast.success('Account password updated successfully!');
      setTimeout(() => navigate('/login'), 2500);
    } catch (err) {
      setError((err as Error).message || 'Failed to update password. Your reset link may have expired.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Set new password"
      subtitle="Enter a new password for your VaultGuru account."
      footer={<Link to="/login" className="font-semibold text-secure-300 no-underline hover:text-secure-200">Back to sign in</Link>}
    >
      {success ? (
        <div className="space-y-4">
          <Notice tone="green">
            <span className="flex items-center gap-2">
              <CheckCircle2 size={18} className="text-secure-300 shrink-0" />
              Password updated successfully! Redirecting to sign in...
            </span>
          </Notice>
          <Button variant="primary" block onClick={() => navigate('/login')}>
            Continue to sign in
          </Button>
        </div>
      ) : (
        <form onSubmit={handleUpdatePassword} className="space-y-5">
          <Field label="New account password">
            {(p) => (
              <PasswordInput
                {...p}
                required
                autoFocus
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
              />
            )}
          </Field>

          <Field label="Confirm new password">
            {(p) => (
              <PasswordInput
                {...p}
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm your password"
              />
            )}
          </Field>

          {error && <Notice tone="red">{error}</Notice>}

          <Button type="submit" variant="primary" size="lg" block icon={Lock} loading={loading}>
            Update password
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
