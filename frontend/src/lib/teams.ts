// lib/teams.ts
// Team (shared) vaults. Each team has one AES key; every member holds a copy
// wrapped with their RSA public key. Items are encrypted with the team key.

import { supabase, logActivity } from './supabase';
import {
  decryptWithPrivateKey,
  encryptWithPublicKey,
  generateVaultKey,
  importPublicKey,
} from './crypto';
import { Credential, CredentialFields, decryptCredential, encryptCredentialFields } from './vault';

export type TeamRole = 'owner' | 'admin' | 'member';

export interface Team {
  id: string;
  name: string;
  role: TeamRole;
  wrappedKey: string;
  /** Someone left or was removed and the key hasn't been rotated yet. */
  keyRotationNeeded: boolean;
}

export interface TeamMember {
  id: string;
  userId: string;
  role: TeamRole;
  email: string;
}

export const canManageItems = (role: TeamRole) => role === 'owner' || role === 'admin';

const b64 = (bytes: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(bytes)));

/** Wraps a raw team key for one user (same format as the original invite flow). */
async function wrapForPublicKey(teamKey: CryptoKey, publicKeyB64: string) {
  const raw = b64(await crypto.subtle.exportKey('raw', teamKey));
  return encryptWithPublicKey(await importPublicKey(publicKeyB64), raw);
}

export async function unwrapTeamKey(wrapped: string, privateKey: CryptoKey): Promise<CryptoKey> {
  const raw = await decryptWithPrivateKey(privateKey, wrapped);
  return crypto.subtle.importKey('raw', Uint8Array.from(atob(raw), (c) => c.charCodeAt(0)), 'AES-GCM', true, ['encrypt', 'decrypt']);
}

export async function loadTeams(userId: string): Promise<Team[]> {
  const { data, error } = await supabase
    .from('vault_members')
    .select('role, wrapped_vault_key, shared_vaults!inner(id, name, key_rotation_needed)')
    .eq('user_id', userId);
  if (error) throw error;
  return (data || [])
    .map((m: any) => ({
      id: m.shared_vaults.id,
      name: m.shared_vaults.name,
      role: m.role,
      wrappedKey: m.wrapped_vault_key,
      keyRotationNeeded: !!m.shared_vaults.key_rotation_needed,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function createTeam(userId: string, name: string) {
  const { data: profile, error } = await supabase.from('profiles').select('public_key').eq('id', userId).single();
  if (error || !profile?.public_key) throw new Error('Your sharing key is missing. Lock and unlock your vault, then try again.');
  const teamKey = await generateVaultKey();
  const { data: id, error: rpcError } = await supabase.rpc('create_shared_vault', {
    p_name: name.trim(),
    p_wrapped_vault_key: await wrapForPublicKey(teamKey, profile.public_key),
  });
  if (rpcError) throw rpcError;
  logActivity('Created Team', 'team', id as string);
  return id as string;
}

export async function loadTeamItems(teamId: string, teamKey: CryptoKey): Promise<Credential[]> {
  const { data, error } = await supabase.from('credentials').select('*').eq('vault_id', teamId).is('deleted_at', null);
  if (error) throw error;
  const items = await Promise.all((data || []).map((row) => decryptCredential(row, teamKey)));
  return items.sort((a, b) => a.title.localeCompare(b.title));
}

export async function loadMembers(teamId: string): Promise<TeamMember[]> {
  const { data, error } = await supabase.rpc('get_vault_members', { p_vault_id: teamId });
  if (error) throw error;
  return (data || []).map((m: any) => ({ id: m.id, userId: m.user_id, role: m.role, email: m.email }));
}

export async function inviteMember(teamId: string, teamKey: CryptoKey, email: string, role: Exclude<TeamRole, 'owner'>) {
  const { data, error } = await supabase.rpc('get_sharing_recipient', { p_email: email.trim().toLowerCase() }).maybeSingle();
  if (error) throw error;
  const recipient = data as { id: string; public_key: string } | null;
  if (!recipient?.public_key) {
    throw new Error(`${email} hasn't set up VaultGuru yet. They need to sign up and create their master password first.`);
  }
  const { error: insertError } = await supabase.from('vault_members').insert({
    vault_id: teamId,
    user_id: recipient.id,
    role,
    wrapped_vault_key: await wrapForPublicKey(teamKey, recipient.public_key),
  });
  if (insertError) {
    if (insertError.code === '23505') throw new Error(`${email} is already in this team.`);
    throw insertError;
  }
  logActivity('Added Team Member', 'team', teamId, { role });
}

/**
 * Removes a member, then rotates the team key so the removed person's copy of
 * the old key can no longer decrypt anything. Rotation is atomic server-side.
 */
export async function removeMemberAndRotate(teamId: string, oldKey: CryptoKey, member: TeamMember) {
  const { error } = await supabase.from('vault_members').delete().eq('id', member.id);
  if (error) throw error;
  await rotateTeamKey(teamId, oldKey);
  logActivity('Removed Team Member', 'team', teamId);
}

/** Leaving can't rotate the key (only managers can); the database flags the team instead. */
export async function leaveTeam(teamId: string, membershipId: string) {
  const { error } = await supabase.from('vault_members').delete().eq('id', membershipId);
  if (error) throw error;
  logActivity('Left Team', 'team', teamId);
}

export async function rotateTeamKey(teamId: string, oldKey: CryptoKey): Promise<CryptoKey> {
  const newKey = await generateVaultKey();

  // Re-encrypt every item (including trashed ones) with the new key.
  const { data: rows, error } = await supabase.from('credentials').select('*').eq('vault_id', teamId);
  if (error) throw error;
  const items = await Promise.all((rows || []).map(async (row) => {
    const c = await decryptCredential(row, oldKey);
    if (c.decryptError) throw new Error(`Item ${row.id} can't be decrypted with the current team key; rotation aborted.`);
    const fields: CredentialFields = c;
    const { title: _t, username: _u, access_url: _a, password_hash: _p, enc_version: _e, ...encrypted } = await encryptCredentialFields(fields, newKey);
    return { id: row.id, ...encrypted };
  }));

  // Wrap the new key for every remaining member.
  const members = await loadMembers(teamId);
  const { data: profiles, error: profileError } = await supabase.from('profiles').select('id, public_key').in('id', members.map((m) => m.userId));
  if (profileError) throw profileError;
  const memberKeys = await Promise.all(members.map(async (m) => {
    const pk = profiles?.find((p) => p.id === m.userId)?.public_key;
    if (!pk) throw new Error(`${m.email} has no sharing key; rotation aborted.`);
    return { user_id: m.userId, wrapped_vault_key: await wrapForPublicKey(newKey, pk) };
  }));

  const { error: rpcError } = await supabase.rpc('rotate_vault_key', { p_vault_id: teamId, p_items: items, p_member_keys: memberKeys });
  if (rpcError) throw rpcError;
  return newKey;
}
