import React, { useState } from 'react';
import { supabase } from '../lib/supabase';
import { Credential } from '../lib/vault';
import { findRecipient, notifyShares, shareCredential } from '../lib/sharing';
import { Lock, Send } from 'lucide-react';
import { Button, Field, Notice, TextInput } from './ui';

export function ShareCredentialForm({ credential, onSuccess }: { credential: Credential, onSuccess: () => void }) {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleShare = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');
    setSuccess('');
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');
      const recipient = await findRecipient(email, user.email);
      const shareId = await shareCredential(credential, recipient);
      // The Edge Function derives the recipient from the share, not from the browser.
      const emailed = await notifyShares([shareId]);

      setSuccess(
        !emailed
          ? `Shared with ${email}. The email notification couldn't be sent, so let them know it's in their Inbox.`
          : `Shared with ${email}. It's waiting in their Inbox.`
      );
      setEmail('');
      onSuccess();
    } catch (err) {
      setError((err as Error).message || 'Failed to share credential');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleShare} className="space-y-5">
      {error && <Notice tone="red">{error}</Notice>}
      {success && <Notice tone="green">{success}</Notice>}

      <Field label="Recipient's email" hint="They need a VaultGuru account with an unlocked vault.">
        {(props) => <TextInput {...props} required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="colleague@company.com" />}
      </Field>

      <p className="m-0 flex gap-2 text-xs leading-relaxed text-slate-400">
        <Lock size={14} className="mt-0.5 shrink-0 text-secure-300" aria-hidden="true" />
        Encrypted on this device with a one-time key that only the recipient's private key can open. VaultGuru never sees the contents.
      </p>

      <Button type="submit" variant="primary" icon={Send} loading={isLoading} block>
        {isLoading ? 'Encrypting and sharing...' : 'Share securely'}
      </Button>
    </form>
  );
}
