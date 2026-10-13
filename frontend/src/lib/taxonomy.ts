// lib/taxonomy.ts
// Categories and clients. Names (and client notes) are encrypted with the
// personal vault key, like every other piece of vault content.

import { supabase } from './supabase';
import { decryptItemDataV2, encryptItemData } from './crypto';

export type TaxonomyTable = 'categories' | 'clients';

export interface NamedItem {
  id: string;
  name: string;
  notes: string;
  createdAt: string;
}

/** True when the Phase 2 migration hasn't been applied to this database yet. */
export const isMissingTable = (err: { code?: string; message?: string } | null) =>
  !!err && (err.code === 'PGRST205' || err.code === '42P01' || /could not find the table/i.test(err.message ?? ''));

export async function loadNamed(table: TaxonomyTable, userId: string, vaultKey: CryptoKey): Promise<NamedItem[]> {
  const { data, error } = await supabase
    .from(table)
    .select(table === 'clients' ? 'id, encrypted_name, encrypted_notes, created_at' : 'id, encrypted_name, created_at')
    .eq('owner_id', userId);
  if (error) throw error;
  const items = await Promise.all((data || []).map(async (row: any) => ({
    id: row.id,
    name: await decryptItemDataV2(row.encrypted_name, vaultKey).catch(() => 'Unreadable'),
    notes: row.encrypted_notes ? await decryptItemDataV2(row.encrypted_notes, vaultKey).catch(() => '') : '',
    createdAt: row.created_at,
  })));
  return items.sort((a, b) => a.name.localeCompare(b.name));
}

export async function createNamed(table: TaxonomyTable, userId: string, vaultKey: CryptoKey, name: string, notes = '') {
  const row: Record<string, string> = { owner_id: userId, encrypted_name: await encryptItemData(name.trim(), vaultKey) };
  if (table === 'clients') row.encrypted_notes = await encryptItemData(notes.trim(), vaultKey);
  const { data, error } = await supabase.from(table).insert(row).select('id').single();
  if (error) throw error;
  return data.id as string;
}

export async function updateNamed(table: TaxonomyTable, id: string, vaultKey: CryptoKey, name: string, notes = '') {
  const row: Record<string, string> = { encrypted_name: await encryptItemData(name.trim(), vaultKey), updated_at: new Date().toISOString() };
  if (table === 'clients') row.encrypted_notes = await encryptItemData(notes.trim(), vaultKey);
  const { error } = await supabase.from(table).update(row).eq('id', id);
  if (error) throw error;
}

/** Deletes the category/client; its items stay and simply become unassigned. */
export async function deleteNamed(table: TaxonomyTable, id: string) {
  const { error } = await supabase.from(table).delete().eq('id', id);
  if (error) throw error;
}

/** Finds an item by name (case-insensitive) or creates it. `cache` is updated in place. */
export async function ensureNamed(table: TaxonomyTable, userId: string, vaultKey: CryptoKey, name: string, cache: NamedItem[]) {
  const wanted = name.trim();
  const existing = cache.find((c) => c.name.toLowerCase() === wanted.toLowerCase());
  if (existing) return existing.id;
  const id = await createNamed(table, userId, vaultKey, wanted);
  cache.push({ id, name: wanted, notes: '', createdAt: new Date().toISOString() });
  return id;
}

/**
 * One-time upgrade run at unlock:
 * - plaintext `credentials.category` → encrypted category
 * - plaintext import folder "<file>/<project>/<group>" → encrypted client
 * The plaintext copies are cleared once each item is linked.
 */
export async function migrateLegacyTaxonomy(userId: string, vaultKey: CryptoKey) {
  const { data: rows, error } = await supabase
    .from('credentials')
    .select('id, category, folder_id, category_id, client_id')
    .eq('owner_id', userId)
    .is('vault_id', null)
    .or('category.not.is.null,folder_id.not.is.null');
  if (isMissingTable(error) || error?.code === '42703') return; // migration not applied yet
  if (error) throw error;
  if (!rows?.length) return;

  const { data: folders, error: folderError } = await supabase.from('folders').select('id, name, parent_id').eq('owner_id', userId);
  if (folderError) throw folderError;
  const folderById = new Map((folders || []).map((f) => [f.id, f]));
  // Import folders were <file> / <project> / <type group>; the project is the client.
  const projectOf = (folderId: string | null) => {
    const group = folderId ? folderById.get(folderId) : undefined;
    const project = group?.parent_id ? folderById.get(group.parent_id) : undefined;
    const root = project?.parent_id ? folderById.get(project.parent_id) : undefined;
    return root && !root.parent_id && project!.name !== 'General' ? project!.name : null;
  };

  const categories = await loadNamed('categories', userId, vaultKey);
  const clients = await loadNamed('clients', userId, vaultKey);

  for (const row of rows) {
    const update: Record<string, string | null> = { category: null, folder_id: null };
    if (row.category && !row.category_id) update.category_id = await ensureNamed('categories', userId, vaultKey, row.category, categories);
    const project = projectOf(row.folder_id);
    if (project && !row.client_id) update.client_id = await ensureNamed('clients', userId, vaultKey, project, clients);
    const { error: updateError } = await supabase.from('credentials').update(update).eq('id', row.id);
    if (updateError) throw updateError;
  }

  // Folder names were stored in plaintext; remove the ones that are now empty.
  const { data: stillUsed } = await supabase.from('credentials').select('folder_id').eq('owner_id', userId).not('folder_id', 'is', null);
  const used = new Set((stillUsed || []).map((r) => r.folder_id));
  const parents = new Set((folders || []).map((f) => f.parent_id).filter(Boolean));
  const removable = (folders || []).filter((f) => !used.has(f.id));
  // Delete leaves first so parent folders are only removed once childless.
  const ordered = [...removable].sort((a, b) => Number(parents.has(a.id)) - Number(parents.has(b.id)));
  if (ordered.length) {
    const { error: deleteError } = await supabase.from('folders').delete().in('id', ordered.map((f) => f.id));
    if (deleteError) console.error('Folder cleanup failed', deleteError);
  }
}
