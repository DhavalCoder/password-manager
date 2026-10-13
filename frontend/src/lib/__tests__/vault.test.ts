import { describe, expect, it, vi } from 'vitest';

vi.mock('../supabase', () => ({ supabase: {}, logActivity: vi.fn() }));

// crypto.ts uses window.crypto; Node exposes the same Web Crypto API globally.
vi.stubGlobal('window', { crypto: globalThis.crypto });

const crypto = await import('../crypto');
const { decryptCredential, encryptCredentialFields, toSharePayload } = await import('../vault');

const fields = {
  title: 'GitHub', username: 'octo@example.com', password: 'p@ss w0rd ✓', apiKey: 'ak_123',
  secretKey: 'sk_456', phone: '+1 555 0100', url: 'https://github.com', notes: 'line 1\nline 2', totpSecret: 'JBSWY3DPEHPK3PXP',
};

describe('credential encryption', () => {
  it('round-trips every field and never stores plaintext', async () => {
    const key = await crypto.generateVaultKey();
    const payload = await encryptCredentialFields(fields, key);

    expect(payload.title).toBeNull();
    expect(payload.password_hash).toBeNull();
    for (const value of Object.values(payload)) {
      if (typeof value === 'string') expect(Object.values(fields)).not.toContain(value);
    }

    const row = { id: '1', created_at: '2026-01-01', credential_type: 'api_key', category_id: 'cat-1', client_id: 'cli-1', ...payload };
    const decrypted = await decryptCredential(row, key);
    expect(decrypted).toMatchObject({ ...fields, type: 'api_key', categoryId: 'cat-1', clientId: 'cli-1', vaultId: null });
    expect(decrypted.decryptError).toBeUndefined();
  });

  it('flags (rather than throws on) records encrypted with another key', async () => {
    const payload = await encryptCredentialFields(fields, await crypto.generateVaultKey());
    const result = await decryptCredential({ id: '1', created_at: '', ...payload }, await crypto.generateVaultKey());
    expect(result.decryptError).toBe(true);
    expect(result.password).toBe('');
  });

  it('maps legacy "note" type to secure_note', async () => {
    const key = await crypto.generateVaultKey();
    const row = { id: '1', created_at: '', credential_type: 'note', ...(await encryptCredentialFields(fields, key)) };
    expect((await decryptCredential(row, key)).type).toBe('secure_note');
  });

  it('keeps the share payload format recipients already decode', () => {
    expect(Object.keys(toSharePayload({ ...fields } as never)).sort()).toEqual(
      ['api_key', 'notes', 'password', 'phone', 'secret_key', 'title', 'totp_secret', 'url', 'username'],
    );
  });
});

describe('master password key wrapping', () => {
  it('unwraps with the right password and rejects the wrong one', async () => {
    const vaultKey = await crypto.generateVaultKey();
    const salt = crypto.generateSalt();
    const wrapped = await crypto.wrapVaultKey(vaultKey, await crypto.deriveKeyEncryptionKey('correct horse', salt));

    const unwrapped = await crypto.unwrapVaultKey(wrapped, await crypto.deriveKeyEncryptionKey('correct horse', salt));
    const ct = await crypto.encryptItemData('secret', vaultKey);
    expect(await crypto.decryptItemDataV2(ct, unwrapped)).toBe('secret');

    await expect(crypto.unwrapVaultKey(wrapped, await crypto.deriveKeyEncryptionKey('wrong', salt))).rejects.toThrow();
  });
});
