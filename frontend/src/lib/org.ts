// lib/org.ts
// Organization (superadmin console) data + crypto. The organization has an RSA
// key pair; each superadmin holds the org private key wrapped (hybrid RSA+AES)
// with their own public key.

import { supabase } from './supabase';
import {
  exportPrivateKey,
  exportPublicKey,
  generateRsaKeyPair,
  hybridDecryptWithPrivateKey,
  hybridEncryptWithPublicKey,
  importPublicKey,
} from './crypto';

export interface OrgMember {
  id: string; // user_id
  email: string;
  role: string;
  joined: string;
  publicKey: string | null;
}

export interface Membership {
  orgId: string;
  role: string;
  wrappedOrgKey: string;
}

export interface AuditEntry {
  id: string;
  action: string;
  createdAt: string;
  actorId: string | null;
  targetId: string | null;
}

/** The caller's org membership, or null if they're not in an organization. */
export async function loadMembership(userId: string): Promise<Membership | null> {
  const { data, error } = await supabase
    .from('org_members')
    .select('org_id, role, wrapped_org_key')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data ? { orgId: data.org_id, role: data.role, wrappedOrgKey: data.wrapped_org_key } : null;
}

export async function loadMembers(orgId: string): Promise<OrgMember[]> {
  const { data: rows, error } = await supabase.from('org_members').select('user_id, role, created_at').eq('org_id', orgId);
  if (error) throw error;
  if (!rows?.length) return [];
  const { data: profiles, error: profileError } = await supabase.from('profiles').select('id, email, public_key').in('id', rows.map((r) => r.user_id));
  if (profileError) throw profileError;
  return rows
    .map((r) => {
      const p = profiles?.find((x) => x.id === r.user_id);
      return { id: r.user_id, email: p?.email ?? 'Unknown', role: r.role, joined: r.created_at, publicKey: p?.public_key ?? null };
    })
    .sort((a, b) => Number(b.role === 'superadmin') - Number(a.role === 'superadmin') || a.email.localeCompare(b.email));
}

export async function loadAuditLog(orgId: string): Promise<AuditEntry[]> {
  const { data, error } = await supabase
    .from('organization_audit_logs')
    .select('id, action, created_at, actor_user_id, target_user_id')
    .eq('org_id', orgId)
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data || []).map((r) => ({ id: r.id, action: r.action, createdAt: r.created_at, actorId: r.actor_user_id, targetId: r.target_user_id }));
}

/**
 * Creates the organization and makes the caller its first superadmin. Requires
 * the caller's own key pair (i.e. an unlocked vault), so the org key is never
 * wrapped for a key nobody holds.
 */
export async function createOrganization(userId: string, name: string) {
  const { data: profile, error } = await supabase.from('profiles').select('public_key').eq('id', userId).single();
  if (error || !profile?.public_key) throw new Error('Your sharing key is missing. Unlock your vault once, then try again.');

  const orgKeys = await generateRsaKeyPair();
  const wrappedOrgKey = await hybridEncryptWithPublicKey(
    await importPublicKey(profile.public_key),
    await exportPrivateKey(orgKeys.privateKey),
  );
  const { error: rpcError } = await supabase.rpc('create_organization', {
    p_name: name.trim(),
    p_public_key: await exportPublicKey(orgKeys.publicKey),
    p_wrapped_org_key: wrappedOrgKey,
  });
  if (rpcError) throw rpcError;
}

/** True when the caller has a verified authenticator (TOTP) factor. */
export async function hasVerifiedTotp() {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw error;
  return (data?.totp.length ?? 0) > 0;
}

/**
 * Removes half-finished authenticator enrollments (never verified, so they
 * never protected anything). Left behind, they can block a fresh enrollment.
 */
export async function clearUnverifiedTotp() {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw error;
  for (const f of data?.all ?? []) {
    if (f.factor_type === 'totp' && f.status === 'unverified') await supabase.auth.mfa.unenroll({ factorId: f.id });
  }
}

/** Verifies a TOTP code for the caller's first verified factor (step-up to AAL2). */
export async function verifyTotpStepUp(code: string) {
  const { data: factors, error } = await supabase.auth.mfa.listFactors();
  if (error) throw error;
  const factor = factors?.totp[0];
  if (!factor) throw new Error('Set up an authenticator app first (Two-factor tab).');
  const challenge = await supabase.auth.mfa.challenge({ factorId: factor.id });
  if (challenge.error) throw challenge.error;
  const verify = await supabase.auth.mfa.verify({ factorId: factor.id, challengeId: challenge.data.id, code });
  if (verify.error) throw verify.error;
}

/** Re-wraps the org private key for `target` and promotes them atomically. */
export async function promoteToSuperadmin(membership: Membership, privateKey: CryptoKey, target: OrgMember) {
  if (!target.publicKey) throw new Error(`${target.email} hasn't set up their vault yet.`);
  const orgPrivateKey = await hybridDecryptWithPrivateKey(privateKey, membership.wrappedOrgKey);
  const wrapped = await hybridEncryptWithPublicKey(await importPublicKey(target.publicKey), orgPrivateKey);
  const { error } = await supabase.rpc('promote_to_superadmin', {
    p_org_id: membership.orgId,
    p_target_user_id: target.id,
    p_wrapped_org_key: wrapped,
  });
  if (error) throw error;
}

// PGRST202: the database function doesn't exist yet (migration not applied).
const needsMigration = (error: { code?: string }) =>
  error.code === 'PGRST202' ? new Error('Member management needs the latest database update (migration 20261013000003).') : error;

/** Adds an existing VaultGuru user to the organization (superadmin + AAL2, enforced by the database). */
export async function addOrgMember(orgId: string, email: string, role: 'admin' | 'user') {
  const { error } = await supabase.rpc('add_org_member', { p_org_id: orgId, p_email: email.trim(), p_role: role });
  if (error) throw needsMigration(error);
}

export async function removeOrgMember(orgId: string, userId: string) {
  const { error } = await supabase.rpc('remove_org_member', { p_org_id: orgId, p_user_id: userId });
  if (error) throw needsMigration(error);
}

export async function demoteSuperadmin(orgId: string, targetId: string) {
  const { error } = await supabase.rpc('demote_superadmin', { p_org_id: orgId, p_target_user_id: targetId });
  if (error) throw error;
}
