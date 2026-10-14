// lib/importer.ts
// Spreadsheet / CSV / JSON import. Only header NAMES are ever sent to the AI
// mapper; every value is encrypted in the browser before upload.

import Papa from 'papaparse';
import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { getSmartColumnMapping } from './groqService';
import { CredentialType, encryptCredentialFields } from './vault';
import { ensureNamed, loadNamed } from './taxonomy';

export type ImportRow = Record<string, string>;

export const MAPPING_FIELDS = [
  'titleColumn', 'usernameColumn', 'passwordColumn', 'apiKeyColumn', 'secretKeyColumn',
  'phoneColumn', 'urlColumn', 'totpColumn', 'notesColumn', 'descriptionColumn',
  'categoryColumn', 'typeColumn', 'projectColumn',
] as const;
export type MappingField = (typeof MAPPING_FIELDS)[number];
export type ColumnMapping = Record<MappingField, string>;

export const MAPPING_LABELS: Record<MappingField, string> = {
  titleColumn: 'Title',
  usernameColumn: 'Username',
  passwordColumn: 'Password',
  apiKeyColumn: 'API key',
  secretKeyColumn: 'Secret key',
  phoneColumn: 'Phone',
  urlColumn: 'URL',
  totpColumn: 'TOTP secret',
  notesColumn: 'Notes',
  descriptionColumn: 'Description',
  categoryColumn: 'Category',
  typeColumn: 'Record type',
  projectColumn: 'Client / project',
};

export interface PreparedImport {
  fileName: string;
  rows: ImportRow[];
  /** Worksheet each row came from (null for CSV/JSON), aligned with `rows`. */
  sheets: (string | null)[];
  headers: string[];
  mapping: ColumnMapping;
  aiUsed: boolean;
  /** Use worksheet names as clients (multi-sheet workbooks without a client column). */
  sheetsAsClients: boolean;
}

const MAX_ROWS = 5000;
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

// Exact (normalized) header names we trust over any AI guess.
const EXACT_ALIASES: Record<MappingField, string[]> = {
  titleColumn: ['title', 'name', 'label', 'assetlabel', 'accountname', 'itemname', 'service', 'site', 'sitename', 'platform', 'platforms', 'socialaccount', 'socialaccounts', 'accounts', 'application'],
  usernameColumn: ['username', 'user', 'login', 'loginusername', 'email', 'emailaddress', 'userid', 'loginclientid', 'clientid'],
  passwordColumn: ['password', 'passwd', 'pass', 'loginpassword', 'passcode', 'passphrase', 'secretvalue'],
  apiKeyColumn: ['apikey', 'accesskey', 'accesskeyid', 'publickey'],
  secretKeyColumn: ['secretkey', 'clientsecret', 'secretaccesskey', 'privatekey', 'signingkey', 'webhooksecret'],
  phoneColumn: ['phone', 'phonenumber', 'mobile', 'authphone'],
  urlColumn: ['url', 'website', 'websiteurl', 'loginuri', 'loginuris', 'uri', 'endpoint', 'loginurl', 'host'],
  totpColumn: ['totp', 'otp', 'logintotp', 'otpauth', 'totpsecret', 'mfasecret', '2fasecret'],
  notesColumn: ['notes', 'note', 'comments', 'comment', 'extra'],
  descriptionColumn: ['description', 'details', 'instructions'],
  categoryColumn: ['category', 'folder', 'group', 'grouping', 'folderhint'],
  typeColumn: ['type', 'kind', 'recordtype', 'recordkind', 'itemtype'],
  projectColumn: ['project', 'projectname', 'application', 'app', 'client'],
};

// Substring hints used only when neither exact match nor AI found anything.
const FUZZY_HINTS: Record<MappingField, string[]> = {
  titleColumn: ['title', 'name', 'label', 'account', 'platform'],
  usernameColumn: ['username', 'login', 'email', 'user'],
  passwordColumn: ['password', 'passwd', 'passphrase'],
  apiKeyColumn: ['apikey', 'accesskey'],
  secretKeyColumn: ['secretkey', 'clientsecret', 'privatekey'],
  phoneColumn: ['phone', 'mobile'],
  urlColumn: ['url', 'website', 'uri', 'link'],
  totpColumn: ['totp', 'otp', 'authenticator'],
  notesColumn: ['note', 'comment'],
  descriptionColumn: ['description', 'detail'],
  categoryColumn: ['category', 'folder', 'group'],
  typeColumn: ['type', 'kind'],
  projectColumn: ['project'],
};

// A header may only feed one of these (never import a password as an API key too).
const EXCLUSIVE_FIELDS: MappingField[] = ['passwordColumn', 'apiKeyColumn', 'secretKeyColumn', 'totpColumn', 'usernameColumn'];

const HEADER_SIGNALS = Object.values(FUZZY_HINTS).flat();
// Distinct values only: a merged title ("Other Platforms" across four
// columns) must not look like four header cells.
const headerScore = (row: unknown[]) =>
  [...new Set(row.map((v) => norm(String(v ?? ''))))].filter((v) => v && HEADER_SIGNALS.some((s) => v.includes(s))).length;

/** Turns a 2-D table into records, skipping any title/preamble rows above the header row. */
function tableToRows(table: unknown[][]): ImportRow[] {
  const headerIndex = table.findIndex((row) => headerScore(row) >= 2);
  if (headerIndex < 0) return [];
  const headers = table[headerIndex].map((h, i) => String(h ?? '').trim() || `Column ${i + 1}`);
  return table.slice(headerIndex + 1).map((row) => {
    const record: ImportRow = {};
    headers.forEach((h, i) => { record[h] = String(row[i] ?? '').trim(); });
    return record;
  });
}

/** Flattens nested JSON exports (e.g. Bitwarden's login.username / login.uris[0].uri). */
function flatten(value: unknown, prefix = '', out: ImportRow = {}): ImportRow {
  if (Array.isArray(value)) {
    if (value.length) flatten(value[0], prefix, out);
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  } else if (value !== null && value !== undefined && prefix) {
    out[prefix] = String(value).trim();
  }
  return out;
}

/**
 * Copies each merged range's value into every cell it covers. Sheets often
 * merge one title or password over two logins; without this the second row
 * would import with those fields empty.
 */
function fillMerges(sheet: import('xlsx').WorkSheet, XLSX: typeof import('xlsx')) {
  for (const range of sheet['!merges'] ?? []) {
    const source = sheet[XLSX.utils.encode_cell(range.s)];
    if (!source) continue;
    for (let r = range.s.r; r <= range.e.r; r++) {
      for (let c = range.s.c; c <= range.e.c; c++) {
        if (r !== range.s.r || c !== range.s.c) sheet[XLSX.utils.encode_cell({ r, c })] = { ...source };
      }
    }
  }
}

interface Parsed { rows: ImportRow[]; sheets: (string | null)[]; sheetCount: number }
const plain = (rows: ImportRow[]): Parsed => ({ rows, sheets: rows.map(() => null), sheetCount: 0 });

async function parseFile(file: File): Promise<Parsed> {
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (extension === 'json') {
    let parsed: unknown;
    try { parsed = JSON.parse(await file.text()); } catch { throw new Error('This JSON file is not valid.'); }
    const records = Array.isArray(parsed)
      ? parsed
      : Object.values(parsed as object).find((v) => Array.isArray(v) && v.some((r) => r && typeof r === 'object')) ?? [parsed];
    return plain((records as unknown[]).filter((r) => r && typeof r === 'object').map((r) => flatten(r)));
  }
  if (extension === 'xlsx' || extension === 'xls') {
    const XLSX = await import('xlsx');
    const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    const out: Parsed = { rows: [], sheets: [], sheetCount: workbook.SheetNames.length };
    for (const name of workbook.SheetNames) {
      const sheet = workbook.Sheets[name];
      fillMerges(sheet, XLSX);
      let previous = '';
      for (const row of tableToRows(XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', raw: false }) as unknown[][])) {
        // A fully merged block yields identical rows: keep one.
        const key = JSON.stringify(row);
        if (key === previous) continue;
        previous = key;
        out.rows.push(row);
        out.sheets.push(name);
      }
    }
    return out;
  }
  if (extension === 'csv' || extension === 'tsv' || extension === 'txt') {
    const table = await new Promise<unknown[][]>((resolve, reject) =>
      Papa.parse<unknown[]>(file, { skipEmptyLines: true, complete: (r) => resolve(r.data), error: reject }),
    );
    return plain(tableToRows(table));
  }
  throw new Error('Choose a CSV, Excel (XLSX/XLS), or JSON file.');
}

function localMatch(headers: string[], field: MappingField, exact: boolean) {
  if (exact) return headers.find((h) => EXACT_ALIASES[field].includes(norm(h))) ?? '';
  return headers.find((h) => FUZZY_HINTS[field].some((hint) => norm(h).includes(hint))) ?? '';
}

/** Combines exact local matches, the AI suggestion, and fuzzy fallback (in that priority). */
export function resolveMapping(headers: string[], ai: Partial<Record<string, unknown>> | null): ColumnMapping {
  const mapping = {} as ColumnMapping;
  const used = new Set<string>();
  const claim = (field: MappingField, header: string) => {
    if (!header || !headers.includes(header)) return false;
    if (EXCLUSIVE_FIELDS.includes(field) && used.has(header)) return false;
    mapping[field] = header;
    if (EXCLUSIVE_FIELDS.includes(field)) used.add(header);
    return true;
  };
  for (const field of MAPPING_FIELDS) mapping[field] = '';
  for (const field of MAPPING_FIELDS) claim(field, localMatch(headers, field, true));
  for (const field of MAPPING_FIELDS) {
    if (!mapping[field] && typeof ai?.[field] === 'string') claim(field, ai[field] as string);
  }
  for (const field of MAPPING_FIELDS) if (!mapping[field]) claim(field, localMatch(headers, field, false));
  return mapping;
}

// Words that label an item's type ("Login", "API key", "SSH key", "Note"...).
const TYPE_WORDS = /api|key|ssh|token|cert|secret|note|doc|pass|login|account|web|site|card|wifi|server|database|db/i;

/** Base32 TOTP secret (random, so single-case and nearly always with digits) or an otpauth:// link. */
function looksLikeTotp(value: string) {
  if (/^otpauth:\/\//i.test(value)) return true;
  const compact = value.replace(/[\s-]+/g, '');
  const singleCase = compact === compact.toUpperCase() || compact === compact.toLowerCase();
  return singleCase && /^[A-Za-z2-7]{16,}=*$/.test(compact) && (/[2-7]/.test(compact) || compact.length >= 32);
}

/**
 * Double-checks a mapping against the actual values, on this device (values
 * never go to the AI). Columns that don't hold what their field expects are
 * unmapped, so they land in Notes instead of corrupting items:
 * - Record type: short labels that name a type ("Login", "API key", "Note").
 * - TOTP secret: base32 secrets or otpauth:// links.
 */
export function checkMappingAgainstValues(mapping: ColumnMapping, rows: ImportRow[]): ColumnMapping {
  const checked = { ...mapping };
  const values = (header: string) => rows.map((r) => (r[header] ?? '').trim()).filter(Boolean);

  if (checked.typeColumn) {
    const v = values(checked.typeColumn);
    const labels = v.filter((x) => x.length <= 24 && TYPE_WORDS.test(x)).length;
    if (!v.length || labels / v.length < 0.6) checked.typeColumn = '';
  }
  if (checked.totpColumn) {
    const v = values(checked.totpColumn);
    const ok = v.filter(looksLikeTotp).length;
    if (!v.length || ok / v.length < 0.8) checked.totpColumn = '';
  }
  return checked;
}

/** Headers no field uses: their values are kept in Notes as "Header: value". */
export function unmappedHeaders(headers: string[], mapping: ColumnMapping) {
  const used = new Set(Object.values(mapping).filter(Boolean));
  return headers.filter((h) => !used.has(h));
}

/**
 * Sheets in one workbook often name the same thing differently ("Social
 * Accounts" / "Platforms", "UserName" / "Username"). Each distinct header
 * layout is mapped on its own (AI + local rules + value checks), then every
 * row is renamed onto one shared set of column names, so one mapping fits all.
 */
async function mapLayouts(rows: ImportRow[]) {
  const layouts = new Map<string, number[]>();
  rows.forEach((row, i) => {
    const key = Object.keys(row).join('\u0000');
    if (!layouts.has(key)) layouts.set(key, []);
    layouts.get(key)!.push(i);
  });

  // Ask the AI about each layout in parallel (header names only).
  const keys = [...layouts.keys()];
  const answers = await Promise.all(keys.map(async (key, n) => {
    if (n >= 12) return null; // plenty for any real workbook; the rest use local rules
    try { return await getSmartColumnMapping(key.split('\u0000')); } catch (err) { console.warn('AI mapping unavailable', err); return null; }
  }));

  const canonical: Partial<Record<MappingField, string>> = {};
  const extraNames = new Map<string, string>(); // normalized -> first spelling seen
  const renamed: ImportRow[] = new Array(rows.length);
  keys.forEach((key, n) => {
    const headers = key.split('\u0000');
    const indexes = layouts.get(key)!;
    const local = checkMappingAgainstValues(resolveMapping(headers, answers[n]), indexes.map((i) => rows[i]));
    const rename = new Map<string, string>();
    for (const field of MAPPING_FIELDS) {
      if (!local[field] || rename.has(local[field])) continue;
      canonical[field] ??= local[field];
      rename.set(local[field], canonical[field]!);
    }
    for (const h of headers) {
      if (rename.has(h)) continue;
      const k = norm(h);
      if (!extraNames.has(k)) extraNames.set(k, h);
      rename.set(h, extraNames.get(k)!);
    }
    for (const i of indexes) {
      const row: ImportRow = {};
      for (const [h, v] of Object.entries(rows[i])) {
        const target = rename.get(h)!;
        row[target] = row[target] || v;
      }
      renamed[i] = row;
    }
  });

  const mapping = Object.fromEntries(MAPPING_FIELDS.map((f) => [f, canonical[f] ?? ''])) as ColumnMapping;
  return { rows: renamed, mapping, aiUsed: answers.some((a) => a !== null) };
}

export async function prepareImport(file: File): Promise<PreparedImport> {
  const parsed = await parseFile(file);
  const keep = parsed.rows.map((row) => Object.values(row).some((v) => v));
  const original = parsed.rows.filter((_, i) => keep[i]);
  const sheets = parsed.sheets.filter((_, i) => keep[i]);
  if (!original.length) throw new Error('No records found. Make sure the file has a header row (e.g. Title, Username, Password).');
  if (original.length > MAX_ROWS) throw new Error(`This file has ${original.length} records; the limit is ${MAX_ROWS} per import.`);

  const { rows, mapping, aiUsed } = await mapLayouts(original);
  const headers = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
  return {
    fileName: file.name, rows, sheets, headers, mapping, aiUsed,
    // A workbook with one tab per client names its clients by tab.
    sheetsAsClients: parsed.sheetCount > 1 && !mapping.projectColumn,
  };
}

const GROUPS: Record<CredentialType, string> = {
  password: 'Passwords',
  api_key: 'API Keys',
  key: 'Keys & Tokens',
  secure_note: 'Secure Notes',
};

/** Decides a row's type from its own values, not from column names. */
export function classifyRow(typeHint: string, values: { password: string; apiKey: string; secretKey: string; username: string; notes: string }): CredentialType {
  const hint = typeHint.toLowerCase();
  if (/api/.test(hint)) return 'api_key';
  if (/ssh|token|certificate|private.?key|secret|key/.test(hint)) return 'key';
  if (/note|document/.test(hint)) return 'secure_note';
  if (/pass|login|account|web/.test(hint)) return 'password';
  if (values.apiKey) return 'api_key';
  if (values.secretKey && !values.password) return 'key';
  if (!values.password && !values.username && values.notes) return 'secure_note';
  return 'password';
}

const hostOf = (url: string) => {
  try { return new URL(url.includes('://') ? url : `https://${url}`).hostname; } catch { return ''; }
};

/** Tabs like "Other Platforms" or "Misc" group items; they aren't clients. */
export const isGenericSheet = (name: string) =>
  /^(other|misc|miscellaneous|general|common|internal|shared|personal|tools?|platforms?|sheet\s*\d*)\b/i.test(name.trim());

// Sign-in pages for platforms agencies use daily, keyed by normalized name.
const KNOWN_SITES: Record<string, string> = {
  instagram: 'https://www.instagram.com/', facebook: 'https://www.facebook.com/', metabusiness: 'https://business.facebook.com/',
  metabusinesssuite: 'https://business.facebook.com/', businessmanager: 'https://business.facebook.com/', linkedin: 'https://www.linkedin.com/',
  twitter: 'https://x.com/', x: 'https://x.com/', youtube: 'https://www.youtube.com/', pinterest: 'https://www.pinterest.com/',
  threads: 'https://www.threads.net/', tiktok: 'https://www.tiktok.com/', snapchat: 'https://www.snapchat.com/', quora: 'https://www.quora.com/',
  reddit: 'https://www.reddit.com/', medium: 'https://medium.com/', behance: 'https://www.behance.net/', dribbble: 'https://dribbble.com/',
  gmail: 'https://mail.google.com/', google: 'https://accounts.google.com/', googleads: 'https://ads.google.com/', googleanalytics: 'https://analytics.google.com/',
  searchconsole: 'https://search.google.com/search-console', googlesearchconsole: 'https://search.google.com/search-console',
  googlemybusiness: 'https://business.google.com/', googlebusinessprofile: 'https://business.google.com/', tagmanager: 'https://tagmanager.google.com/',
  googletagmanager: 'https://tagmanager.google.com/', wordpress: 'https://wordpress.com/', godaddy: 'https://sso.godaddy.com/',
  hostinger: 'https://hpanel.hostinger.com/', namecheap: 'https://www.namecheap.com/myaccount/login/', cloudflare: 'https://dash.cloudflare.com/',
  canva: 'https://www.canva.com/', figma: 'https://www.figma.com/', mailchimp: 'https://login.mailchimp.com/', hubspot: 'https://app.hubspot.com/',
  shopify: 'https://accounts.shopify.com/', zoho: 'https://accounts.zoho.com/', outlook: 'https://outlook.office.com/', microsoft: 'https://login.microsoftonline.com/',
  github: 'https://github.com/login', semrush: 'https://www.semrush.com/', ahrefs: 'https://app.ahrefs.com/', upwork: 'https://www.upwork.com/',
  fiverr: 'https://www.fiverr.com/', justdial: 'https://www.justdial.com/', indiamart: 'https://seller.indiamart.com/', amazon: 'https://sellercentral.amazon.in/',
  flipkart: 'https://seller.flipkart.com/', whatsappbusiness: 'https://business.whatsapp.com/', zoom: 'https://zoom.us/signin', slack: 'https://slack.com/signin',
  notion: 'https://www.notion.so/login', trello: 'https://trello.com/login', asana: 'https://app.asana.com/', clickup: 'https://app.clickup.com/',
  razorpay: 'https://dashboard.razorpay.com/', paypal: 'https://www.paypal.com/signin', stripe: 'https://dashboard.stripe.com/',
  aws: 'https://console.aws.amazon.com/', amazonwebservices: 'https://console.aws.amazon.com/', supabase: 'https://supabase.com/dashboard',
  firebase: 'https://console.firebase.google.com/', vercel: 'https://vercel.com/login', netlify: 'https://app.netlify.com/',
  meta: 'https://business.facebook.com/', lusha: 'https://dashboard.lusha.com/', zohocampaigns: 'https://campaigns.zoho.com/',
  zohomail: 'https://mail.zoho.com/', zohocrm: 'https://crm.zoho.com/', instantly: 'https://app.instantly.ai/', kickbox: 'https://app.kickbox.com/',
  resellerclub: 'https://manage.resellerclub.com/', gupshup: 'https://www.gupshup.io/', spaceship: 'https://www.spaceship.com/',
  sendernet: 'https://app.sender.net/', sender: 'https://app.sender.net/', imagekit: 'https://imagekit.io/dashboard',
  openai: 'https://platform.openai.com/', chatgpt: 'https://chatgpt.com/', gemini: 'https://aistudio.google.com/', anthropic: 'https://console.anthropic.com/',
  googleapi: 'https://console.cloud.google.com/', googlecloud: 'https://console.cloud.google.com/', groq: 'https://console.groq.com/',
  twilio: 'https://console.twilio.com/', sendgrid: 'https://app.sendgrid.com/', brevo: 'https://app.brevo.com/', apollo: 'https://app.apollo.io/',
};
// Longest names first, so "zohocampaigns" wins over "zoho" and "googleads" over "google".
const KNOWN_KEYS = Object.keys(KNOWN_SITES).sort((a, b) => b.length - a.length);

/** A sign-in link for a title that is a domain ("Quickemailverification.com") or starts with a well-known platform name. */
export function urlFromTitle(title: string) {
  const t = title.trim();
  const domain = t.match(/^(?:https?:\/\/)?((?:[a-z0-9-]+\.)+[a-z]{2,})(\/\S*)?$/i);
  if (domain) return t.includes('://') ? t : `https://${domain[1].toLowerCase()}${domain[2] ?? '/'}`;
  const n = norm(t);
  const key = KNOWN_KEYS.find((k) => (k.length < 4 ? n === k : n.startsWith(k)));
  return key ? KNOWN_SITES[key] : '';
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

/** Rows whose title says they hold a key ("Gemini Api Key", "site key") rather than a login password. */
export function typeHintFromTitle(title: string) {
  if (/api.?key|site.?key|access.?key|token|\bopenai\b|\bgemini\b/i.test(title)) return 'API Key';
  if (/secre?a?t.?key|client.?secret|private.?key/i.test(title)) return 'Secret Key';
  return '';
}

export async function runImport(prepared: PreparedImport, user: User, vaultKey: CryptoKey, onProgress?: (msg: string) => void) {
  const { rows, mapping, sheets, headers, sheetsAsClients } = prepared;
  const pick = (row: ImportRow, field: MappingField) => (mapping[field] ? row[mapping[field]] ?? '' : '');
  const extras = unmappedHeaders(headers, mapping);
  const genericTab = (i: number) => !!sheets[i] && isGenericSheet(sheets[i]!);

  const records = rows.map((row, index) => {
    let password = pick(row, 'passwordColumn');
    let apiKey = pick(row, 'apiKeyColumn');
    let secretKey = pick(row, 'secretKeyColumn');
    const username = pick(row, 'usernameColumn');
    const split = splitTitle(pick(row, 'titleColumn'));
    const url = pick(row, 'urlColumn') || split.url || urlFromTitle(split.title);
    const notes = [
      pick(row, 'notesColumn'),
      pick(row, 'descriptionColumn'),
      ...extras.filter((h) => row[h]).map((h) => `${h}: ${row[h]}`),
    ].filter(Boolean).join('\n');
    const type = classifyRow(pick(row, 'typeColumn') || typeHintFromTitle(split.title), { password, apiKey, secretKey, username, notes });
    // Sheets often keep every secret in one "value" column; file it under the right field.
    if (password && type === 'api_key' && !apiKey) { apiKey = password; password = ''; }
    if (password && type === 'key' && !secretKey) { secretKey = password; password = ''; }
    return {
      type,
      // Tabs name clients ("SourceCatch"), except generic ones ("Other Platforms"), which become categories.
      category: (pick(row, 'categoryColumn') || (sheetsAsClients && genericTab(index) ? sheets[index]! : '')).slice(0, 80) || GROUPS[type],
      project: (pick(row, 'projectColumn') || (sheetsAsClients && !genericTab(index) ? sheets[index] ?? '' : '')).slice(0, 80),
      fields: {
        title: split.title || hostOf(url) || username || 'Imported Record',
        username, password, apiKey, secretKey, url, notes,
        phone: pick(row, 'phoneColumn'),
        totpSecret: pick(row, 'totpColumn'),
      },
    };
  });

  // Category and project/client names become encrypted categories and clients.
  onProgress?.('Creating categories and clients...');
  const categories = await loadNamed('categories', user.id, vaultKey);
  const clients = await loadNamed('clients', user.id, vaultKey);
  const categoryIds: string[] = [];
  const clientIds: (string | null)[] = [];
  for (const r of records) {
    categoryIds.push(await ensureNamed('categories', user.id, vaultKey, r.category, categories));
    clientIds.push(r.project ? await ensureNamed('clients', user.id, vaultKey, r.project, clients) : null);
  }

  onProgress?.(`Encrypting ${records.length} records...`);
  const payloads = await Promise.all(records.map(async (r, i) => ({
    ...(await encryptCredentialFields(r.fields, vaultKey)),
    owner_id: user.id,
    credential_type: r.type,
    category_id: categoryIds[i],
    client_id: clientIds[i],
  })));

  let imported = 0;
  let failed = 0;
  for (let i = 0; i < payloads.length; i += 100) {
    onProgress?.(`Uploading ${Math.min(i + 100, payloads.length)} of ${payloads.length}...`);
    const batch = payloads.slice(i, i + 100);
    const { error } = await supabase.from('credentials').insert(batch);
    if (error) {
      console.error('Import batch failed', error);
      failed += batch.length;
    } else {
      imported += batch.length;
    }
  }
  return {
    imported,
    failed,
    categories: new Set(categoryIds).size,
    clients: new Set(clientIds.filter(Boolean)).size,
  };
}
