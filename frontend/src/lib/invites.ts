// lib/invites.ts
// Invitations. An invite is only a pending email (optionally for a team); team
// access is granted later by wrapping the team key for the person once they've
// created their vault. Nobody ever needs anyone else's master password.

import { supabase, logActivity } from './supabase';
import { inviteMember, loadMembers, Team, TeamRole } from './teams';

export type InviteStatus = 'waiting' | 'ready' | 'joined';

export interface Invite {
  id: string;
  email: string;
  teamId: string | null;
  role: Exclude<TeamRole, 'owner'>;
  sentAt: string | null;
  createdAt: string;
  status: InviteStatus;
}

export type EmailOutcome =
  | { sent: true }
  | { sent: false; reason: 'not_configured' | 'recently_sent_or_not_found' | 'provider_error' | 'unknown'; detail?: string };

/** Link the invitee can use to sign up (works without email being configured). */
export const inviteLink = (email: string) => `${window.location.origin}/signup?email=${encodeURIComponent(email)}`;

export async function loadInvites(userId: string): Promise<Invite[]> {
  const { data, error } = await supabase
    .from('team_members')
    .select('id, member_email, team_id, role, invite_sent_at, created_at')
    .eq('vault_owner_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;

  // Team membership per team, fetched once per team.
  const teamIds = [...new Set((data || []).map((r) => r.team_id).filter(Boolean))] as string[];
  const memberEmails = new Map<string, Set<string>>();
  await Promise.all(teamIds.map(async (id) => {
    const members = await loadMembers(id).catch(() => []);
    memberEmails.set(id, new Set(members.map((m) => m.email.toLowerCase())));
  }));

  return Promise.all((data || []).map(async (row): Promise<Invite> => {
    const email = row.member_email.toLowerCase();
    let status: InviteStatus = 'waiting';
    if (row.team_id && memberEmails.get(row.team_id)?.has(email)) {
      status = 'joined';
    } else {
      const { data: recipient } = await supabase.rpc('get_sharing_recipient', { p_email: email }).maybeSingle();
      if ((recipient as { public_key?: string } | null)?.public_key) status = row.team_id ? 'ready' : 'joined';
    }
    return {
      id: row.id,
      email,
      teamId: row.team_id,
      role: row.role === 'admin' ? 'admin' : 'member',
      sentAt: row.invite_sent_at,
      createdAt: row.created_at,
      status,
    };
  }));
}

export async function createInvite(userId: string, email: string, teamId: string | null, role: Exclude<TeamRole, 'owner'>) {
  const clean = email.trim().toLowerCase();
  const { data, error } = await supabase
    .from('team_members')
    .insert({ vault_owner_id: userId, member_email: clean, team_id: teamId, role })
    .select('id')
    .single();
  if (error) {
    if (error.code === '23505') throw new Error(`You've already invited ${clean}. Use "Resend" in the list below.`);
    throw error;
  }
  logActivity('Invited User', 'invite', data.id, { team: !!teamId });
  return data.id as string;
}

export async function sendInviteEmail(inviteId: string): Promise<EmailOutcome> {
  const { data, error } = await supabase.functions.invoke('send-invite', { body: { inviteId } });
  if (!error) return data?.sent ? { sent: true } : { sent: false, reason: 'unknown' };
  // Non-2xx responses carry a JSON reason we can show to the user.
  const body = error.context instanceof Response ? await error.context.clone().json().catch(() => null) : null;
  const reason = body?.reason;
  if (reason === 'not_configured' || reason === 'recently_sent_or_not_found' || reason === 'provider_error') {
    return { sent: false, reason, detail: body?.detail };
  }
  return { sent: false, reason: 'unknown', detail: body?.error ?? error.message };
}

/** Adds a ready invitee to the invite's team, then clears the invite. */
export async function completeInvite(invite: Invite, team: Team, teamKey: CryptoKey) {
  await inviteMember(team.id, teamKey, invite.email, invite.role);
  await revokeInvite(invite.id);
}

export async function revokeInvite(inviteId: string) {
  const { error } = await supabase.from('team_members').delete().eq('id', inviteId);
  if (error) throw error;
}

export const describeEmailOutcome = (outcome: EmailOutcome, email: string) => {
  if (outcome.sent) return `Invitation emailed to ${email}.`;
  switch (outcome.reason) {
    case 'not_configured': return 'Email sending isn\'t set up yet. Copy the invite link and send it yourself.';
    case 'recently_sent_or_not_found': return 'An invitation was sent in the last 10 minutes. Try again later or copy the link.';
    case 'provider_error': return `The email service rejected the message${outcome.detail ? ` (${outcome.detail})` : ''}. Copy the link instead.`;
    default: return `Couldn't send the email${outcome.detail ? ` (${outcome.detail})` : ''}. Copy the link instead.`;
  }
};
