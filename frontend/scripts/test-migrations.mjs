// Applies every VaultGuru migration to an in-memory Postgres with a minimal
// Supabase `auth` stub, then exercises the Phase 2 schema as real users.
import { PGlite } from '@electric-sql/pglite';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

// Usage: npm run test:db   (defaults to ../supabase/migrations)
const migrationsDir = process.argv[2]
  ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'supabase', 'migrations');
const db = new PGlite();

await db.exec(`
  CREATE SCHEMA auth;
  CREATE TABLE auth.users (id UUID PRIMARY KEY, email TEXT, raw_user_meta_data JSONB DEFAULT '{}'::jsonb);
  CREATE FUNCTION auth.uid() RETURNS UUID LANGUAGE sql STABLE AS
    $$ SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  CREATE FUNCTION auth.jwt() RETURNS JSONB LANGUAGE sql STABLE AS
    $$ SELECT jsonb_strip_nulls(jsonb_build_object('aal', NULLIF(current_setting('request.jwt.claim.aal', true), ''))) $$;
  CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
`);

const files = (await readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort();
for (const f of files) {
  try {
    await db.exec(await readFile(path.join(migrationsDir, f), 'utf8'));
  } catch (err) {
    console.error(`MIGRATION FAILED: ${f}\n  ${err.message}`);
    process.exit(1);
  }
}
console.log(`Applied ${files.length} migrations cleanly.`);

// Run them all again: Supabase may re-run, and every statement should be idempotent.
for (const f of files.slice(-1)) await db.exec(await readFile(path.join(migrationsDir, f), 'utf8'));
console.log('Phase 2 migration is re-runnable.');

await db.exec(`
  GRANT USAGE ON SCHEMA public TO authenticated;
  GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated;
  GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated;
`);

const A = '00000000-0000-0000-0000-00000000000a';
const B = '00000000-0000-0000-0000-00000000000b';
const C = '00000000-0000-0000-0000-00000000000c';
for (const [id, email] of [[A, 'a@x.test'], [B, 'b@x.test'], [C, 'c@x.test']]) {
  await db.query(`INSERT INTO auth.users (id, email) VALUES ($1, $2)`, [id, email]);
  await db.query(`INSERT INTO public.profiles (id, email, public_key) VALUES ($1, $2, 'pk') ON CONFLICT (id) DO UPDATE SET public_key = 'pk'`, [id, email]);
}

/** Runs SQL as an authenticated user, with RLS enforced. */
async function as(user, sql, params = [], aal = 'aal1') {
  await db.exec(`RESET ROLE; SELECT set_config('request.jwt.claim.sub', '${user}', false); SELECT set_config('request.jwt.claim.aal', '${aal}', false); SET ROLE authenticated;`);
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec('RESET ROLE;');
  }
}
async function rejects(promise, label) {
  try { await promise; } catch { console.log(`  ok (rejected): ${label}`); return; }
  assert.fail(`expected rejection: ${label}`);
}
const ok = (label) => console.log(`  ok: ${label}`);

console.log('Categories & clients');
const catA = (await as(A, `INSERT INTO categories (owner_id, encrypted_name) VALUES ($1, 'v2:catA') RETURNING id`, [A])).rows[0].id;
const cliA = (await as(A, `INSERT INTO clients (owner_id, encrypted_name) VALUES ($1, 'v2:cliA') RETURNING id`, [A])).rows[0].id;
const catB = (await as(B, `INSERT INTO categories (owner_id, encrypted_name) VALUES ($1, 'v2:catB') RETURNING id`, [B])).rows[0].id;
assert.equal((await as(B, `SELECT * FROM categories`)).rows.length, 1); ok('users only see their own categories');
assert.equal((await as(B, `SELECT * FROM clients`)).rows.length, 0); ok('users only see their own clients');
await rejects(as(B, `INSERT INTO categories (owner_id, encrypted_name) VALUES ($1, 'x')`, [A]), 'cannot create a category for someone else');

console.log('Credential links');
const credA = (await as(A, `INSERT INTO credentials (owner_id, encrypted_password, enc_version, category_id, client_id) VALUES ($1, 'v2:p1', 2, $2, $3) RETURNING id`, [A, catA, cliA])).rows[0].id;
ok('link own category + client');
await rejects(as(A, `INSERT INTO credentials (owner_id, enc_version, category_id) VALUES ($1, 2, $2)`, [A, catB]), "cannot link another user's category");
await rejects(as(A, `UPDATE credentials SET category_id = $2 WHERE id = $1`, [credA, catB]), "cannot re-link to another user's category");
await as(A, `DELETE FROM categories WHERE id = $1`, [catA]);
assert.equal((await as(A, `SELECT category_id FROM credentials WHERE id = $1`, [credA])).rows[0].category_id, null);
ok('deleting a category un-links items instead of deleting them');

console.log('Edit history');
await as(A, `UPDATE credentials SET encrypted_password = 'v2:p2' WHERE id = $1`, [credA]);
let hist = (await as(A, `SELECT snapshot FROM credential_history WHERE credential_id = $1`, [credA])).rows;
assert.equal(hist.length, 1);
assert.equal(hist[0].snapshot.encrypted_password, 'v2:p1'); ok('secret change stores the PREVIOUS ciphertext');
await as(A, `UPDATE credentials SET is_favorite = true, deleted_at = NOW() WHERE id = $1`, [credA]);
assert.equal((await as(A, `SELECT 1 FROM credential_history WHERE credential_id = $1`, [credA])).rows.length, 1);
ok('favorite / trash changes are not versioned');
for (let i = 3; i < 30; i++) await as(A, `UPDATE credentials SET encrypted_password = $2 WHERE id = $1`, [credA, `v2:p${i}`]);
assert.equal((await as(A, `SELECT 1 FROM credential_history WHERE credential_id = $1`, [credA])).rows.length, 20);
ok('history is capped at 20 versions');
assert.equal((await as(B, `SELECT 1 FROM credential_history WHERE credential_id = $1`, [credA])).rows.length, 0);
ok("other users cannot read someone's history");
await rejects(as(A, `INSERT INTO credential_history (credential_id, snapshot) VALUES ($1, '{}')`, [credA]), 'history cannot be forged by clients');
await as(A, `DELETE FROM credential_history WHERE credential_id = $1`, [credA]);
assert.equal((await as(A, `SELECT 1 FROM credential_history WHERE credential_id = $1`, [credA])).rows.length, 20);
ok('history cannot be deleted by clients');

console.log('Team vaults');
const vault = (await as(A, `SELECT public.create_shared_vault('Eng', 'wrapped-a') AS id`)).rows[0].id;
await as(A, `INSERT INTO vault_members (vault_id, user_id, role, wrapped_vault_key) VALUES ($1, $2, 'member', 'wrapped-b')`, [vault, B]);
const vcred = (await as(A, `INSERT INTO credentials (owner_id, vault_id, encrypted_password, enc_version) VALUES ($1, $2, 'v2:t1', 2) RETURNING id`, [A, vault])).rows[0].id;
assert.equal((await as(B, `SELECT 1 FROM credentials WHERE id = $1`, [vcred])).rows.length, 1); ok('member can read team items');
assert.equal((await as(C, `SELECT 1 FROM credentials WHERE id = $1`, [vcred])).rows.length, 0); ok('non-member cannot read team items');
assert.equal((await as(B, `UPDATE credentials SET encrypted_password = 'v2:hack' WHERE id = $1 RETURNING id`, [vcred])).rows.length, 0);
ok('member (read-only) cannot edit team items');
await rejects(as(B, `INSERT INTO credentials (owner_id, vault_id, enc_version) VALUES ($1, $2, 2)`, [B, vault]), 'member cannot add team items');
await as(A, `UPDATE credentials SET encrypted_password = 'v2:t2' WHERE id = $1`, [vcred]);
assert.equal((await as(B, `SELECT 1 FROM credential_history WHERE credential_id = $1`, [vcred])).rows.length, 1); ok('members can read team item history');
assert.equal((await as(C, `SELECT 1 FROM credential_history WHERE credential_id = $1`, [vcred])).rows.length, 0); ok('non-members cannot read team item history');

const members = (await as(B, `SELECT * FROM public.get_vault_members($1)`, [vault])).rows;
assert.deepEqual(members.map((m) => [m.email, m.role]), [['a@x.test', 'owner'], ['b@x.test', 'member']]); ok('get_vault_members lists owner first');
await rejects(as(C, `SELECT * FROM public.get_vault_members($1)`, [vault]), 'non-member cannot list members');

assert.equal((await as(A, `UPDATE shared_vaults SET name = 'Engineering' WHERE id = $1 RETURNING id`, [vault])).rows.length, 1);
ok('owner can rename team (was broken before this migration)');
assert.equal((await as(B, `UPDATE shared_vaults SET name = 'x' WHERE id = $1 RETURNING id`, [vault])).rows.length, 0); ok('member cannot rename team');
assert.equal((await as(B, `DELETE FROM shared_vaults WHERE id = $1 RETURNING id`, [vault])).rows.length, 0); ok('member cannot delete team');
console.log('Invitations');
const inv = (await as(A, `INSERT INTO team_members (vault_owner_id, member_email, team_id, role) VALUES ($1, 'new@x.test', $2, 'admin') RETURNING id`, [A, vault])).rows[0].id;
ok('team owner can invite someone into the team as admin');
await rejects(as(B, `INSERT INTO team_members (vault_owner_id, member_email, team_id) VALUES ($1, 'z@x.test', $2)`, [B, vault]), 'read-only member cannot invite into the team');
await rejects(as(C, `INSERT INTO team_members (vault_owner_id, member_email, team_id) VALUES ($1, 'z@x.test', $2)`, [C, vault]), 'outsider cannot invite into the team');
const sent = (await as(A, `SELECT * FROM public.prepare_invite_email($1)`, [inv])).rows;
assert.deepEqual(sent.map((r) => [r.recipient_email, r.inviter_email, r.team_name]), [['new@x.test', 'a@x.test', 'Engineering']]);
ok('prepare_invite_email returns recipient, inviter and team');
assert.equal((await as(A, `SELECT * FROM public.prepare_invite_email($1)`, [inv])).rows.length, 0); ok('resend within 10 minutes is refused');
assert.equal((await as(C, `SELECT * FROM public.prepare_invite_email($1)`, [inv])).rows.length, 0); ok("cannot send someone else's invite");
assert.equal((await as(C, `SELECT * FROM team_members`)).rows.length, 0); ok("cannot see someone else's invites");

console.log('Team key rotation');
const fullItems = JSON.stringify([{ id: vcred, encrypted_password: 'v2:new-key-ct', encrypted_title: 'v2:new-title' }]);
const fullKeys = JSON.stringify([{ user_id: A, wrapped_vault_key: 'new-a' }, { user_id: B, wrapped_vault_key: 'new-b' }]);
await rejects(as(B, `SELECT public.rotate_vault_key($1, $2, $3)`, [vault, fullItems, fullKeys]), 'member cannot rotate the key');
await rejects(as(A, `SELECT public.rotate_vault_key($1, $2, $3)`, [vault, fullItems, JSON.stringify([{ user_id: A, wrapped_vault_key: 'new-a' }])]), 'rotation missing a member is refused');
await rejects(as(A, `SELECT public.rotate_vault_key($1, '[]', $2)`, [vault, fullKeys]), 'rotation missing an item is refused');
assert.equal((await as(A, `SELECT encrypted_password FROM credentials WHERE id = $1`, [vcred])).rows[0].encrypted_password, 'v2:t2');
ok('refused rotations change nothing');
await as(A, `SELECT public.rotate_vault_key($1, $2, $3)`, [vault, fullItems, fullKeys]);
assert.equal((await as(B, `SELECT encrypted_password FROM credentials WHERE id = $1`, [vcred])).rows[0].encrypted_password, 'v2:new-key-ct');
assert.equal((await as(B, `SELECT wrapped_vault_key FROM vault_members WHERE vault_id = $1 AND user_id = $2`, [vault, B])).rows[0].wrapped_vault_key, 'new-b');
assert.equal((await as(B, `SELECT 1 FROM credential_history WHERE credential_id = $1`, [vcred])).rows.length, 0);
ok('rotation swaps items + member keys together and drops old-key history');
await as(A, `UPDATE shared_vaults SET key_rotation_needed = TRUE WHERE id = $1`, [vault]);
await as(A, `SELECT public.rotate_vault_key($1, $2, $3)`, [vault, fullItems, fullKeys]);
assert.equal((await as(A, `SELECT key_rotation_needed FROM shared_vaults WHERE id = $1`, [vault])).rows[0].key_rotation_needed, false);
ok('rotation clears the needs-rotation flag');

assert.equal((await as(B, `DELETE FROM vault_members WHERE vault_id = $1 AND user_id = $2 RETURNING id`, [vault, B])).rows.length, 1); ok('member can leave');
assert.equal((await as(A, `SELECT key_rotation_needed FROM shared_vaults WHERE id = $1`, [vault])).rows[0].key_rotation_needed, true);
ok('a member leaving flags the team for key rotation');
assert.equal((await as(A, `DELETE FROM shared_vaults WHERE id = $1 RETURNING id`, [vault])).rows.length, 1); ok('owner can delete team');
assert.equal((await as(A, `SELECT 1 FROM credentials WHERE id = $1`, [vcred])).rows.length, 0); ok('deleting a team deletes its items');

console.log('Organization members');
const org = (await db.query(`INSERT INTO organizations (name, public_key) VALUES ('Org', 'pk') RETURNING id`)).rows[0].id;
await db.query(`INSERT INTO org_members (org_id, user_id, role, wrapped_org_key) VALUES ($1, $2, 'superadmin', 'w')`, [org, A]);
const add = (who, email, role = 'user', aal = 'aal2') => as(who, `SELECT public.add_org_member($1, $2, $3)`, [org, email, role], aal);
await rejects(add(A, 'b@x.test', 'user', 'aal1'), 'adding needs an authenticator-verified session');
await rejects(add(A, 'nobody@x.test'), 'unknown email is refused');
await rejects(add(A, 'b@x.test', 'superadmin'), 'cannot add straight in as superadmin');
await add(A, ' B@X.test ');
assert.equal((await as(A, `SELECT role FROM org_members WHERE org_id = $1 AND user_id = $2`, [org, B])).rows[0].role, 'user');
ok('superadmin adds a member by email (case/space-insensitive)');
await rejects(add(A, 'b@x.test'), 'adding twice is refused');
await rejects(add(B, 'c@x.test'), 'a plain member cannot add people');
await rejects(as(A, `INSERT INTO org_members (org_id, user_id, role) VALUES ($1, $2, 'user')`, [org, C]), 'direct inserts into org_members stay blocked');
assert.equal((await as(A, `SELECT action FROM organization_audit_logs WHERE org_id = $1 AND action = 'member.added'`, [org])).rows.length, 1);
ok('adding is written to the audit log');
const remove = (who, target, aal = 'aal2') => as(who, `SELECT public.remove_org_member($1, $2)`, [org, target], aal);
await rejects(remove(A, B, 'aal1'), 'removing needs an authenticator-verified session');
await rejects(remove(B, A), 'a plain member cannot remove people');
await rejects(remove(A, A), 'cannot remove yourself');
await remove(A, B);
assert.equal((await db.query(`SELECT 1 FROM org_members WHERE org_id = $1 AND user_id = $2`, [org, B])).rows.length, 0);
ok('superadmin removes a member');

console.log('Email senders');
await db.query(`INSERT INTO email_senders (org_id, provider, email, encrypted_refresh_token) VALUES ($1, 'google', 'team@x.test', 'enc:secret')`, [org]);
assert.equal((await as(A, `SELECT * FROM email_senders`)).rows.length, 0); ok('clients cannot read stored tokens, even superadmins');
await rejects(as(A, `INSERT INTO email_senders (user_id, provider, email, encrypted_refresh_token) VALUES ($1, 'google', 'x', 'y')`, [A]), 'clients cannot write senders');
let sender = (await as(A, `SELECT public.get_email_sender() AS s`)).rows[0].s;
assert.deepEqual([sender.scope, sender.can_manage, sender.provider, sender.email], ['organization', true, 'google', 'team@x.test']);
assert.equal('encrypted_refresh_token' in sender, false); ok('superadmin sees the org sender (no token) and can manage it');
await db.query(`INSERT INTO org_members (org_id, user_id, role) VALUES ($1, $2, 'user')`, [org, C]);
sender = (await as(C, `SELECT public.get_email_sender() AS s`)).rows[0].s;
assert.deepEqual([sender.email, sender.can_manage], ['team@x.test', false]); ok('a plain member sees it but cannot manage it');
sender = (await as(B, `SELECT public.get_email_sender() AS s`)).rows[0].s;
assert.deepEqual([sender.scope, sender.can_manage, sender.email], ['personal', true, null]); ok('a user without an organization manages their own sender');
await rejects(db.query(`INSERT INTO email_senders (org_id, user_id, provider, email, encrypted_refresh_token) VALUES ($1, $2, 'google', 'x', 'y')`, [org, B]), 'a sender belongs to an org OR a person, not both');

console.log('\nAll database checks passed.');
