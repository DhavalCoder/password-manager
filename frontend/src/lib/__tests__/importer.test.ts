import { describe, expect, it, vi } from 'vitest';

vi.mock('../supabase', () => ({ supabase: {}, logActivity: vi.fn() }));
vi.mock('../groqService', () => ({ getSmartColumnMapping: vi.fn() }));

const { classifyRow, resolveMapping, checkMappingAgainstValues, unmappedHeaders, prepareImport } = await import('../importer');
const { getSmartColumnMapping } = await import('../groqService');
const XLSX = await import('xlsx');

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

describe('checkMappingAgainstValues', () => {
  const base = resolveMapping(['Site', 'Password', 'Kind', 'Authentication'], null);

  it('drops a "type" column whose values are free text, not labels', () => {
    const rows = ['OTP on the office phone', 'Recovery email a@x.test', 'Ask Priya for the code', 'b@x.test backup', 'None needed']
      .map((Authentication) => ({ Site: 's', Password: 'p', Kind: '', Authentication }));
    expect(checkMappingAgainstValues({ ...base, typeColumn: 'Authentication' }, rows).typeColumn).toBe('');
  });

  it('keeps a real type column', () => {
    const rows = ['Login', 'Login', 'API key', 'Login', 'Note', 'Login'].map((Kind) => ({ Site: 's', Password: 'p', Kind, Authentication: '' }));
    expect(checkMappingAgainstValues({ ...base, typeColumn: 'Kind' }, rows).typeColumn).toBe('Kind');
  });

  it('only accepts real authenticator secrets as TOTP', () => {
    const text = [{ Site: 's', Password: 'p', Kind: '', Authentication: 'Google Authenticator on my phone' }];
    expect(checkMappingAgainstValues({ ...base, totpColumn: 'Authentication' }, text).totpColumn).toBe('');
    const secrets = [{ Site: 's', Password: 'p', Kind: '', Authentication: 'JBSW Y3DP EHPK 3PXP' }, { Site: 's', Password: 'p', Kind: '', Authentication: 'otpauth://totp/x?secret=JBSWY3DPEHPK3PXP' }];
    expect(checkMappingAgainstValues({ ...base, totpColumn: 'Authentication' }, secrets).totpColumn).toBe('Authentication');
  });

  it('lists columns no field uses (kept in Notes)', () => {
    expect(unmappedHeaders(['Site', 'Password', 'Authentication'], resolveMapping(['Site', 'Password', 'Authentication'], null))).toEqual(['Authentication']);
  });
});

describe('prepareImport with an agency workbook', () => {
  // Same layout as a real client sheet: merged title row, header on row 2,
  // a title + password merged over two logins, blank rows, one sheet per client.
  function workbook() {
    const wb = XLSX.utils.book_new();
    const a = XLSX.utils.aoa_to_sheet([
      ['ACME AGENCY', '', '', ''],
      ['Social Accounts', 'UserName', 'Password', 'Authentication'],
      ['Instagram', 'brand_main', 'dummy-1', 'OTP on office phone'],
      ['Facebook', 'brand.page', 'dummy-2', ''],
      ['Google Ads', 'ads@x.test', 'dummy-3', ''],
      ['', 'ads2@x.test', '', ''],
      ['', '', '', ''],
      ['', '', '', ''],
    ]);
    a['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 3 } }, { s: { r: 4, c: 0 }, e: { r: 5, c: 0 } }, { s: { r: 4, c: 2 }, e: { r: 5, c: 2 } }];
    const b = XLSX.utils.aoa_to_sheet([
      ['ACME AGENCY', '', '', ''],
      ['Social Accounts', 'UserName', 'Password', 'Authentication'],
      ['LinkedIn', 'li@x.test', 'dummy-4', 'Recovery: a@x.test'],
    ]);
    XLSX.utils.book_append_sheet(wb, a, 'Bluebird');
    XLSX.utils.book_append_sheet(wb, b, 'Northwind');
    const bytes = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    return new File([bytes], 'clients.xlsx');
  }

  it('finds the header row, fills merges, skips blanks and uses sheets as clients', async () => {
    // What the live AI answered for these headers: it filed Authentication as the record type.
    vi.mocked(getSmartColumnMapping).mockResolvedValue({ titleColumn: 'Social Accounts', usernameColumn: 'UserName', passwordColumn: 'Password', typeColumn: 'Authentication' });
    const prepared = await prepareImport(workbook());
    expect(prepared.rows).toHaveLength(5);
    expect(prepared.mapping.titleColumn).toBe('Social Accounts');
    expect(prepared.mapping.typeColumn).toBe('');
    const second = prepared.rows[3];
    expect(second).toMatchObject({ 'Social Accounts': 'Google Ads', UserName: 'ads2@x.test', Password: 'dummy-3' });
    expect(prepared.sheets).toEqual(['Bluebird', 'Bluebird', 'Bluebird', 'Bluebird', 'Northwind']);
    expect(prepared.sheetsAsClients).toBe(true);
    expect(unmappedHeaders(prepared.headers, prepared.mapping)).toEqual(['Authentication']);
  });
});
