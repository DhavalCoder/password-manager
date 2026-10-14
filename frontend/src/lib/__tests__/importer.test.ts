import { describe, expect, it, vi } from 'vitest';

vi.mock('../supabase', () => ({ supabase: {}, logActivity: vi.fn() }));
vi.mock('../groqService', () => ({ getSmartColumnMapping: vi.fn() }));

const { classifyRow, resolveMapping, checkMappingAgainstValues, unmappedHeaders, prepareImport, urlFromTitle, splitTitle, typeHintFromTitle, isGenericSheet } = await import('../importer');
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

describe('workbooks whose tabs name columns differently', () => {
  // Like a real company sheet: each tab has its own header wording and a merged title row.
  function workbook() {
    const wb = XLSX.utils.book_new();
    const tab = (rows: string[][], mergeTitle = true) => {
      const ws = XLSX.utils.aoa_to_sheet(rows);
      if (mergeTitle) ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 3 } }];
      return ws;
    };
    XLSX.utils.book_append_sheet(wb, tab([
      ['SOURCECATCH', '', '', ''],
      ['Social Accounts', 'UserName', 'Password', 'Verification'],
      ['Instagram', 'brand_main', 'dummy-1', 'OTP on office phone'],
    ]), 'SourceCatch');
    XLSX.utils.book_append_sheet(wb, tab([
      ['Other Platforms', '', '', ''],
      ['Platform', 'Username', 'Password', 'Authentication'],
      ['Quickemailverification.com', 'ops@x.test', '', 'Email Verify'],
      ['Rate Calculator - https://rate.x.test/', 'admin', 'dummy-2', ''],
      ['Gemini Api Key', '', 'dummy-key', ''],
    ]), 'Other Platforms');
    XLSX.utils.book_append_sheet(wb, tab([
      ['Rimacle', '', '', ''],
      ['Platforms', 'Username', 'Password', 'Updated At'],
      ['razorpay test acc', 'r@x.test', 'dummy-3', '12 Oct 2026'],
    ]), 'Rimacle');
    return new File([XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer], 'company.xlsx');
  }

  it('maps every tab onto one set of columns, and never mistakes a merged title for headers', async () => {
    vi.mocked(getSmartColumnMapping).mockResolvedValue(null);
    const p = await prepareImport(workbook());
    expect(p.rows).toHaveLength(5);
    const { titleColumn: t, usernameColumn: u, passwordColumn: pw } = p.mapping;
    expect(p.rows.map((r) => r[t])).toEqual(['Instagram', 'Quickemailverification.com', 'Rate Calculator - https://rate.x.test/', 'Gemini Api Key', 'razorpay test acc']);
    expect(p.rows[1][u]).toBe('ops@x.test'); // "Username" on one tab, "UserName" on another
    expect(p.rows[4][pw]).toBe('dummy-3');
    expect(unmappedHeaders(p.headers, p.mapping).sort()).toEqual(['Authentication', 'Updated At', 'Verification']);
    expect(p.sheetsAsClients).toBe(true);
  });
});

describe('title helpers', () => {
  it('finds sign-in links from domains and platform names', () => {
    expect(urlFromTitle('Quickemailverification.com')).toBe('https://quickemailverification.com/');
    expect(urlFromTitle('Instagram')).toBe('https://www.instagram.com/');
    expect(urlFromTitle('razorpay test acc')).toBe('https://dashboard.razorpay.com/');
    expect(urlFromTitle('Zoho Campaigns')).toBe('https://campaigns.zoho.com/');
    expect(urlFromTitle('Xerox printer')).toBe(''); // short keys like "x" only match exactly
    expect(urlFromTitle('wp-admin')).toBe(''); // WordPress, but self-hosted: no single sign-in page
  });

  it('splits a link out of the title', () => {
    expect(splitTitle('Rate Calculator - https://rate.x.test/')).toEqual({ title: 'Rate Calculator', url: 'https://rate.x.test/' });
    expect(splitTitle(['skerp nocodb -', 'https://erp.x.test:8443/'].join(String.fromCharCode(13, 10)))).toEqual({ title: 'skerp nocodb', url: 'https://erp.x.test:8443/' });
    expect(splitTitle('  Plain   title ')).toEqual({ title: 'Plain title', url: '' });
  });

  it('files key-like rows as keys', () => {
    expect(classifyRow(typeHintFromTitle('Gemini Api Key'), { ...empty, password: 'k' })).toBe('api_key');
    expect(classifyRow(typeHintFromTitle('secreat key'), { ...empty, password: 'k' })).toBe('key');
    expect(classifyRow(typeHintFromTitle('Instagram'), { ...empty, password: 'p', username: 'u' })).toBe('password');
  });

  it('treats generic tabs as categories, not clients', () => {
    expect(isGenericSheet('Other Platforms')).toBe(true);
    expect(isGenericSheet('Sheet1')).toBe(true);
    expect(isGenericSheet('SourceCatch')).toBe(false);
  });
});

describe('import with recognized key formats', () => {
  it('files a key under the right type and names it when the title is generic', async () => {
    const { buildImportRecords } = await import('../importer');
    const rows = [
      { Title: 'secret key', Password: 'sk_live_' + 'aB3dE5gH7jK9mN1pQ2rS4tU6', Username: '' },
      { Title: 'Instagram', Password: 'Croissant!Oven-2291', Username: 'brand' },
    ];
    const headers = ['Title', 'Username', 'Password'];
    const [stripe, login] = buildImportRecords({ rows, headers, mapping: resolveMapping(headers, null), sheets: [null, null], sheetsAsClients: false });
    expect(stripe).toMatchObject({ type: 'key', fields: { title: 'Stripe · secret key', password: '', url: 'https://dashboard.stripe.com/apikeys' } });
    expect(stripe.fields.secretKey).toMatch(/^sk_live_/);
    expect(login).toMatchObject({ type: 'password', fields: { title: 'Instagram', url: 'https://www.instagram.com/' } });
  });
});

describe('rows that only say what they hold', () => {
  it('take the company from the row above, within the same tab', async () => {
    const { buildImportRecords } = await import('../importer');
    const rows = [
      { Title: 'Razorpay', Username: 'ops@x.test', Password: 'dummy-1' },
      { Title: 'key id', Username: '', Password: 'rzp_live_' + 'aB3dE5gH7jK9mN' },
      { Title: 'key secret', Username: '', Password: 'aB3dE5gH7jK9mN1pQ2rS4tU6' },
      { Title: 'Rate Calculator', Username: 'admin', Password: 'dummy-2' },
      { Title: 'db pass', Username: '', Password: 'dummy-3' },
      { Title: 'secret key', Username: '', Password: 'dummy-4' },
    ];
    const headers = ['Title', 'Username', 'Password'];
    const r = buildImportRecords({ rows, headers, mapping: resolveMapping(headers, null), sheets: ['A', 'A', 'A', 'A', 'A', 'B'], sheetsAsClients: false });
    expect(r.map((x) => x.fields.title)).toEqual([
      'Razorpay',
      'Razorpay · key id', // its own format names the company; the sheet's wording stays
      'Razorpay · key secret', // inherited
      'Rate Calculator',
      'Rate Calculator · db pass', // named row above: same context
      'secret key', // new tab: no context
    ]);
    expect(r[2].fields.url).toBe('https://dashboard.razorpay.com/');
  });
});

describe('sheets with only Username / Password columns', () => {
  const headers = ['Title', 'Username', 'Password'];
  const build = async (rows: Record<string, string>[], sheets: (string | null)[] = rows.map(() => null), sheetsAsClients = false) => {
    const { buildImportRecords } = await import('../importer');
    return buildImportRecords({ rows, headers, mapping: resolveMapping(headers, null), sheets, sheetsAsClients });
  };

  it('moves key pairs out of Username / Password into API key / Secret key', async () => {
    const [rzp, gemini, site, secret, login] = await build([
      { Title: 'razorpay', Username: 'rzp_live_' + 'aB3dE5gH7jK9mN', Password: 'aB3dE5gH7jK9mN1pQ2rS4tU6' },
      { Title: 'Gemini Api Key', Username: 'AIza' + 'aB3dE5gH7jK9mN1pQ2rS4tU6vW8xY0zaB3dE5g', Password: '' },
      { Title: 'site key', Username: '6L' + 'aB3dE5gH7jK9mN1pQ2rS4tU6vW8xY0zaB3dE5g', Password: '' },
      { Title: 'secreat key', Username: '6L' + 'zY0xW8vU6tS4rQ2pN1mK9jH7gE5dB3aaB3dE5g', Password: '' },
      { Title: 'Instagram', Username: 'brand_page', Password: 'Croissant!Oven-2291' },
    ]);
    expect(rzp).toMatchObject({ type: 'api_key', category: 'Payments', fields: { username: '', password: '' } });
    expect(rzp.fields.apiKey).toMatch(/^rzp_live_/);
    expect(rzp.fields.secretKey).toHaveLength(24);
    expect(gemini).toMatchObject({ type: 'api_key', category: 'AI', fields: { username: '' } });
    expect(site).toMatchObject({ type: 'api_key', fields: { username: '', secretKey: '' } });
    expect(site.fields.apiKey).toMatch(/^6L/);
    expect(secret).toMatchObject({ type: 'key', fields: { username: '', apiKey: '' } });
    expect(secret.fields.secretKey).toMatch(/^6L/);
    // Ordinary logins are left alone.
    expect(login).toMatchObject({ type: 'password', fields: { username: 'brand_page', password: 'Croissant!Oven-2291' } });
  });

  it('never mistakes an email or a short login for a key', async () => {
    const { fileKeyValues } = await import('../importer');
    const f = { title: 'API key portal', username: 'ops@agency.test', password: 'x', apiKey: '', secretKey: '' };
    expect(fileKeyValues(f)).toBe(f);
    const g = { title: 'Token dashboard', username: 'admin', password: 'x', apiKey: '', secretKey: '' };
    expect(fileKeyValues(g)).toBe(g);
  });
});

describe('folders follow the sheet', () => {
  const headers = ['Title', 'Username', 'Password'];
  const build = async (rows: Record<string, string>[], sheets: (string | null)[], ai = {}) => {
    const { buildImportRecords } = await import('../importer');
    return buildImportRecords({ rows, headers, mapping: resolveMapping(headers, null), sheets, sheetsAsClients: true, aiServices: ai });
  };

  it('makes every tab a folder, and sorts items into categories by company', async () => {
    const r = await build([
      { Title: 'Instagram', Username: 'brand', Password: 'p1' },
      { Title: 'razorpay', Username: 'ops@x.test', Password: 'p2' },
      { Title: 'bill.acme-client.test', Username: 'admin', Password: 'p3' },
      { Title: 'info@acme-client.test', Username: 'info@acme-client.test', Password: 'p4' },
      { Title: 'KickBox', Username: 'ops@x.test', Password: 'p5' },
    ], ['Acme', 'Acme', 'Acme', 'Acme', 'Other Platforms']);
    expect(r.map((x) => [x.project, x.category])).toEqual([
      ['Acme', 'Social & ads'],
      ['Acme', 'Payments'],
      ['Acme', 'Websites & CMS'],
      ['Acme', 'Email & SMS'],
      ['Other Platforms', 'Email & SMS'], // generic tabs are folders too
    ]);
  });

  it("uses the sheet's own headings as sub-folders", async () => {
    const r = await build([
      { Title: 'Hosting', Username: '', Password: '' },
      { Title: 'cPanel', Username: 'admin', Password: 'p1' },
      { Title: 'Client portal', Username: 'admin', Password: 'p2' },
      { Title: 'Marketing', Username: '', Password: '' },
      { Title: 'Instagram', Username: 'brand', Password: 'p3' },
    ], ['Acme', 'Acme', 'Acme', 'Acme', 'Acme']);
    expect(r.map((x) => [x.fields.title, x.category])).toEqual([
      ['cPanel', 'Hosting'],
      ['Client portal', 'Hosting'],
      ['Instagram', 'Marketing'],
    ]);
  });

  it('uses AI for platforms the catalog does not know, and remembers its answer', async () => {
    const { serviceOf } = await import('../folders');
    const [jp, typo] = await build([
      { Title: 'Jpoint', Username: 'ops@x.test', Password: 'p1' },
      { Title: 'Quirkpanel', Username: 'admin', Password: 'p2' },
    ], ['Acme', 'Acme'], {
      Jpoint: { company: 'Jpoint', category: 'Marketing & CRM' },
      Quirkpanel: { company: 'cPanel', category: 'Other' },
    });
    expect(jp.category).toBe('Marketing & CRM');
    expect(typo.category).toBe('Cloud & hosting'); // the catalog's category for cPanel wins
    expect(typo.fields.notes).toContain('Service: cPanel');
    expect(serviceOf(typo.fields)).toBe('cPanel');
  });

  it('only sends unknown, non-identifying names to AI', async () => {
    const { buildImportRecords, unknownNames } = await import('../importer');
    const rows = [
      { Title: 'Jpoint', Username: 'a', Password: 'p' },
      { Title: 'Razorpay', Username: 'a', Password: 'p' },
      { Title: 'bill.acme-client.test', Username: 'a', Password: 'p' },
      { Title: 'info@acme-client.test', Username: 'a', Password: 'p' },
    ];
    const records = buildImportRecords({ rows, headers, mapping: resolveMapping(headers, null), sheets: rows.map(() => null), sheetsAsClients: false });
    expect(unknownNames(records)).toEqual(['Jpoint']);
  });
});
