import { describe, expect, it, vi } from 'vitest';

vi.mock('../supabase', () => ({ supabase: {}, logActivity: vi.fn() }));
vi.mock('../groqService', () => ({ getSmartColumnMapping: vi.fn() }));

const { classifyRow, resolveMapping } = await import('../importer');

const empty = { password: '', apiKey: '', secretKey: '', username: '', notes: '' };

describe('resolveMapping', () => {
  // Header row of frontend/sample-vault-import.csv
  const sample = ['Project', 'Asset Label', 'Login / Client ID', 'Secret Value', 'Endpoint', 'Record Kind', 'Folder Hint', 'Notes'];

  it('maps the bundled sample file without any AI help', () => {
    const m = resolveMapping(sample, null);
    expect(m.titleColumn).toBe('Asset Label');
    expect(m.usernameColumn).toBe('Login / Client ID');
    expect(m.passwordColumn).toBe('Secret Value');
    expect(m.urlColumn).toBe('Endpoint');
    expect(m.typeColumn).toBe('Record Kind');
    expect(m.categoryColumn).toBe('Folder Hint');
    expect(m.projectColumn).toBe('Project');
    expect(m.notesColumn).toBe('Notes');
  });

  it('prefers exact header matches over the AI, and AI over fuzzy guesses', () => {
    const m = resolveMapping(['Name', 'Pass Phrase Field', 'Account Email'], {
      titleColumn: 'Account Email', // wrong: exact "Name" must win
      passwordColumn: 'Pass Phrase Field',
      usernameColumn: 'Account Email',
    });
    expect(m.titleColumn).toBe('Name');
    expect(m.passwordColumn).toBe('Pass Phrase Field');
    expect(m.usernameColumn).toBe('Account Email');
  });

  it('ignores AI answers that are not real headers', () => {
    expect(resolveMapping(['title'], { passwordColumn: 'password' }).passwordColumn).toBe('');
  });

  it('never feeds one column into two secret fields', () => {
    const m = resolveMapping(['Secret'], { passwordColumn: 'Secret', apiKeyColumn: 'Secret', secretKeyColumn: 'Secret' });
    const secretUses = [m.passwordColumn, m.apiKeyColumn, m.secretKeyColumn].filter(Boolean);
    expect(secretUses).toHaveLength(1);
  });

  it('understands flattened Bitwarden JSON keys', () => {
    const m = resolveMapping(['name', 'login.username', 'login.password', 'login.uris.uri', 'login.totp', 'notes'], null);
    expect(m.usernameColumn).toBe('login.username');
    expect(m.passwordColumn).toBe('login.password');
    expect(m.totpColumn).toBe('login.totp');
    expect(m.urlColumn).toBe('login.uris.uri');
  });
});

describe('classifyRow', () => {
  it('uses the row type value first', () => {
    expect(classifyRow('API Key', { ...empty, password: 'x' })).toBe('api_key');
    expect(classifyRow('SSH Key', empty)).toBe('key');
    expect(classifyRow('Secure Note', empty)).toBe('secure_note');
    expect(classifyRow('Password', empty)).toBe('password');
  });

  it('falls back to which values the row actually has', () => {
    expect(classifyRow('', { ...empty, password: 'pw', username: 'u' })).toBe('password');
    expect(classifyRow('', { ...empty, apiKey: 'k' })).toBe('api_key');
    expect(classifyRow('', { ...empty, secretKey: 's' })).toBe('key');
    expect(classifyRow('', { ...empty, notes: 'just text' })).toBe('secure_note');
  });

  it('is not fooled by a column called "Secret Value" holding passwords', () => {
    // Regression: rows were classified by column NAME, so every row became a key.
    expect(classifyRow('', { ...empty, password: 'hunter2', username: 'me' })).toBe('password');
  });
});
