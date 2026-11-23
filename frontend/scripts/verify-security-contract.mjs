import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const frontendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const projectDir = path.resolve(frontendDir, '..');
const migrationsDir = path.join(projectDir, 'supabase', 'migrations');

const migrationNames = (await readdir(migrationsDir))
  .filter((name) => name.endsWith('.sql'))
  .sort();
const migrations = (
  await Promise.all(
    migrationNames.map((name) => readFile(path.join(migrationsDir, name), 'utf8')),
  )
).join('\n');
const hardeningMigration = await readFile(
  path.join(migrationsDir, '20261008000000_security_hardening.sql'),
  'utf8',
);
const vaultsPage = await readFile(
  path.join(frontendDir, 'src', 'pages', 'Vaults.tsx'),
  'utf8',
);
const teamsLib = await readFile(
  path.join(frontendDir, 'src', 'lib', 'teams.ts'),
  'utf8',
);
const shareForm = await readFile(
  path.join(frontendDir, 'src', 'components', 'ShareCredentialForm.tsx'),
  'utf8',
);
const sharingLib = await readFile(
  path.join(frontendDir, 'src', 'lib', 'sharing.ts'),
  'utf8',
);
const dashboard = await readFile(
  path.join(frontendDir, 'src', 'pages', 'Dashboard.tsx'),
  'utf8',
);
const credentialForm = await readFile(
  path.join(frontendDir, 'src', 'components', 'CredentialForm.tsx'),
  'utf8',
);
const vaultLib = await readFile(
  path.join(frontendDir, 'src', 'lib', 'vault.ts'),
  'utf8',
);
const importer = await readFile(
  path.join(frontendDir, 'src', 'lib', 'importer.ts'),
  'utf8',
);
const authContext = await readFile(
  path.join(frontendDir, 'src', 'context', 'AuthContext.tsx'),
  'utf8',
);
const aiMapFunction = await readFile(
  path.join(projectDir, 'supabase', 'functions', 'ai-map-columns', 'index.ts'),
  'utf8',
);
const settings = await readFile(
  path.join(frontendDir, 'src', 'pages', 'Settings.tsx'),
  'utf8',
);
const forgotPassword = await readFile(
  path.join(frontendDir, 'src', 'pages', 'ForgotPassword.tsx'),
  'utf8',
);
const shareEmailFunction = await readFile(
  path.join(projectDir, 'supabase', 'functions', 'send-share-email', 'index.ts'),
  'utf8',
);

assert.match(
  migrations,
  /CREATE TABLE IF NOT EXISTS public\.user_keys/i,
  'A clean database must create user_keys before the frontend uses it.',
);
assert.match(
  migrations,
  /CREATE OR REPLACE FUNCTION public\.create_shared_vault/i,
  'Shared-vault creation must use an atomic database function.',
);
assert.match(
  migrations,
  /CREATE OR REPLACE FUNCTION public\.create_organization/i,
  'Organization creation must use an atomic database function.',
);
assert.doesNotMatch(
  migrations,
  /CREATE POLICY\s+"Anyone can create an org"/i,
  'Anonymous organization creation must not be enabled.',
);
assert.doesNotMatch(
  migrations,
  /auth\.uid\(\)\s*=\s*user_id\s+AND\s+role\s*=\s*'owner'/i,
  'Users must not be able to insert themselves as owner of an existing vault.',
);
assert.match(
  teamsLib,
  /supabase\.rpc\('create_shared_vault'/,
  'The frontend must use atomic shared-vault creation.',
);
for (const [name, source] of [['Vaults page', vaultsPage], ['teams lib', teamsLib]]) {
  assert.doesNotMatch(
    source,
    /from\('shared_vaults'\)\.insert/,
    `${name} must not directly create shared-vault rows.`,
  );
}
assert.doesNotMatch(
  vaultsPage,
  /from\('vault_members'\)\.delete/,
  'Member removal must go through lib/teams.ts so key rotation always follows.',
);
assert.match(
  migrations,
  /CREATE OR REPLACE FUNCTION public\.rotate_vault_key/i,
  'Team key rotation must be an atomic database function.',
);
assert.match(
  migrations,
  /AFTER DELETE ON public\.vault_members[\s\S]*flag_vault_key_rotation/i,
  'Any member departure must flag the team for key rotation.',
);
assert.match(
  teamsLib,
  /export async function removeMemberAndRotate[\s\S]*?rotateTeamKey\(/,
  'Removing a member must rotate the team key.',
);
assert.match(
  teamsLib,
  /supabase\.rpc\('rotate_vault_key'/,
  'Key rotation must use the atomic database function.',
);
assert.match(
  migrations,
  /CREATE OR REPLACE FUNCTION public\.create_credential_share/i,
  'Credential sharing must validate ownership in a database function.',
);
assert.match(
  sharingLib,
  /supabase\.rpc\('create_credential_share'/,
  'The frontend must create credential shares through the ownership-validating function.',
);
assert.doesNotMatch(
  shareForm,
  /from\('credential_shares'\)\s*\.insert/,
  'The frontend must not directly insert credential shares.',
);
for (const [name, source] of [
  ['dashboard', dashboard],
  ['settings', settings],
]) {
  assert.doesNotMatch(
    source,
    /sessionStorage\.(?:getItem|setItem)\(['"]vaultKey['"]\)/,
    `${name} must not persist the master password in sessionStorage.`,
  );
}
assert.match(
  vaultLib,
  /title:\s*'encrypted_title'/,
  'Credential titles must be written to encrypted storage.',
);
assert.match(
  vaultLib,
  /title:\s*null/,
  'Credential writes must clear legacy plaintext title storage.',
);
for (const [name, source] of [
  ['CredentialForm', credentialForm],
  ['importer', importer],
]) {
  assert.match(
    source,
    /encryptCredentialFields\(/,
    `${name} must encrypt credential fields through lib/vault before writing.`,
  );
  assert.doesNotMatch(
    source,
    /logActivity\([^)]*title/,
    `${name} must not write plaintext titles into the audit log.`,
  );
}
assert.doesNotMatch(
  authContext,
  /rawMasterPassword|sessionStorage|localStorage/,
  'The master password must never be held in app state or browser storage.',
);
assert.match(
  aiMapFunction,
  /body\?\.headers/,
  'The AI mapper must read only header names from the request.',
);
assert.doesNotMatch(
  aiMapFunction,
  /body\?\.(?:rows|values|data|records)/,
  'The AI mapper must never receive credential values.',
);
assert.match(
  hardeningMigration,
  /CREATE POLICY "Users can read their own or colleagues' profiles"/,
  'Profiles must not remain globally readable.',
);
assert.match(
  hardeningMigration,
  /DROP POLICY IF EXISTS "Anyone can read profiles"/,
  'The legacy global profile-directory policy must be removed.',
);
assert.match(
  shareEmailFunction,
  /payload\.(?:shareIds|shareId)/,
  'Share email notifications must be driven by a share identifier.',
);
assert.match(
  hardeningMigration,
  /notification_sent_at TIMESTAMPTZ/,
  'Shares must record whether their notification has already been prepared.',
);
assert.match(
  shareEmailFunction,
  /prepare_share_notification/,
  'A share notification must be consumed server-side before sending email.',
);
assert.doesNotMatch(
  shareEmailFunction,
  /const \{ to, from, title \}/,
  'Share email notifications must not trust arbitrary recipient or HTML fields.',
);
assert.doesNotMatch(
  forgotPassword,
  /resetPasswordForEmail/,
  'The password reset route must not reset a master password that encrypts existing vault data.',
);

console.log(`Security contract verified across ${migrationNames.length} migrations.`);
