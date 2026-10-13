import React, { useState } from 'react';
import { supabase } from '../lib/supabase';
import { generateVaultKey, encryptItemData, importPublicKey, encryptWithPublicKey } from '../lib/crypto';

export function ShareCredentialForm({ credential, onSuccess }: { credential: any, onSuccess: () => void }) {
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
        .rpc('get_sharing_recipient', { p_email: email })
        .maybeSingle();
      const profile = recipientData as { id: string; public_key: string } | null;
      if (profileErr) throw profileErr;
      if (!profile?.public_key) throw new Error(`User with email ${email} is not registered or has not initialized their vault.`);

      // 2. Generate a random Item Key for this specific share
      const itemKey = await generateVaultKey();
      
      // 3. Encrypt the credential data with the Item Key
      const rawData = JSON.stringify({
        title: credential.title,
        username: credential.username,
        password: credential.password_hash, // It's decrypted in memory
        api_key: credential.api_key,
        secret_key: credential.secret_key,
        phone: credential.phone,
        url: credential.access_url,
        notes: credential.notes,
        totp_secret: credential.totp_secret
      });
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
          ? `Credential shared with ${email}, but the email notification could not be sent.`
          : `Credential shared with ${email} securely!`
      );
      setTimeout(onSuccess, 1500);
    } catch (err: any) {
      setError(err.message || 'Failed to share credential');
    } finally {
      setIsLoading(false);
    }
  };

  const inputClass = "w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-white/40 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all text-sm backdrop-blur-sm";
  const labelClass = "text-xs font-medium text-white/70 block mb-1.5";

  return (
    <form onSubmit={handleShare} className="space-y-5">
      {error && <div className="p-4 rounded-xl border border-red-500/30 bg-red-500/10 text-red-200 text-sm backdrop-blur-md">{error}</div>}
      {success && <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-200 text-sm backdrop-blur-md">{success}</div>}
      
      <div>
        <label className={labelClass}>Share with Email</label>
        <input required type="email" value={email} onChange={e => setEmail(e.target.value)} className={inputClass} placeholder="colleague@example.com" />
      </div>
      
      <p className="text-[10px] text-white/40 leading-relaxed font-mono mt-2">
        Zero-Knowledge Guarantee: The credential will be encrypted locally with a one-time Item Key, which is then encrypted using the recipient's RSA Public Key.
      </p>

      <button disabled={isLoading} type="submit" className="w-full py-3.5 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-600 hover:to-purple-600 text-white font-medium text-sm transition-all shadow-lg shadow-indigo-500/25 disabled:opacity-50 mt-6 cursor-pointer">
        {isLoading ? 'Encrypting & Sharing...' : 'Securely Share'}
      </button>
    </form>
  );
}
