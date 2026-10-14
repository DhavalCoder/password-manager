// Folder view helpers: every client and category is a "folder" whose items
// are shown grouped by type (Dashboard) and summarized on folder cards
// (Clients / Categories pages).
import type { Credential, CredentialType } from './vault';
import { identifyKey } from './keyFormats';
import { platformFromTitle, splitTitle } from './services';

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

// --- Collections: items grouped by the service they belong to -------------


const hostLabel = (url: string) => {
  try { return new URL(url.includes('://') ? url : `https://${url}`).hostname.replace(/^www\./, ''); } catch { return ''; }
};

/**
 * Which service an item belongs to: from its key's format first ("rzp_live_…"
 * is Razorpay), then the platform its title names, then its website.
 */
export function serviceOf(c: Pick<Credential, 'title' | 'url' | 'password' | 'apiKey' | 'secretKey'>): string {
  for (const value of [c.apiKey, c.secretKey, c.password]) {
    const match = value ? identifyKey(value) : null;
    if (match && match.service !== 'Private key') return match.service;
  }
  return platformFromTitle(splitTitle(c.title).title) || hostLabel(c.url) || '';
}

/** Items grouped by service, biggest collections first; unknown services last as "Other". */
export function groupByService<T extends Pick<Credential, 'title' | 'url' | 'password' | 'apiKey' | 'secretKey'>>(items: T[]) {
  const groups = new Map<string, { name: string; items: T[] }>();
  for (const item of items) {
    const name = serviceOf(item);
    const key = name.toLowerCase().replace(/[^a-z0-9]/g, '') || '~other';
    if (!groups.has(key)) groups.set(key, { name: name || 'Other', items: [] });
    groups.get(key)!.items.push(item);
  }
  return [...groups.entries()]
    .sort(([a, x], [b, y]) => Number(a === '~other') - Number(b === '~other') || y.items.length - x.items.length || x.name.localeCompare(y.name))
    .map(([, g]) => g);
}
