import React, { useState } from 'react';
import { Lock, Send } from 'lucide-react';
import { logActivity } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { Credential } from '../../lib/vault';
import { findRecipient, notifyShares, shareCredential } from '../../lib/sharing';
import { Modal } from '../Modal';
import { Button, Field, Notice, TextInput } from '../ui';

/**
 * Shares every item in a client/category folder with one person: each item is
 * encrypted for them, lands in their Inbox, and they get one email.
 */
export function ShareFolderDialog({ folderName, items, onClose }: { folderName: string; items: Credential[]; onClose: () => void }) {
  const { user } = useAuth();
  const shareable = items.filter((c) => !c.deletedAt && !c.decryptError);
  const [email, setEmail] = useState('');
  const [progress, setProgress] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const share = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setDone('');
    try {
      const recipient = await findRecipient(email, user?.email);
      const shareIds: string[] = [];
      let failed = 0;
      for (const [i, c] of shareable.entries()) {
        setProgress(`Encrypting and sharing ${i + 1} of ${shareable.length}...`);
        try { shareIds.push(await shareCredential(c, recipient, { folderName })); } catch (err) { console.error('Share failed', err); failed++; }
      }
      if (!shareIds.length) throw new Error('Nothing could be shared. Check your connection and try again.');
      setProgress('Sending email...');
      const emailed = await notifyShares(shareIds);
      logActivity('Shared Folder', 'credential', undefined, { count: shareIds.length });
      const who = email.trim();
      setDone([
        `Shared ${shareIds.length} item${shareIds.length === 1 ? '' : 's'} with ${who}. They're in their Inbox.`,
        emailed ? 'We emailed them a link.' : "The email couldn't be sent, so let them know.",
        failed ? `${failed} item${failed === 1 ? '' : 's'} failed; share the folder again to retry.` : '',
      ].filter(Boolean).join(' '));
      setEmail('');
    } catch (err) {
      setError((err as Error).message || 'Sharing failed');
    } finally {
      setBusy(false);
      setProgress('');
    }
  };

  return (
    <Modal title={`Share "${folderName}"`} onClose={busy ? () => undefined : onClose}>
      <form onSubmit={share} className="space-y-5">
        <p className="m-0 text-sm text-slate-300">
          Gives one person all <strong className="text-white">{shareable.length} item{shareable.length === 1 ? '' : 's'}</strong> in this folder.
          They'll find them in their VaultGuru Inbox and get an email with a link. They see nothing else in your vault.
        </p>
        {error && <Notice tone="red">{error}</Notice>}
        {done && <Notice tone="green">{done}</Notice>}
        <Field label="Recipient's email" hint="They need a VaultGuru account. Items are copies: later edits aren't sent automatically.">
          {(p) => <TextInput {...p} required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="colleague@company.com" disabled={busy} />}
        </Field>
        <p className="m-0 flex gap-2 text-xs leading-relaxed text-slate-400">
          <Lock size={14} className="mt-0.5 shrink-0 text-secure-300" aria-hidden="true" />
          Each item is encrypted on this device for the recipient only. The email contains no passwords and no item or folder names.
        </p>
        {progress && <p className="m-0 text-sm text-slate-300" role="status">{progress}</p>}
        <Button type="submit" variant="primary" icon={Send} loading={busy} disabled={!shareable.length} block>
          {busy ? 'Sharing...' : `Share ${shareable.length} item${shareable.length === 1 ? '' : 's'}`}
        </Button>
      </form>
    </Modal>
  );
}
