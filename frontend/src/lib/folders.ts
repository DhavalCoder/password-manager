// Folder view helpers: every client and category is a "folder" whose items
// are shown grouped by type (Dashboard) and summarized on folder cards
// (Clients / Categories pages).
import type { Credential, CredentialType } from './vault';
import { KeyMatch, identifyKey } from './keyFormats';
import { ServiceGroup, hostsIn, serviceByName, serviceFromHost } from './serviceCatalog';
import { nameFromTitle, platformFromTitle, splitTitle } from './services';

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

// --- Collections: items grouped by the company they belong to -------------

type Identifiable = Pick<Credential, 'title' | 'url' | 'password' | 'apiKey' | 'secretKey'> & { notes?: string };

const hostLabel = (url: string) => {
  try { return new URL(url.includes('://') ? url : `https://${url}`).hostname.replace(/^www\./, ''); } catch { return ''; }
};

// Format matches that name a technology, not a company.
const NOT_A_COMPANY = new Set(['JWT', 'Private key', 'Public key', 'PostgreSQL', 'MySQL', 'MongoDB', 'Redis', 'RabbitMQ', 'SQL Server']);

/**
 * Which company an item belongs to, from every clue it has, strongest first:
 * 1. a precise key format ("rzp_live_…" is Razorpay),
 * 2. the company its title names ("Gemini Api Key", "razorpay test acc"),
 * 3. a known host in its website, notes or a connection string,
 * 4. a family-level format (any Google "AIza…" key) when nothing better exists,
 * 5. otherwise its website's host name, or its own name ("Jpoint"), so
 *    items about the same unknown thing still collect together.
 */
export function serviceOf(c: Identifiable): string {
  let weak: KeyMatch | null = null;
  for (const value of [c.apiKey, c.secretKey, c.password]) {
    const match = value ? identifyKey(value) : null;
    if (!match) continue;
    if (!match.weak && !NOT_A_COMPANY.has(match.service)) return match.service;
    weak ??= match;
  }
  // Set at import when AI recognized the platform ("capnel" is cPanel); editable in Notes.
  const named = c.notes?.match(/^Service: (.{1,60})$/m)?.[1].trim();
  if (named) return named;
  const fromTitle = platformFromTitle(splitTitle(c.title).title);
  if (fromTitle) return fromTitle;
  for (const host of hostsIn(`${c.url} ${c.notes ?? ''}`)) {
    const svc = serviceFromHost(host);
    if (svc) return svc.name;
  }
  if (weak && !NOT_A_COMPANY.has(weak.service)) return weak.service;
  return hostLabel(c.url) || nameFromTitle(c.title);
}

/** Items grouped by company, biggest collections first; unrecognized ones last as "Other". */
export function groupByService<T extends Identifiable>(items: T[]) {
  const groups = new Map<string, { name: string; group: ServiceGroup | null; items: T[] }>();
  for (const item of items) {
    const name = serviceOf(item);
    const key = name.toLowerCase().replace(/[^a-z0-9]/g, '') || '~other';
    if (!groups.has(key)) groups.set(key, { name: name || 'Other', group: serviceByName(name)?.group ?? null, items: [] });
    groups.get(key)!.items.push(item);
  }
  return [...groups.entries()]
    .sort(([a, x], [b, y]) => Number(a === '~other') - Number(b === '~other') || y.items.length - x.items.length || x.name.localeCompare(y.name))
    .map(([, g]) => g);
}
