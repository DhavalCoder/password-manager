// End-to-end encrypted sharing: each shared item is encrypted with a one-time
// key that only the recipient's private key can unwrap. Used for single items
// and whole folders.
import { supabase } from './supabase';
import { encryptItemData, encryptWithPublicKey, generateVaultKey, importPublicKey } from './crypto';
import { Credential, toSharePayload } from './vault';

export type Recipient = { id: string; publicKey: CryptoKey };

/** Looks up a VaultGuru user who can receive shares (has an initialized vault). */
export async function findRecipient(email: string, ownEmail?: string | null): Promise<Recipient> {
  const clean = email.trim().toLowerCase();
  if (ownEmail && clean === ownEmail.toLowerCase()) throw new Error('You cannot share with yourself.');
  const { data, error } = await supabase.rpc('get_sharing_recipient', { p_email: clean }).maybeSingle();
  if (error) throw error;
  const profile = data as { id: string; public_key: string } | null;
  if (!profile?.public_key) throw new Error(`${clean} doesn't have a VaultGuru vault yet. Invite them first, then share.`);
  return { id: profile.id, publicKey: await importPublicKey(profile.public_key) };
}

/** Encrypts one item for the recipient and creates the share. Returns the share id. */
export async function shareCredential(credential: Credential, recipient: Recipient, extra?: { folderName?: string }): Promise<string> {
  const itemKey = await generateVaultKey();
  const encryptedData = await encryptItemData(JSON.stringify(toSharePayload(credential, extra)), itemKey);
  const raw = await crypto.subtle.exportKey('raw', itemKey);
  const wrappedItemKey = await encryptWithPublicKey(recipient.publicKey, btoa(String.fromCharCode(...new Uint8Array(raw))));
  const { data: shareId, error } = await supabase.rpc('create_credential_share', {
    p_recipient_id: recipient.id,
    p_credential_id: credential.id,
    p_encrypted_item_data: encryptedData,
    p_wrapped_item_key: wrappedItemKey,
  });
  if (error) throw error;
  return shareId as string;
}

/** Emails the recipient once for all these shares. Returns false if the email couldn't be sent. */
export async function notifyShares(shareIds: string[]) {
  if (!shareIds.length) return false;
  const { error } = await supabase.functions.invoke('send-share-email', { body: { shareIds } });
  return !error;
}
