import { describe, expect, it } from 'vitest';
import { describeKey, identifyKey } from '../keyFormats';
import { groupByService, serviceOf } from '../folders';

// Made-up values with the right shape only.
const fake = (prefix: string, n: number, chars = 'aB3dE5gH7jK9mN1pQ2rS4tU6vW8xY0z') =>
  prefix + Array.from({ length: n }, (_, i) => chars[i % chars.length]).join('');

describe('identifyKey', () => {
  it('recognizes payment keys and their mode', () => {
    expect(describeKey(identifyKey(fake('rzp_live_', 14))!)).toBe('Razorpay Key ID (live)');
    expect(describeKey(identifyKey(fake('rzp_test_', 14))!)).toBe('Razorpay Key ID (test)');
    expect(identifyKey(fake('sk_live_', 24))).toMatchObject({ service: 'Stripe', kind: 'Secret key', secret: true, mode: 'live' });
    expect(identifyKey(fake('pk_test_', 24))).toMatchObject({ service: 'Stripe', kind: 'Publishable key', secret: false, mode: 'test' });
    expect(identifyKey(fake('whsec_', 32))).toMatchObject({ service: 'Stripe', kind: 'Webhook secret' });
  });

  it('recognizes cloud, AI and messaging keys', () => {
    expect(identifyKey('AKIA' + 'ABCDEFGHIJKLMNOP')).toMatchObject({ service: 'AWS', kind: 'Access key ID' });
    expect(identifyKey(fake('AIza', 35))).toMatchObject({ service: 'Google', kind: 'API key' });
    expect(identifyKey(fake('6L', 38))).toMatchObject({ service: 'Google reCAPTCHA', kind: 'Site key' });
    expect(identifyKey(fake('sk-proj-', 40))).toMatchObject({ service: 'OpenAI' });
    expect(identifyKey(fake('sk-ant-', 40))).toMatchObject({ service: 'Anthropic' });
    expect(identifyKey(fake('gsk_', 52))).toMatchObject({ service: 'Groq' });
    expect(identifyKey('123456789:' + fake('', 35))).toMatchObject({ service: 'Telegram', kind: 'Bot token' });
    expect(identifyKey('-----BEGIN RSA PRIVATE KEY-----\nMIIE...')).toMatchObject({ kind: 'Private key' });
  });

  it('does not mistake ordinary passwords or plain random secrets for known keys', () => {
    expect(identifyKey('Croissant!Oven-2291')).toBeNull();
    expect(identifyKey('hunter2')).toBeNull();
    expect(identifyKey(fake('', 24))).toBeNull(); // e.g. a Razorpay key secret has no prefix
  });
});

describe('collections (group by service)', () => {
  const item = (title: string, extra: Partial<{ url: string; password: string; apiKey: string; secretKey: string }> = {}) =>
    ({ title, url: '', password: '', apiKey: '', secretKey: '', ...extra });

  it('works out the service from the key format, the title, or the website', () => {
    expect(serviceOf(item('Key ID', { apiKey: fake('rzp_live_', 14) }))).toBe('Razorpay');
    expect(serviceOf(item('razorpay test acc'))).toBe('Razorpay');
    expect(serviceOf(item('Google Ads - main'))).toBe('Google Ads');
    expect(serviceOf(item('Billing portal', { url: 'https://www.example.com/login' }))).toBe('example.com');
    expect(serviceOf(item('wp-admin'))).toBe('');
  });

  it('collects every Razorpay item together, unknown ones last', () => {
    const groups = groupByService([
      item('Razorpay'),
      item('wp-admin'),
      item('Key ID', { apiKey: fake('rzp_live_', 14) }),
      item('Razorpay key secret', { secretKey: fake('', 24) }),
      item('AWS root', { apiKey: 'AKIA' + 'ABCDEFGHIJKLMNOP' }),
    ]);
    expect(groups.map((g) => [g.name, g.items.length])).toEqual([['Razorpay', 3], ['AWS', 1], ['Other', 1]]);
  });
});
