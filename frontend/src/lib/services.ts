// Title helpers shared by the importer and the folder collections:
// sign-in links, company names and links embedded in titles. Backed by the
// service catalog (lib/serviceCatalog.ts); no heavy dependencies.
import { serviceFromHost, serviceFromText } from './serviceCatalog';

const hostOf = (url: string) => {
  try { return new URL(url.includes('://') ? url : `https://${url}`).hostname; } catch { return ''; }
};

/** A sign-in link for a title that is a domain ("Quickemailverification.com") or names a known company. */
export function urlFromTitle(title: string) {
  const t = title.trim();
  const domain = t.match(/^(?:https?:\/\/)?((?:[a-z0-9-]+\.)+[a-z]{2,})(\/\S*)?$/i);
  if (domain) return t.includes('://') ? t : `https://${domain[1].toLowerCase()}${domain[2] ?? '/'}`;
  return serviceFromText(t)?.url ?? '';
}

/** The company a title names: "Google Ads - main" -> "Google Ads", "razorpay test acc" -> "Razorpay". Empty if none. */
export function platformFromTitle(title: string) {
  const t = title.trim();
  const domain = t.match(/^(?:https?:\/\/)?((?:[a-z0-9-]+\.)+[a-z]{2,})/i);
  return (domain && serviceFromHost(domain[1])?.name) || serviceFromText(t)?.name || '';
}

/**
 * "Rate Calculator - https://rate.example.com/" -> title "Rate Calculator" + that URL.
 * Titles are also folded onto one line (cells sometimes hold line breaks).
 */
export function splitTitle(raw: string) {
  const oneLine = raw.replace(/\s+/g, ' ').trim();
  const link = oneLine.match(/https?:\/\/\S+/i)?.[0] ?? '';
  if (!link) return { title: oneLine, url: '' };
  const title = oneLine.replace(link, '').replace(/[\s\-–—:|()]+$/, '').replace(/^[\s\-–—:|()]+/, '').trim();
  return { title: title || hostOf(link) || oneLine, url: link };
}

// Words that only say WHAT a row holds, not whose it is ("key id", "db pass").
const GENERIC_WORDS = new Set([
  'api', 'key', 'keys', 'secret', 'secreat', 'secrete', 'site', 'private', 'public', 'publishable', 'access', 'client', 'id',
  'token', 'tokens', 'webhook', 'live', 'test', 'prod', 'production', 'sandbox', 'staging', 'dev', 'merchant', 'salt', 'app',
  'application', 'password', 'pass', 'pwd', 'passcode', 'pin', 'username', 'usernam', 'user', 'login', 'email', 'mail', 'db',
  'database', 'and', 'of', 'the', 'for', 'account', 'acc', 'credentials', 'creds', 'details', 'new', 'old', 'backup', 'admin',
  'ftp', 'sftp', 'ssh', 'smtp', 'imap', 'server', 'host', 'port', 'url', 'endpoint', 'auth', 'oauth', 'otp', '2fa', 'code',
  'number', 'no', 'connection', 'string', 'uri', 'signing', 'encryption', 'iv', 'hash', 'other', 'misc', 'info', 'main', '1', '2', '3',
]);
export const isGenericTitle = (title: string) => {
  const words = title.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  return words.length > 0 && words.every((w) => GENERIC_WORDS.has(w));
};

/**
 * A collection name for an item no catalog company matches: its title's first
 * part ("Jpoint", "Cpanel (.com)" -> "Cpanel"), or an email's domain. Empty for
 * titles that only say what they hold ("db pass").
 */
export function nameFromTitle(title: string) {
  const t = splitTitle(title).title;
  if (!t || isGenericTitle(t)) return '';
  const email = t.match(/^[^\s@]+@([a-z0-9.-]+\.[a-z]{2,})$/i);
  if (email) return email[1].toLowerCase();
  const head = t.split(/\s+[-–—|:]\s+|\s*\(|\s*\[/)[0].trim();
  return (head || t).slice(0, 40);
}
