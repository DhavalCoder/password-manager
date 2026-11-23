// lib/vault.ts
// Vault session + credential (de)serialization. Everything secret is
// encrypted/decrypted here, in the browser; Supabase only ever sees ciphertext.

import type { User } from '@supabase/supabase-js';
import { get as idbGet, set as idbSet } from 'idb-keyval';
import { migrateLegacyTaxonomy } from './taxonomy';
import { supabase } from './supabase';
import {
  decryptDataV1,
  decryptItemDataV2,
  deriveKeyEncryptionKey,
  encryptItemData,
  exportPublicKey,
  generateRsaKeyPair,
  generateSalt,
  generateVaultKey,
  unwrapPrivateKey,
  unwrapVaultKey,
  wrapPrivateKey,
  wrapVaultKey,
} from './crypto';

export class WrongMasterPasswordError extends Error {
  constructor() {
    super('Incorrect master password.');
    this.name = 'WrongMasterPasswordError';
  }
}

export interface VaultSession {
  vaultKey: CryptoKey;
  privateKey: CryptoKey;
}

export type CredentialType = 'password' | 'api_key' | 'key' | 'secure_note';

export const CREDENTIAL_TYPES: { value: CredentialType; label: string }[] = [
  { value: 'password', label: 'Password' },
  { value: 'api_key', label: 'API Key' },
  { value: 'key', label: 'Key / Token' },
  { value: 'secure_note', label: 'Secure Note' },
];

/** The decrypted, in-memory shape of a credential. */
export interface Credential {
  id: string;
  title: string;
  username: string;
  password: string;
  apiKey: string;
  secretKey: string;
  phone: string;
  url: string;
  notes: string;
  totpSecret: string;
  type: CredentialType;
  categoryId: string | null;
  clientId: string | null;
  /** Set for team-vault items (encrypted with the team key, not the personal one). */
  vaultId: string | null;
  isFavorite: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string | null;
  /** Set when this record could not be decrypted with the current key. */
  decryptError?: boolean;
}

export type CredentialFields = Pick<
  Credential,
  'title' | 'username' | 'password' | 'apiKey' | 'secretKey' | 'phone' | 'url' | 'notes' | 'totpSecret'
>;

// Database column for each encrypted field.
const ENCRYPTED_COLUMNS: Record<keyof CredentialFields, string> = {
  title: 'encrypted_title',
  username: 'encrypted_username',
  password: 'encrypted_password',
  apiKey: 'encrypted_api_key',
  secretKey: 'encrypted_secret_key',
  phone: 'encrypted_phone',
  url: 'encrypted_url',
  notes: 'notes',
  totpSecret: 'encrypted_totp_secret',
};

const normalizeType = (value: unknown): CredentialType => {
  if (value === 'note') return 'secure_note';
  return CREDENTIAL_TYPES.some((t) => t.value === value) ? (value as CredentialType) : 'password';
};

// --- Key management -------------------------------------------------------

async function fetchUserKeys(userId: string) {
  const { data, error } = await supabase
    .from('user_keys')
    .select('salt, wrapped_vault_key, wrapped_private_key')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data as { salt: string; wrapped_vault_key: string; wrapped_private_key: string | null } | null;
}

/** True once the user has created a master password (i.e. has wrapped keys). */
export async function hasVault(userId: string): Promise<boolean> {
  return (await fetchUserKeys(userId)) !== null;
}

async function unwrapWithPassword(userId: string, password: string) {
  const keys = await fetchUserKeys(userId);
  if (!keys) throw new Error('No vault exists for this account yet.');
  const kek = await deriveKeyEncryptionKey(password, keys.salt);
  try {
    return { keys, vaultKey: await unwrapVaultKey(keys.wrapped_vault_key, kek) };
  } catch {
    // AES-GCM authentication failure: the KEK (password) is wrong.
    throw new WrongMasterPasswordError();
  }
}

async function publishPublicKey(user: User, publicKey: CryptoKey) {
  const { error } = await supabase
    .from('profiles')
    .upsert({ id: user.id, email: user.email, public_key: await exportPublicKey(publicKey) });
  if (error) throw error;
}

/** Unlocks an existing vault. Throws WrongMasterPasswordError on a bad password. */
export async function unlockVault(user: User, password: string): Promise<VaultSession> {
  const { keys, vaultKey } = await unwrapWithPassword(user.id, password);

  let privateKey: CryptoKey;
  if (keys.wrapped_private_key) {
    privateKey = await unwrapPrivateKey(keys.wrapped_private_key, vaultKey);
  } else {
    // Accounts created before sharing existed get a key pair on first unlock.
    const pair = await generateRsaKeyPair();
    const { error } = await supabase
      .from('user_keys')
      .update({ wrapped_private_key: await wrapPrivateKey(pair.privateKey, vaultKey) })
      .eq('user_id', user.id);
    if (error) throw error;
    await publishPublicKey(user, pair.publicKey);
    privateKey = pair.privateKey;
  }

  // Legacy v1 rows were encrypted with a key derived directly from the
  // password. Re-encrypt them now, while we still hold the password, so no
  // other part of the app ever needs it.
  await migrateLegacyCredentials(user.id, password, vaultKey);
  // Plaintext category/folder names from before Phase 2 become encrypted
  // categories/clients. Never blocks unlocking.
  await migrateLegacyTaxonomy(user.id, vaultKey).catch((err) => console.error('Category migration skipped', err));

  return { vaultKey, privateKey };
}

/** Creates the vault for a user who has never set a master password. */
export async function createVault(user: User, password: string): Promise<VaultSession> {
  if (await hasVault(user.id)) throw new Error('A vault already exists for this account.');

  const salt = generateSalt();
  const kek = await deriveKeyEncryptionKey(password, salt);
  const vaultKey = await generateVaultKey();
  const pair = await generateRsaKeyPair();

  const { error } = await supabase.from('user_keys').insert({
    user_id: user.id,
    salt,
    wrapped_vault_key: await wrapVaultKey(vaultKey, kek),
    wrapped_private_key: await wrapPrivateKey(pair.privateKey, vaultKey),
    enc_version: 2,
  });
  if (error) throw error;
  await publishPublicKey(user, pair.publicKey);

  return { vaultKey, privateKey: pair.privateKey };
}

/** Checks a master password without changing any state. */
export async function verifyMasterPassword(userId: string, password: string): Promise<boolean> {
  try {
    await unwrapWithPassword(userId, password);
    return true;
  } catch (err) {
    if (err instanceof WrongMasterPasswordError) return false;
    throw err;
  }
}

/** Re-wraps the vault key under a new master password. Item data is untouched. */
export async function changeMasterPassword(userId: string, currentPassword: string, newPassword: string) {
  const { vaultKey } = await unwrapWithPassword(userId, currentPassword);
  const salt = generateSalt();
  const kek = await deriveKeyEncryptionKey(newPassword, salt);
  const { error } = await supabase
    .from('user_keys')
    .update({ salt, wrapped_vault_key: await wrapVaultKey(vaultKey, kek) })
    .eq('user_id', userId);
  if (error) throw error;
}

async function migrateLegacyCredentials(userId: string, password: string, vaultKey: CryptoKey) {
  const { data, error } = await supabase
    .from('credentials')
    .select('id, title, username, access_url, password_hash, notes')
    .eq('owner_id', userId)
    .or('enc_version.is.null,enc_version.lt.2');
  if (error || !data?.length) return;

  for (const row of data) {
    const decryptV1 = async (value: string | null) => {
      if (!value) return '';
      const plain = await decryptDataV1(value, password);
      if (plain === 'Decryption Failed - Wrong Key') throw new Error('v1 decrypt failed');
      return plain;
    };
    try {
      const update = {
        title: null,
        username: null,
        access_url: null,
        password_hash: null,
        encrypted_title: await encryptItemData(row.title || 'Untitled', vaultKey),
        encrypted_username: await encryptItemData(row.username || '', vaultKey),
        encrypted_url: await encryptItemData(row.access_url || '', vaultKey),
        encrypted_password: await encryptItemData(await decryptV1(row.password_hash), vaultKey),
        notes: await encryptItemData(await decryptV1(row.notes), vaultKey),
        enc_version: 2,
      };
      const { error: updateError } = await supabase.from('credentials').update(update).eq('id', row.id);
      if (updateError) console.error('Legacy migration failed for', row.id, updateError);
    } catch (err) {
      // Leave the row as-is; it will surface as undecryptable rather than be lost.
      console.error('Legacy migration skipped for', row.id, err);
    }
  }
}

// --- Credential (de)serialization -----------------------------------------

type CredentialRow = Record<string, any>;

export async function decryptCredential(row: CredentialRow, vaultKey: CryptoKey): Promise<Credential> {
  const base: Credential = {
    id: row.id,
    title: row.title || 'Untitled',
    username: '',
    password: '',
    apiKey: '',
    secretKey: '',
    phone: '',
    url: '',
    notes: '',
    totpSecret: '',
    type: normalizeType(row.credential_type),
    categoryId: row.category_id ?? null,
    clientId: row.client_id ?? null,
    vaultId: row.vault_id ?? null,
    isFavorite: !!row.is_favorite,
    deletedAt: row.deleted_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at ?? null,
  };

  if (row.enc_version !== 2) return { ...base, decryptError: true };

  try {
    for (const [field, column] of Object.entries(ENCRYPTED_COLUMNS) as [keyof CredentialFields, string][]) {
      if (row[column]) base[field] = await decryptItemDataV2(row[column], vaultKey);
    }
    if (!base.title) base.title = 'Untitled';
    return base;
  } catch {
    return { ...base, title: 'Unreadable record', decryptError: true };
  }
}

/** Builds the encrypted column payload for an insert or update. */
export async function encryptCredentialFields(fields: CredentialFields, vaultKey: CryptoKey) {
  const payload: Record<string, string | null | number> = {
    // Never retain secrets in the legacy plaintext columns.
    title: null,
    username: null,
    access_url: null,
    password_hash: null,
    enc_version: 2,
  };
  for (const [field, column] of Object.entries(ENCRYPTED_COLUMNS) as [keyof CredentialFields, string][]) {
    payload[column] = await encryptItemData(fields[field] ?? '', vaultKey);
  }
  return payload;
}

/**
 * Loads and decrypts every credential the user owns. The encrypted rows are
 * cached in IndexedDB so the vault still opens offline (ciphertext only).
 */
export async function loadCredentials(
  userId: string,
  vaultKey: CryptoKey,
): Promise<{ credentials: Credential[]; fromCache: boolean }> {
  const cacheKey = `vault_cache_${userId}`;
  let rows: CredentialRow[];
  let fromCache = false;
  try {
    // Personal vault only: team-vault items are encrypted with the team key.
    const { data, error } = await supabase.from('credentials').select('*').eq('owner_id', userId).is('vault_id', null);
    if (error) throw error;
    rows = data || [];
    await idbSet(cacheKey, rows).catch(() => undefined);
  } catch (err) {
    const cached = await idbGet<CredentialRow[]>(cacheKey).catch(() => undefined);
    if (!cached) throw err;
    rows = cached;
    fromCache = true;
  }
  return { credentials: await Promise.all(rows.map((row) => decryptCredential(row, vaultKey))), fromCache };
}

/** The JSON payload format used for one-off shares (must stay stable for recipients). */
export const toSharePayload = (c: CredentialFields, extra?: { folderName?: string }) => ({
  title: c.title,
  username: c.username,
  password: c.password,
  api_key: c.apiKey,
  secret_key: c.secretKey,
  phone: c.phone,
  url: c.url,
  notes: c.notes,
  totp_secret: c.totpSecret,
  ...(extra?.folderName ? { folder_name: extra.folderName } : {}),
});
