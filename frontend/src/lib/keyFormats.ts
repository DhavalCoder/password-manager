// Recognizes well-known secret formats ("rzp_live_…", "sk_live_…", "AKIA…")
// so VaultGuru can guess which service a key belongs to and what kind of key
// it is. Runs entirely on the device: key values are never sent anywhere
// (the import AI only ever sees column names).

export type KeyKind =
  | 'API key' | 'Key ID' | 'Secret key' | 'Publishable key' | 'Restricted key' | 'Access key ID'
  | 'Webhook secret' | 'Access token' | 'Bot token' | 'Client ID' | 'Client secret' | 'Private key'
  | 'Site key' | 'Account SID' | 'Personal access token';

export interface KeyMatch {
  service: string;
  kind: KeyKind;
  /** Live / test / sandbox, when the format says so. */
  mode?: 'live' | 'test';
  /** True for keys that must stay secret; false for public ones (publishable keys, client IDs). */
  secret: boolean;
  url?: string;
}

interface KeyFormat extends Omit<KeyMatch, 'mode'> {
  re: RegExp;
  /** Capture group index holding "live" / "test". */
  modeGroup?: number;
}

// Most specific formats first: the first match wins.
const FORMATS: KeyFormat[] = [
  // Payments
  { service: 'Razorpay', kind: 'Key ID', secret: false, re: /^rzp_(live|test)_[A-Za-z0-9]{10,}$/, modeGroup: 1, url: 'https://dashboard.razorpay.com/' },
  { service: 'Stripe', kind: 'Secret key', secret: true, re: /^sk_(live|test)_[A-Za-z0-9]{16,}$/, modeGroup: 1, url: 'https://dashboard.stripe.com/apikeys' },
  { service: 'Stripe', kind: 'Publishable key', secret: false, re: /^pk_(live|test)_[A-Za-z0-9]{16,}$/, modeGroup: 1, url: 'https://dashboard.stripe.com/apikeys' },
  { service: 'Stripe', kind: 'Restricted key', secret: true, re: /^rk_(live|test)_[A-Za-z0-9]{16,}$/, modeGroup: 1, url: 'https://dashboard.stripe.com/apikeys' },
  { service: 'Stripe', kind: 'Webhook secret', secret: true, re: /^whsec_[A-Za-z0-9+/=]{20,}$/, url: 'https://dashboard.stripe.com/webhooks' },
  { service: 'Square', kind: 'Access token', secret: true, re: /^(EAAA|sq0atp-)[A-Za-z0-9_-]{20,}$/, url: 'https://developer.squareup.com/apps' },
  { service: 'Cashfree', kind: 'Secret key', secret: true, re: /^cfsk_ma_(prod|test)_[A-Za-z0-9_]{20,}$/, url: 'https://merchant.cashfree.com/' },

  // AI
  { service: 'Anthropic', kind: 'API key', secret: true, re: /^sk-ant-[A-Za-z0-9_-]{20,}$/, url: 'https://console.anthropic.com/' },
  { service: 'OpenAI', kind: 'API key', secret: true, re: /^sk-(proj|svcacct|admin)-[A-Za-z0-9_-]{20,}$/, url: 'https://platform.openai.com/api-keys' },
  { service: 'Groq', kind: 'API key', secret: true, re: /^gsk_[A-Za-z0-9]{40,}$/, url: 'https://console.groq.com/keys' },
  { service: 'OpenRouter', kind: 'API key', secret: true, re: /^sk-or-v1-[a-f0-9]{40,}$/, url: 'https://openrouter.ai/keys' },
  { service: 'Hugging Face', kind: 'Access token', secret: true, re: /^hf_[A-Za-z0-9]{30,}$/, url: 'https://huggingface.co/settings/tokens' },
  { service: 'Replicate', kind: 'API key', secret: true, re: /^r8_[A-Za-z0-9]{30,}$/, url: 'https://replicate.com/account/api-tokens' },
  { service: 'OpenAI', kind: 'API key', secret: true, re: /^sk-[A-Za-z0-9]{32,}$/, url: 'https://platform.openai.com/api-keys' },

  // Cloud
  { service: 'AWS', kind: 'Access key ID', secret: false, re: /^(AKIA|ASIA)[0-9A-Z]{16}$/, url: 'https://console.aws.amazon.com/iam/' },
  { service: 'Google Cloud', kind: 'Client secret', secret: true, re: /^GOCSPX-[A-Za-z0-9_-]{20,}$/, url: 'https://console.cloud.google.com/apis/credentials' },
  { service: 'Google Cloud', kind: 'Client ID', secret: false, re: /^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/, url: 'https://console.cloud.google.com/apis/credentials' },
  { service: 'Google reCAPTCHA', kind: 'Site key', secret: false, re: /^6L[A-Za-z0-9_-]{38}$/, url: 'https://www.google.com/recaptcha/admin' },
  { service: 'Google', kind: 'API key', secret: true, re: /^AIza[A-Za-z0-9_-]{35}$/, url: 'https://console.cloud.google.com/apis/credentials' },
  { service: 'Supabase', kind: 'Publishable key', secret: false, re: /^sb_publishable_[A-Za-z0-9_-]{20,}$/, url: 'https://supabase.com/dashboard' },
  { service: 'Supabase', kind: 'Secret key', secret: true, re: /^sb_secret_[A-Za-z0-9_-]{20,}$/, url: 'https://supabase.com/dashboard' },
  { service: 'DigitalOcean', kind: 'Access token', secret: true, re: /^do[po]_v1_[a-f0-9]{64}$/, url: 'https://cloud.digitalocean.com/account/api/tokens' },
  { service: 'Cloudflare', kind: 'API key', secret: true, re: /^v1\.0-[a-f0-9]{24}-[a-f0-9]{140,}$/, url: 'https://dash.cloudflare.com/profile/api-tokens' },
  { service: 'ImageKit', kind: 'Secret key', secret: true, re: /^private_[A-Za-z0-9+/=]{20,}$/, url: 'https://imagekit.io/dashboard/developer/api-keys' },
  { service: 'ImageKit', kind: 'Publishable key', secret: false, re: /^public_[A-Za-z0-9+/=]{20,}$/, url: 'https://imagekit.io/dashboard/developer/api-keys' },

  // Code & dev tools
  { service: 'GitHub', kind: 'Personal access token', secret: true, re: /^(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}$|^github_pat_[A-Za-z0-9_]{50,}$/, url: 'https://github.com/settings/tokens' },
  { service: 'GitLab', kind: 'Personal access token', secret: true, re: /^glpat-[A-Za-z0-9_-]{20,}$/, url: 'https://gitlab.com/-/user_settings/personal_access_tokens' },
  { service: 'npm', kind: 'Access token', secret: true, re: /^npm_[A-Za-z0-9]{36}$/, url: 'https://www.npmjs.com/settings/tokens' },
  { service: 'Postman', kind: 'API key', secret: true, re: /^PMAK-[a-f0-9]{24}-[a-f0-9]{34}$/, url: 'https://go.postman.co/settings/me/api-keys' },
  { service: 'Linear', kind: 'API key', secret: true, re: /^lin_api_[A-Za-z0-9]{40}$/, url: 'https://linear.app/settings/api' },
  { service: 'Notion', kind: 'Secret key', secret: true, re: /^(secret_[A-Za-z0-9]{43}|ntn_[A-Za-z0-9]{40,})$/, url: 'https://www.notion.so/my-integrations' },
  { service: 'Airtable', kind: 'Personal access token', secret: true, re: /^pat[A-Za-z0-9]{14}\.[a-f0-9]{64}$/, url: 'https://airtable.com/create/tokens' },
  { service: 'HubSpot', kind: 'Access token', secret: true, re: /^pat-(na|eu)1-[a-f0-9-]{36}$/, url: 'https://app.hubspot.com/' },

  // Messaging & email
  { service: 'Slack', kind: 'Bot token', secret: true, re: /^xox[baprs]-[A-Za-z0-9-]{10,}$/, url: 'https://api.slack.com/apps' },
  { service: 'Slack', kind: 'Webhook secret', secret: true, re: /^https:\/\/hooks\.slack\.com\/services\/\S+$/, url: 'https://api.slack.com/apps' },
  { service: 'Telegram', kind: 'Bot token', secret: true, re: /^\d{8,10}:[A-Za-z0-9_-]{35}$/, url: 'https://t.me/BotFather' },
  { service: 'Twilio', kind: 'Account SID', secret: false, re: /^AC[a-f0-9]{32}$/, url: 'https://console.twilio.com/' },
  { service: 'Twilio', kind: 'API key', secret: true, re: /^SK[a-f0-9]{32}$/, url: 'https://console.twilio.com/' },
  { service: 'SendGrid', kind: 'API key', secret: true, re: /^SG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}$/, url: 'https://app.sendgrid.com/settings/api_keys' },
  { service: 'Brevo', kind: 'API key', secret: true, re: /^xkeysib-[a-f0-9]{64}-[A-Za-z0-9]{16}$/, url: 'https://app.brevo.com/settings/keys/api' },
  { service: 'Mailgun', kind: 'API key', secret: true, re: /^key-[a-f0-9]{32}$/, url: 'https://app.mailgun.com/' },
  { service: 'Mailchimp', kind: 'API key', secret: true, re: /^[a-f0-9]{32}-us\d{1,2}$/, url: 'https://admin.mailchimp.com/account/api/' },
  { service: 'Resend', kind: 'API key', secret: true, re: /^re_[A-Za-z0-9_]{20,}$/, url: 'https://resend.com/api-keys' },
  { service: 'Meta', kind: 'Access token', secret: true, re: /^EAA[A-Za-z0-9]{80,}$/, url: 'https://developers.facebook.com/apps/' },
  { service: 'Shopify', kind: 'Access token', secret: true, re: /^shp(at|ca|pa|ss)_[a-f0-9]{32}$/, url: 'https://admin.shopify.com/' },

  // Generic shapes (service unknown, kind still useful)
  { service: 'Private key', kind: 'Private key', secret: true, re: /^-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
];

/** Identifies a key from its format, or null if the format isn't a known one. */
export function identifyKey(value: string): KeyMatch | null {
  const v = value.trim();
  if (v.length < 10) return null;
  for (const f of FORMATS) {
    const m = v.match(f.re);
    if (!m) continue;
    const mode = f.modeGroup ? (m[f.modeGroup] === 'live' || m[f.modeGroup] === 'prod' ? 'live' : 'test') : undefined;
    const { re: _re, modeGroup: _g, ...rest } = f;
    return { ...rest, ...(mode ? { mode } : {}) };
  }
  return null;
}

// Identifiers and API keys live in the API key field; everything else a format
// check recognizes (secrets, webhook secrets, private keys) in the Secret key field.
const API_FIELD_KINDS = new Set<KeyKind>(['API key', 'Key ID', 'Access key ID', 'Publishable key', 'Client ID', 'Account SID', 'Site key', 'Personal access token', 'Access token', 'Bot token']);
export const belongsInApiKeyField = (k: KeyMatch) => API_FIELD_KINDS.has(k.kind);

/** "Razorpay Key ID (live)" */
export const describeKey = (k: KeyMatch) => `${k.service} ${k.kind}${k.mode ? ` (${k.mode})` : ''}`;
