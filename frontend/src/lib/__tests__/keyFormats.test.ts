import { describe, expect, it } from 'vitest';
import { KNOWN_FORMAT_COUNT, describeKey, identifyKey } from '../keyFormats';
import { groupByService, serviceOf } from '../folders';
import { serviceFromHost, serviceFromText } from '../serviceCatalog';

// Made-up values with the right shape only.
const fake = (prefix: string, n: number, chars = 'aB3dE5gH7jK9mN1pQ2rS4tU6vW8xY0z') =>
  prefix + Array.from({ length: n }, (_, i) => chars[i % chars.length]).join('');
const hex = (n: number) => fake('', n, '0123456789abcdef');
const b64url = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const jwt = (payload: object) => `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url(payload)}.${fake('', 43)}`;

describe('identifyKey', () => {
  it('knows well over a hundred formats', () => {
    expect(KNOWN_FORMAT_COUNT).toBeGreaterThan(120);
  });

  it('recognizes payment keys and their mode', () => {
    expect(describeKey(identifyKey(fake('rzp_live_', 14))!)).toBe('Razorpay Key ID (live)');
    expect(describeKey(identifyKey(fake('rzp_test_', 14))!)).toBe('Razorpay Key ID (test)');
    expect(identifyKey(fake('sk_live_', 24))).toMatchObject({ service: 'Stripe', kind: 'Secret key', secret: true, mode: 'live' });
    expect(identifyKey(fake('pk_test_', 24))).toMatchObject({ service: 'Stripe', kind: 'Publishable key', secret: false, mode: 'test' });
    expect(identifyKey('sk_live_' + hex(40))).toMatchObject({ service: 'Paystack' });
    expect(identifyKey(fake('whsec_', 32))).toMatchObject({ service: 'Stripe', kind: 'Webhook secret' });
    expect(identifyKey('FLWSECK-' + hex(32) + '-X')).toMatchObject({ service: 'Flutterwave', kind: 'Secret key' });
  });

  it('recognizes cloud, AI, dev and messaging keys', () => {
    expect(identifyKey('AKIA' + 'ABCDEFGHIJKLMNOP')).toMatchObject({ service: 'AWS', kind: 'Access key ID' });
    expect(identifyKey(fake('AIza', 35))).toMatchObject({ service: 'Google Cloud', kind: 'API key', weak: true });
    expect(identifyKey(fake('6L', 38))).toMatchObject({ service: 'Google reCAPTCHA', kind: 'Site key' });
    expect(identifyKey(fake('sk-proj-', 40))).toMatchObject({ service: 'OpenAI' });
    expect(identifyKey(fake('sk-ant-', 40))).toMatchObject({ service: 'Anthropic' });
    expect(identifyKey(fake('gsk_', 52))).toMatchObject({ service: 'Groq' });
    expect(identifyKey(fake('pplx-', 48))).toMatchObject({ service: 'Perplexity' });
    expect(identifyKey(fake('ghp_', 36))).toMatchObject({ service: 'GitHub' });
    expect(identifyKey(fake('dckr_pat_', 27))).toMatchObject({ service: 'Docker Hub' });
    expect(identifyKey('ck_' + hex(40))).toMatchObject({ service: 'WooCommerce', kind: 'Consumer key' });
    expect(identifyKey('abcd EFGH 1234 ijkl MNOP 5678')).toMatchObject({ service: 'WordPress', kind: 'App password' });
    expect(identifyKey('123456789:' + fake('', 35))).toMatchObject({ service: 'Telegram', kind: 'Bot token' });
    expect(identifyKey('-----BEGIN RSA PRIVATE KEY-----\nMIIE...')).toMatchObject({ kind: 'Private key' });
  });

  it('decodes tokens and connection strings instead of guessing', () => {
    expect(identifyKey(jwt({ iss: 'supabase', role: 'service_role' }))).toMatchObject({ service: 'Supabase', kind: 'Secret key' });
    expect(identifyKey(jwt({ iss: 'supabase', role: 'anon' }))).toMatchObject({ service: 'Supabase', kind: 'Publishable key', secret: false });
    expect(identifyKey('postgresql://postgres:pw@db.abcdefgh.supabase.co:5432/postgres')).toMatchObject({ service: 'Supabase', kind: 'Connection string' });
    expect(identifyKey('mongodb+srv://app:pw@cluster0.ab1cd.mongodb.net/prod')).toMatchObject({ service: 'MongoDB Atlas' });
    expect(identifyKey('mysql://root:pw@10.0.0.4:3306/shop')).toMatchObject({ service: 'MySQL', weak: true });
    expect(identifyKey('{"type": "service_account", "project_id": "x", "client_email": "a@x.iam.gserviceaccount.com"}')).toMatchObject({ service: 'Google Cloud', kind: 'Service account' });
  });

  it('never mistakes ordinary passwords or shapeless random strings for keys', () => {
    for (const value of ['Croissant!Oven-2291', 'hunter2', 'correct horse battery staple', fake('', 24), fake('', 32), fake('', 40), fake('', 44), hex(32), hex(64), '123e4567-e89b-12d3-a456-426614174000', 'deadbeef']) {
      expect(identifyKey(value), value).toBeNull();
    }
  });
});

describe('service catalog', () => {
  it('finds companies in titles, most specific first', () => {
    expect(serviceFromText('Google Ads - main')?.name).toBe('Google Ads');
    expect(serviceFromText('razorpay test acc')?.name).toBe('Razorpay');
    expect(serviceFromText('Gemini Api Key')?.name).toBe('Google Gemini');
    expect(serviceFromText('lead-crm supabase db pass')?.name).toBe('Supabase');
    expect(serviceFromText('Xerox printer')).toBeNull();
    expect(serviceFromText('Make payment')).toBeNull();
  });

  it('finds companies from hosts', () => {
    expect(serviceFromHost('api.razorpay.com')?.name).toBe('Razorpay');
    expect(serviceFromHost('my-shop.myshopify.com')?.name).toBe('Shopify');
    expect(serviceFromHost('example.com')).toBeNull();
  });
});

describe('collections (group by company)', () => {
  const item = (title: string, extra: Partial<{ url: string; password: string; apiKey: string; secretKey: string; notes: string }> = {}) =>
    ({ title, url: '', password: '', apiKey: '', secretKey: '', ...extra });

  it('weighs every clue: precise format > title > host > family format', () => {
    expect(serviceOf(item('Key ID', { apiKey: fake('rzp_live_', 14) }))).toBe('Razorpay');
    expect(serviceOf(item('Booktkit payments', { secretKey: fake('sk_live_', 24) }))).toBe('Stripe');
    expect(serviceOf(item('Gemini Api Key', { apiKey: fake('AIza', 35) }))).toBe('Google Gemini');
    expect(serviceOf(item('Maps key', { apiKey: fake('AIza', 35) }))).toBe('Google Cloud');
    expect(serviceOf(item('prod db', { password: 'postgresql://u:pw@db.x.supabase.co/postgres' }))).toBe('Supabase');
    expect(serviceOf(item('Billing', { notes: 'Login at https://dashboard.razorpay.com' }))).toBe('Razorpay');
    expect(serviceOf(item('Portal', { url: 'https://www.example.com/login' }))).toBe('example.com');
    expect(serviceOf(item('wp-admin'))).toBe('WordPress');
    expect(serviceOf(item('Jpoint'))).toBe('Jpoint');
  });

  it('collects every Razorpay item together, unknown ones last', () => {
    const groups = groupByService([
      item('Razorpay'),
      item('Some internal tool'),
      item('misc'),
      item('Key ID', { apiKey: fake('rzp_live_', 14) }),
      item('Razorpay key secret', { secretKey: fake('', 24) }),
      item('AWS root', { apiKey: 'AKIA' + 'ABCDEFGHIJKLMNOP' }),
    ]);
    // Unknown but named things get their own collection; only generic leftovers go to "Other".
    expect(groups.map((g) => [g.name, g.items.length])).toEqual([['Razorpay', 3], ['AWS', 1], ['Some internal tool', 1], ['Other', 1]]);
    expect(groups[0].group).toBe('Payments');
  });
});
