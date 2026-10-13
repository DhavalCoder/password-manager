import React, { useState } from 'react';
import { supabase } from '../lib/supabase';
import { generateVaultKey, encryptItemData, importPublicKey, encryptWithPublicKey } from '../lib/crypto';
import { Credential, toSharePayload } from '../lib/vault';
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
      if (email.toLowerCase() === user.email?.toLowerCase()) throw new Error("You cannot share with yourself.");

      // 1. Resolve a specific sharing recipient without exposing the full profile directory.
      const { data: recipientData, error: profileErr } = await supabase
        .rpc('get_sharing_recipient', { p_email: email.trim().toLowerCase() })
        .maybeSingle();
      const profile = recipientData as { id: string; public_key: string } | null;
      if (profileErr) throw profileErr;
      if (!profile?.public_key) throw new Error(`User with email ${email} is not registered or has not initialized their vault.`);

      // 2. Generate a random Item Key for this specific share
      const itemKey = await generateVaultKey();
      
      // 3. Encrypt the credential data with the Item Key
      const rawData = JSON.stringify(toSharePayload(credential));
      const encryptedData = await encryptItemData(rawData, itemKey);

      // 4. Wrap the Item Key with the recipient's Public Key
      const recipientPubKey = await importPublicKey(profile.public_key);
      const exportedItemKey = await window.crypto.subtle.exportKey("raw", itemKey);
      const itemKeyBase64 = btoa(String.fromCharCode(...new Uint8Array(exportedItemKey)));
      const wrappedItemKey = await encryptWithPublicKey(recipientPubKey, itemKeyBase64);

      // 5. Create the share through an ownership-validating database function.
      const { data: shareId, error: shareError } = await supabase.rpc('create_credential_share', {
        p_recipient_id: profile.id,
        p_credential_id: credential.id,
        p_encrypted_item_data: encryptedData,
        p_wrapped_item_key: wrappedItemKey
      });
      
      if (shareError) throw shareError;

      // 6. Notify the validated share recipient. The Edge Function derives the
      // recipient from the share rather than trusting a browser-provided email.
      const { error: notificationError } = await supabase.functions.invoke('send-share-email', {
        body: { shareId }
      });

      setSuccess(
        notificationError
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
