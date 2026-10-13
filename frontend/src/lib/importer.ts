// lib/importer.ts
// Spreadsheet / CSV / JSON import. Only header NAMES are ever sent to the AI
// mapper; every value is encrypted in the browser before upload.

import Papa from 'papaparse';
import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { getSmartColumnMapping } from './groqService';
import { CredentialType, encryptCredentialFields } from './vault';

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
  projectColumn: 'Project',
};

export interface PreparedImport {
  fileName: string;
  rows: ImportRow[];
  headers: string[];
  mapping: ColumnMapping;
  aiUsed: boolean;
}

const MAX_ROWS = 5000;
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

// Exact (normalized) header names we trust over any AI guess.
const EXACT_ALIASES: Record<MappingField, string[]> = {
  titleColumn: ['title', 'name', 'label', 'assetlabel', 'accountname', 'itemname', 'service', 'site', 'sitename'],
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
  titleColumn: ['title', 'name', 'label', 'account'],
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
const headerScore = (row: unknown[]) =>
  row.reduce<number>((score, v) => score + (HEADER_SIGNALS.some((s) => norm(String(v ?? '')).includes(s)) ? 1 : 0), 0);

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

async function parseFile(file: File): Promise<ImportRow[]> {
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (extension === 'json') {
    let parsed: unknown;
    try { parsed = JSON.parse(await file.text()); } catch { throw new Error('This JSON file is not valid.'); }
    const records = Array.isArray(parsed)
      ? parsed
      : Object.values(parsed as object).find((v) => Array.isArray(v) && v.some((r) => r && typeof r === 'object')) ?? [parsed];
    return (records as unknown[]).filter((r) => r && typeof r === 'object').map((r) => flatten(r));
  }
  if (extension === 'xlsx' || extension === 'xls') {
    const XLSX = await import('xlsx');
    const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    return workbook.SheetNames.flatMap((name) =>
      tableToRows(XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[name], { header: 1, defval: '' }) as unknown[][]),
    );
  }
  if (extension === 'csv' || extension === 'tsv' || extension === 'txt') {
    const table = await new Promise<unknown[][]>((resolve, reject) =>
      Papa.parse<unknown[]>(file, { skipEmptyLines: true, complete: (r) => resolve(r.data), error: reject }),
    );
    return tableToRows(table);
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

export async function prepareImport(file: File): Promise<PreparedImport> {
  const rows = (await parseFile(file)).filter((row) => Object.values(row).some((v) => v));
  if (!rows.length) throw new Error('No records found. Make sure the file has a header row (e.g. Title, Username, Password).');
  if (rows.length > MAX_ROWS) throw new Error(`This file has ${rows.length} records; the limit is ${MAX_ROWS} per import.`);
  const headers = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));

  let ai: Record<string, unknown> | null = null;
  try { ai = await getSmartColumnMapping(headers); } catch (err) { console.warn('AI mapping unavailable', err); }
  return { fileName: file.name, rows, headers, mapping: resolveMapping(headers, ai), aiUsed: ai !== null };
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

const rootFolderName = (fileName: string) =>
  (fileName.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9 _-]/g, '').trim() || 'VaultGuru Import').slice(0, 80);

const hostOf = (url: string) => {
  try { return new URL(url.includes('://') ? url : `https://${url}`).hostname; } catch { return ''; }
};

export async function runImport(prepared: PreparedImport, user: User, vaultKey: CryptoKey, onProgress?: (msg: string) => void) {
  const { rows, mapping } = prepared;
  const pick = (row: ImportRow, field: MappingField) => (mapping[field] ? row[mapping[field]] ?? '' : '');

  const records = rows.map((row) => {
    let password = pick(row, 'passwordColumn');
    let apiKey = pick(row, 'apiKeyColumn');
    let secretKey = pick(row, 'secretKeyColumn');
    const username = pick(row, 'usernameColumn');
    const url = pick(row, 'urlColumn');
    const notes = [pick(row, 'notesColumn'), pick(row, 'descriptionColumn')].filter(Boolean).join('\n');
    const type = classifyRow(pick(row, 'typeColumn'), { password, apiKey, secretKey, username, notes });
    // Sheets often keep every secret in one "value" column; file it under the right field.
    if (password && type === 'api_key' && !apiKey) { apiKey = password; password = ''; }
    if (password && type === 'key' && !secretKey) { secretKey = password; password = ''; }
    return {
      type,
      category: pick(row, 'categoryColumn').slice(0, 80) || GROUPS[type],
      project: pick(row, 'projectColumn').slice(0, 80) || 'General',
      fields: {
        title: pick(row, 'titleColumn') || hostOf(url) || username || 'Imported Record',
        username, password, apiKey, secretKey, url, notes,
        phone: pick(row, 'phoneColumn'),
        totpSecret: pick(row, 'totpColumn'),
      },
    };
  });

  // Folder tree: <file name> / <project> / <type group>
  onProgress?.('Creating folders...');
  const { data: existing, error: foldersError } = await supabase.from('folders').select('id, name, parent_id').eq('owner_id', user.id);
  if (foldersError) throw foldersError;
  const cache = new Map((existing || []).map((f) => [`${f.parent_id || 'root'}:${f.name}`, f.id as string]));
  const ensureFolder = async (name: string, parentId: string | null) => {
    const key = `${parentId || 'root'}:${name}`;
    if (cache.has(key)) return cache.get(key)!;
    const { data, error } = await supabase.from('folders').insert({ owner_id: user.id, name, parent_id: parentId }).select('id').single();
    if (error) throw error;
    cache.set(key, data.id);
    return data.id as string;
  };
  const rootName = rootFolderName(prepared.fileName);
  const rootId = await ensureFolder(rootName, null);
  const folderIds: string[] = [];
  for (const r of records) {
    const projectId = await ensureFolder(r.project, rootId);
    folderIds.push(await ensureFolder(GROUPS[r.type], projectId));
  }

  onProgress?.(`Encrypting ${records.length} records...`);
  const payloads = await Promise.all(records.map(async (r, i) => ({
    ...(await encryptCredentialFields(r.fields, vaultKey)),
    owner_id: user.id,
    credential_type: r.type,
    category: r.category,
    folder_id: folderIds[i],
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
  return { imported, failed, folder: rootName };
}
