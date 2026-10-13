// lib/history.ts
// Edit history. The database trigger stores the previous *ciphertext* on every
// content change; we decrypt it here with the same key as the credential.

import { supabase, logActivity } from './supabase';
import { decryptCredential, Credential } from './vault';

export interface HistoryVersion {
  id: string;
  createdAt: string;
  changedBy: string | null;
  credential: Credential;
  snapshot: Record<string, string | null>;
}

export async function loadHistory(credential: Credential, key: CryptoKey): Promise<HistoryVersion[]> {
  const { data, error } = await supabase
    .from('credential_history')
    .select('id, created_at, changed_by, snapshot')
    .eq('credential_id', credential.id)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return Promise.all((data || []).map(async (row: any) => ({
    id: row.id,
    createdAt: row.created_at,
    changedBy: row.changed_by,
    snapshot: row.snapshot,
    credential: await decryptCredential({ ...row.snapshot, id: credential.id, enc_version: 2, created_at: row.created_at }, key),
  })));
}

/** Restores a version. The current content is itself saved to history by the trigger. */
export async function restoreVersion(credentialId: string, version: HistoryVersion) {
  const { error } = await supabase
    .from('credentials')
    .update({ ...version.snapshot, updated_at: new Date().toISOString() })
    .eq('id', credentialId);
  if (error) throw error;
  logActivity('Restored Version', 'credential', credentialId);
}
