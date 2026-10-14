// Folder view helpers: every client and category is a "folder" whose items
// are shown grouped by type (Dashboard) and summarized on folder cards
// (Clients / Categories pages).
import type { CredentialType } from './vault';

/** URL value for "items without a client / category". */
export const NONE = 'none';

export const TYPE_GROUPS: { type: CredentialType; label: string; one: string; many: string }[] = [
  { type: 'password', label: 'Passwords', one: 'password', many: 'passwords' },
  { type: 'api_key', label: 'API keys', one: 'API key', many: 'API keys' },
  { type: 'key', label: 'Secret keys & tokens', one: 'secret key', many: 'secret keys' },
  { type: 'secure_note', label: 'Secure notes', one: 'note', many: 'notes' },
];

export type TypeCounts = Record<CredentialType, number>;

export const emptyCounts = (): TypeCounts => ({ password: 0, api_key: 0, key: 0, secure_note: 0 });

/** "18 passwords · 3 API keys · 1 secret key" (empty groups left out). */
export function describeCounts(counts: TypeCounts) {
  const parts = TYPE_GROUPS.filter((g) => counts[g.type]).map((g) => `${counts[g.type]} ${counts[g.type] === 1 ? g.one : g.many}`);
  return parts.length ? parts.join(' · ') : 'Empty';
}
