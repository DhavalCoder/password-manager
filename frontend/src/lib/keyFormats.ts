// Recognizes well-known secret formats ("rzp_live_…", "sk_live_…", "AKIA…",
// connection strings, JWTs) so VaultGuru can tell which company a key belongs
// to and what kind of key it is. Runs entirely on the device: key values are
// never sent anywhere (the import AI only ever sees column names).
//
// Only formats with a distinctive shape are listed, so ordinary passwords are
// never mistaken for keys. Keys without a shape (e.g. a Razorpay key secret)
// are identified from their title / website instead (see folders.serviceOf).

import { serviceFromHost } from './serviceCatalog';

export type KeyKind =
  | 'API key' | 'Key ID' | 'Secret key' | 'Publishable key' | 'Restricted key' | 'Access key ID'
  | 'Webhook secret' | 'Webhook URL' | 'Access token' | 'Refresh token' | 'Bot token' | 'Client ID' | 'Client secret'
  | 'Private key' | 'Public key' | 'Site key' | 'Account SID' | 'Personal access token' | 'Service account'
  | 'Connection string' | 'Signing secret' | 'App password' | 'Consumer key' | 'Consumer secret' | 'DSN'
  | 'Registration token' | 'Deploy token' | 'Encryption key' | 'Token';

export interface KeyMatch {
  service: string;
  kind: KeyKind;
  /** Live / test, when the format says so. */
  mode?: 'live' | 'test';
  /** False for public identifiers (publishable keys, client IDs, site keys). */
  secret: boolean;
  url?: string;
  /**
   * Family-level match ("some Google API key", "a JWT"): a more specific
   * service named in the title (e.g. Gemini) should win.
   */
  weak?: boolean;
}

interface KeyFormat extends Omit<KeyMatch, 'mode'> {
  re: RegExp;
  /** Capture group holding live/test (or prod/sandbox…). */
  modeGroup?: number;
}

const f = (service: string, kind: KeyKind, re: RegExp, opts: Partial<Omit<KeyFormat, 'service' | 'kind' | 're'>> = {}): KeyFormat =>
  ({ service, kind, re, secret: opts.secret ?? !['Publishable key', 'Client ID', 'Site key', 'Account SID', 'Key ID', 'Access key ID', 'Public key', 'Consumer key'].includes(kind), ...opts });

const LIVE = /^(live|prod|production)$/;

// Most specific first: the first match wins.
const FORMATS: KeyFormat[] = [
  // ---- Payments ----
  f('Razorpay', 'Key ID', /^rzp_(live|test)_[A-Za-z0-9]{10,}$/, { modeGroup: 1, url: 'https://dashboard.razorpay.com/app/website-app-settings/api-keys' }),
  f('Paystack', 'Secret key', /^sk_(live|test)_[a-f0-9]{40}$/, { modeGroup: 1, url: 'https://dashboard.paystack.com/#/settings/developers' }),
  f('Paystack', 'Publishable key', /^pk_(live|test)_[a-f0-9]{40}$/, { modeGroup: 1, url: 'https://dashboard.paystack.com/#/settings/developers' }),
  f('Stripe', 'Secret key', /^sk_(live|test)_[A-Za-z0-9]{16,}$/, { modeGroup: 1, url: 'https://dashboard.stripe.com/apikeys' }),
  f('Stripe', 'Publishable key', /^pk_(live|test)_[A-Za-z0-9]{16,}$/, { modeGroup: 1, url: 'https://dashboard.stripe.com/apikeys' }),
  f('Stripe', 'Restricted key', /^rk_(live|test)_[A-Za-z0-9]{16,}$/, { modeGroup: 1, url: 'https://dashboard.stripe.com/apikeys' }),
  f('Stripe', 'Webhook secret', /^whsec_[A-Za-z0-9+/=]{20,}$/, { url: 'https://dashboard.stripe.com/webhooks' }),
  f('Stripe', 'Client ID', /^ca_[A-Za-z0-9]{32}$/, { url: 'https://dashboard.stripe.com/settings/connect' }),
  f('PayPal', 'Access token', /^access_token\$(production|sandbox)\$[0-9a-z]{16}\$[0-9a-f]{32}$/, { modeGroup: 1, url: 'https://developer.paypal.com/dashboard/' }),
  f('Square', 'Access token', /^(EAAA[A-Za-z0-9_-]{60}|sq0atp-[A-Za-z0-9_-]{22})$/, { url: 'https://developer.squareup.com/apps' }),
  f('Square', 'Client secret', /^sq0csp-[A-Za-z0-9_-]{43}$/, { url: 'https://developer.squareup.com/apps' }),
  f('Square', 'Client ID', /^sq0idp-[A-Za-z0-9_-]{22}$/, { url: 'https://developer.squareup.com/apps' }),
  f('Cashfree', 'Secret key', /^cfsk_ma_(prod|test)_[A-Za-z0-9_]{20,}$/, { modeGroup: 1, url: 'https://merchant.cashfree.com/' }),
  f('Flutterwave', 'Secret key', /^FLWSECK(_TEST)?-[a-f0-9]{32}-X$/, { url: 'https://dashboard.flutterwave.com/' }),
  f('Flutterwave', 'Publishable key', /^FLWPUBK(_TEST)?-[a-f0-9]{32}-X$/, { url: 'https://dashboard.flutterwave.com/' }),
  f('Flutterwave', 'Encryption key', /^FLWSECK_TEST[a-f0-9]{12}$/, { url: 'https://dashboard.flutterwave.com/' }),
  f('Mollie', 'API key', /^(live|test)_[A-Za-z0-9]{30}$/, { modeGroup: 1, url: 'https://my.mollie.com/dashboard/developers/api-keys' }),
  f('Plaid', 'Access token', /^access-(sandbox|development|production)-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/, { url: 'https://dashboard.plaid.com/' }),
  f('Coinbase', 'API key', /^organizations\/[a-f0-9-]{36}\/apiKeys\/[a-f0-9-]{36}$/, { url: 'https://portal.cdp.coinbase.com/' }),
  f('GoCardless', 'Access token', /^(live|sandbox)_[A-Za-z0-9_-]{40}$/, { url: 'https://manage.gocardless.com/developers' }),

  // ---- AI ----
  f('Anthropic', 'API key', /^sk-ant-(api|admin)\d{2}-[A-Za-z0-9_-]{80,}$/, { url: 'https://console.anthropic.com/settings/keys' }),
  f('Anthropic', 'API key', /^sk-ant-[A-Za-z0-9_-]{20,}$/, { url: 'https://console.anthropic.com/settings/keys' }),
  f('OpenRouter', 'API key', /^sk-or-v1-[a-f0-9]{64}$/, { url: 'https://openrouter.ai/keys' }),
  f('OpenAI', 'API key', /^sk-(proj|svcacct|admin|None)-[A-Za-z0-9_-]{20,}$/, { url: 'https://platform.openai.com/api-keys' }),
  f('OpenAI', 'API key', /^sk-[A-Za-z0-9]{20}T3BlbkFJ[A-Za-z0-9]{20}$/, { url: 'https://platform.openai.com/api-keys' }),
  f('DeepSeek', 'API key', /^sk-[a-f0-9]{32}$/, { url: 'https://platform.deepseek.com/api_keys' }),
  f('OpenAI', 'API key', /^sk-[A-Za-z0-9]{40,60}$/, { url: 'https://platform.openai.com/api-keys' }),
  f('Groq', 'API key', /^gsk_[A-Za-z0-9]{52}$/, { url: 'https://console.groq.com/keys' }),
  f('Perplexity', 'API key', /^pplx-[A-Za-z0-9]{48}$/, { url: 'https://www.perplexity.ai/settings/api' }),
  f('xAI', 'API key', /^xai-[A-Za-z0-9]{80}$/, { url: 'https://console.x.ai/' }),
  f('Hugging Face', 'Access token', /^hf_[A-Za-z0-9]{34,}$/, { url: 'https://huggingface.co/settings/tokens' }),
  f('Replicate', 'API key', /^r8_[A-Za-z0-9]{37}$/, { url: 'https://replicate.com/account/api-tokens' }),
  f('Fireworks AI', 'API key', /^fw_[A-Za-z0-9]{24,}$/, { url: 'https://fireworks.ai/account/api-keys' }),
  f('ElevenLabs', 'API key', /^sk_[a-f0-9]{48}$/, { url: 'https://elevenlabs.io/app/settings/api-keys' }),
  f('Pinecone', 'API key', /^pcsk_[A-Za-z0-9_]{50,}$/, { url: 'https://app.pinecone.io/' }),
  f('LangSmith', 'API key', /^lsv2_(pt|sk)_[a-f0-9]{32}_[a-f0-9]{10}$/, { url: 'https://smith.langchain.com/settings' }),

  // ---- Google & Firebase ----
  f('Google Cloud', 'Client secret', /^GOCSPX-[A-Za-z0-9_-]{28}$/, { url: 'https://console.cloud.google.com/apis/credentials' }),
  f('Google Cloud', 'Client ID', /^\d{6,}-[a-z0-9]{32}\.apps\.googleusercontent\.com$/, { url: 'https://console.cloud.google.com/apis/credentials' }),
  f('Google Cloud', 'Access token', /^ya29\.[A-Za-z0-9_-]{30,}$/, { url: 'https://console.cloud.google.com/' }),
  f('Google Cloud', 'Refresh token', /^1\/\/0[A-Za-z0-9_-]{40,}$/, { url: 'https://console.cloud.google.com/apis/credentials' }),
  f('Google reCAPTCHA', 'Site key', /^6L[A-Za-z0-9_-]{38}$/, { url: 'https://www.google.com/recaptcha/admin' }),
  f('Firebase', 'Secret key', /^AAAA[A-Za-z0-9_-]{7}:APA91b[A-Za-z0-9_-]{134}$/, { url: 'https://console.firebase.google.com/' }),
  // AIza keys are shared by Gemini, Maps, YouTube, Firebase…: the title decides.
  f('Google Cloud', 'API key', /^AIza[A-Za-z0-9_-]{35}$/, { weak: true, url: 'https://console.cloud.google.com/apis/credentials' }),

  // ---- AWS & other clouds ----
  f('AWS', 'Access key ID', /^(AKIA|ASIA|AGPA|AIDA|AROA|AIPA|ANPA|ANVA|APKA)[A-Z0-9]{16}$/, { url: 'https://console.aws.amazon.com/iam/home#/security_credentials' }),
  f('AWS', 'Access key ID', /^A3T[A-Z0-9][A-Z0-9]{16}$/, { url: 'https://console.aws.amazon.com/iam/' }),
  f('Microsoft Azure', 'Client secret', /^[A-Za-z0-9_~.]{3}\dQ~[A-Za-z0-9_~.-]{31,34}$/, { url: 'https://portal.azure.com/#view/Microsoft_AAD_RegisteredApps' }),
  f('Microsoft Azure', 'Connection string', /^DefaultEndpointsProtocol=https?;AccountName=[^;]+;AccountKey=/i, { url: 'https://portal.azure.com/' }),
  f('Microsoft Azure', 'Connection string', /^Endpoint=sb:\/\/[^;]+;SharedAccessKeyName=/i, { url: 'https://portal.azure.com/' }),
  f('Microsoft Azure', 'Access token', /[?&]sv=20\d\d-\d\d-\d\d&.*sig=/, { url: 'https://portal.azure.com/' }),
  f('Alibaba Cloud', 'Access key ID', /^LTAI[A-Za-z0-9]{12,20}$/, { url: 'https://ram.console.aliyun.com/manage/ak' }),
  f('DigitalOcean', 'Access token', /^do[por]_v1_[a-f0-9]{64}$/, { url: 'https://cloud.digitalocean.com/account/api/tokens' }),
  f('Heroku', 'API key', /^HRKU-[A-Za-z0-9_-]{60,}$/, { url: 'https://dashboard.heroku.com/account' }),
  f('Fly.io', 'Access token', /^(FlyV1 fm[12]_|fo1_)[A-Za-z0-9_=+/,-]{20,}$/, { url: 'https://fly.io/user/personal_access_tokens' }),
  f('Netlify', 'Personal access token', /^nfp_[A-Za-z0-9]{36,40}$/, { url: 'https://app.netlify.com/user/applications' }),
  f('Render', 'API key', /^rnd_[A-Za-z0-9]{32}$/, { url: 'https://dashboard.render.com/u/settings#api-keys' }),
  f('Cloudflare', 'API key', /^v1\.0-[a-f0-9]{24}-[a-f0-9]{146}$/, { url: 'https://dash.cloudflare.com/profile/api-tokens' }),
  f('Supabase', 'Publishable key', /^sb_publishable_[A-Za-z0-9_-]{20,}$/, { url: 'https://supabase.com/dashboard/project/_/settings/api-keys' }),
  f('Supabase', 'Secret key', /^sb_secret_[A-Za-z0-9_-]{20,}$/, { url: 'https://supabase.com/dashboard/project/_/settings/api-keys' }),
  f('Supabase', 'Personal access token', /^sbp_[a-f0-9]{40}$/, { url: 'https://supabase.com/dashboard/account/tokens' }),
  f('ImageKit', 'Secret key', /^private_[A-Za-z0-9+/=]{20,}$/, { url: 'https://imagekit.io/dashboard/developer/api-keys' }),
  f('ImageKit', 'Publishable key', /^public_[A-Za-z0-9+/=]{20,}$/, { url: 'https://imagekit.io/dashboard/developer/api-keys' }),
  f('Cloudinary', 'Connection string', /^cloudinary:\/\/\d+:[A-Za-z0-9_-]+@[a-z0-9-]+$/i, { url: 'https://console.cloudinary.com/settings/api-keys' }),
  f('Databricks', 'Access token', /^dapi[a-f0-9]{32}(-\d)?$/, { url: 'https://accounts.cloud.databricks.com/' }),
  f('Snowflake', 'Connection string', /^snowflake:\/\//i, { url: 'https://app.snowflake.com/' }),
  f('Pulumi', 'Access token', /^pul-[a-f0-9]{40}$/, { url: 'https://app.pulumi.com/account/tokens' }),
  f('Terraform Cloud', 'Access token', /^[A-Za-z0-9]{14}\.atlasv1\.[A-Za-z0-9_=-]{60,70}$/, { url: 'https://app.terraform.io/app/settings/tokens' }),
  f('HashiCorp Vault', 'Access token', /^hv[sbr]\.[A-Za-z0-9_-]{24,}$/),
  f('Doppler', 'Access token', /^dp\.(pt|st|sa|ct|scim|audit)\.[A-Za-z0-9]{40,44}$/, { url: 'https://dashboard.doppler.com/' }),
  f('Infisical', 'Access token', /^st\.[a-f0-9-]{36}\.[a-f0-9]{32}\.[a-f0-9]{32}$/, { url: 'https://app.infisical.com/' }),

  // ---- Developer tools ----
  f('GitHub', 'Personal access token', /^(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}$/, { url: 'https://github.com/settings/tokens' }),
  f('GitHub', 'Personal access token', /^github_pat_[A-Za-z0-9_]{80,}$/, { url: 'https://github.com/settings/tokens' }),
  f('GitLab', 'Personal access token', /^glpat-[A-Za-z0-9_-]{20,}$/, { url: 'https://gitlab.com/-/user_settings/personal_access_tokens' }),
  f('GitLab', 'Deploy token', /^gldt-[A-Za-z0-9_-]{20,}$/, { url: 'https://gitlab.com/' }),
  f('GitLab', 'Registration token', /^(glrt-|GR1348941)[A-Za-z0-9_-]{20,}$/, { url: 'https://gitlab.com/' }),
  f('GitLab', 'Access token', /^gl(ptt|soat|cbt|oas|ffct|imt|agent)-[A-Za-z0-9_-]{20,}$/, { url: 'https://gitlab.com/' }),
  f('Bitbucket', 'App password', /^ATBB[A-Za-z0-9_=.-]{32,}$/, { url: 'https://bitbucket.org/account/settings/app-passwords/' }),
  f('Atlassian', 'API key', /^ATATT3[A-Za-z0-9_=-]{180,}$/, { url: 'https://id.atlassian.com/manage-profile/security/api-tokens' }),
  f('npm', 'Access token', /^npm_[A-Za-z0-9]{36}$/, { url: 'https://www.npmjs.com/settings/tokens' }),
  f('PyPI', 'API key', /^pypi-AgEIcHlwaS5vcmc[A-Za-z0-9_-]{50,}$/, { url: 'https://pypi.org/manage/account/token/' }),
  f('RubyGems', 'API key', /^rubygems_[a-f0-9]{48}$/, { url: 'https://rubygems.org/profile/api_keys' }),
  f('NuGet', 'API key', /^oy2[a-z0-9]{43}$/, { url: 'https://www.nuget.org/account/apikeys' }),
  f('JFrog', 'API key', /^AKCp[A-Za-z0-9]{69}$/, { url: 'https://jfrog.com/' }),
  f('JFrog', 'Access token', /^cmVmdGtuOjAxOj[A-Za-z0-9]{40,}$/, { url: 'https://jfrog.com/' }),
  f('Docker Hub', 'Personal access token', /^dckr_pat_[A-Za-z0-9_-]{27}$/, { url: 'https://app.docker.com/settings/personal-access-tokens' }),
  f('Docker Hub', 'Access token', /^dckr_oat_[A-Za-z0-9_-]{32}$/, { url: 'https://app.docker.com/' }),
  f('CircleCI', 'Personal access token', /^CCIPAT_[A-Za-z0-9]{22}_[a-f0-9]{40}$/, { url: 'https://app.circleci.com/settings/user/tokens' }),
  f('Buildkite', 'Access token', /^bkua_[a-f0-9]{40}$/, { url: 'https://buildkite.com/user/api-access-tokens' }),
  f('SonarQube', 'Access token', /^sq[pua]_[a-f0-9]{40}$/, { url: 'https://sonarcloud.io/account/security' }),
  f('Sentry', 'Access token', /^sntr[ysu]_[A-Za-z0-9+/=_-]{40,}$/, { url: 'https://sentry.io/settings/account/api/auth-tokens/' }),
  f('Sentry', 'DSN', /^https:\/\/[a-f0-9]{32}@[a-z0-9.-]*sentry\.io\/\d+$/, { secret: false, url: 'https://sentry.io/' }),
  f('Grafana', 'Access token', /^gl(c|sa)_[A-Za-z0-9+/=_-]{32,}$/, { url: 'https://grafana.com/' }),
  f('New Relic', 'API key', /^NR(AK|AA|II|JS|RA)-[A-Za-z0-9]{27}$/, { url: 'https://one.newrelic.com/api-keys' }),
  f('Postman', 'API key', /^PMAK-[a-f0-9]{24}-[a-f0-9]{34}$/, { url: 'https://go.postman.co/settings/me/api-keys' }),
  f('Linear', 'API key', /^lin_(api|oauth)_[A-Za-z0-9]{40}$/, { url: 'https://linear.app/settings/api' }),
  f('Ngrok', 'Access token', /^2[A-Za-z0-9]{26}_[A-Za-z0-9]{21}$/, { url: 'https://dashboard.ngrok.com/get-started/your-authtoken' }),
  f('Figma', 'Personal access token', /^figd_[A-Za-z0-9_-]{40}$/, { url: 'https://www.figma.com/settings' }),

  // ---- Productivity, CRM, marketing ----
  f('Notion', 'Secret key', /^(secret_[A-Za-z0-9]{43}|ntn_[A-Za-z0-9]{40,})$/, { url: 'https://www.notion.so/my-integrations' }),
  f('Airtable', 'Personal access token', /^pat[A-Za-z0-9]{14}\.[a-f0-9]{64}$/, { url: 'https://airtable.com/create/tokens' }),
  f('HubSpot', 'Access token', /^pat-(na|eu)\d-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/, { url: 'https://app.hubspot.com/' }),
  f('ClickUp', 'API key', /^pk_\d{6,10}_[A-Z0-9]{32}$/, { url: 'https://app.clickup.com/settings/apps' }),
  f('Typeform', 'Personal access token', /^tfp_[A-Za-z0-9_-]{40,}$/, { url: 'https://admin.typeform.com/account#/section/tokens' }),
  f('Asana', 'Personal access token', /^[0-9]\/[0-9]{16}:[a-f0-9]{32}$/, { url: 'https://app.asana.com/0/my-apps' }),
  f('Asana', 'Personal access token', /^2\/\d{16}\/\d{16}:[a-f0-9]{32}$/, { url: 'https://app.asana.com/0/my-apps' }),
  f('Zoho CRM', 'Access token', /^1000\.[a-f0-9]{32}\.[a-f0-9]{32}$/, { url: 'https://api-console.zoho.com/' }),
  f('Klaviyo', 'API key', /^pk_[a-f0-9]{34}$/, { url: 'https://www.klaviyo.com/settings/account/api-keys' }),
  f('Salesforce', 'Access token', /^00D[A-Za-z0-9]{12}![A-Za-z0-9._]{90,}$/, { url: 'https://login.salesforce.com/' }),
  f('Intercom', 'Access token', /^dG9rOj[A-Za-z0-9+/=_-]{40,}$/, { url: 'https://app.intercom.com/a/apps/_/developer-hub' }),
  f('Mapbox', 'Publishable key', /^pk\.eyJ1Ijoi[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{20,}$/, { url: 'https://account.mapbox.com/access-tokens/' }),
  f('Mapbox', 'Secret key', /^sk\.eyJ1Ijoi[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{20,}$/, { url: 'https://account.mapbox.com/access-tokens/' }),
  f('Contentful', 'Personal access token', /^CFPAT-[A-Za-z0-9_-]{43}$/, { url: 'https://app.contentful.com/account/profile/cma_tokens' }),
  f('Wix', 'API key', /^IST\.eyJ[A-Za-z0-9_-]{50,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/, { url: 'https://manage.wix.com/account/api-keys' }),
  f('Ghost', 'API key', /^[a-f0-9]{24}:[a-f0-9]{64}$/, { url: 'https://ghost.org/' }),
  f('Pinterest', 'Access token', /^pina_[A-Za-z0-9]{40,}$/, { url: 'https://developers.pinterest.com/apps/' }),
  f('Dropbox', 'Access token', /^sl\.[A-Za-z0-9_-]{130,}$/, { url: 'https://www.dropbox.com/developers/apps' }),
  f('Okta', 'API key', /^00[A-Za-z0-9_-]{40}$/, { url: 'https://login.okta.com/' }),

  // ---- E-commerce & WordPress ----
  f('Shopify', 'Access token', /^shp(at|ca|pa)_[a-f0-9]{32}$/, { url: 'https://admin.shopify.com/' }),
  f('Shopify', 'Signing secret', /^shpss_[a-f0-9]{32}$/, { url: 'https://admin.shopify.com/' }),
  f('WooCommerce', 'Consumer key', /^ck_[a-f0-9]{40}$/, { url: '' }),
  f('WooCommerce', 'Consumer secret', /^cs_[a-f0-9]{40}$/, { url: '' }),
  f('WordPress', 'App password', /^[A-Za-z0-9]{4}( [A-Za-z0-9]{4}){5}$/, { url: '' }),

  // ---- Messaging, email & SMS ----
  f('Slack', 'Bot token', /^xox[baprs]-[A-Za-z0-9-]{10,}$/, { url: 'https://api.slack.com/apps' }),
  f('Slack', 'Access token', /^xapp-\d-[A-Z0-9]+-\d+-[a-f0-9]+$/, { url: 'https://api.slack.com/apps' }),
  f('Slack', 'Webhook URL', /^https:\/\/hooks\.slack\.com\/(services|workflows|triggers)\/\S+$/, { url: 'https://api.slack.com/apps' }),
  f('Discord', 'Webhook URL', /^https:\/\/(ptb\.|canary\.)?discord(app)?\.com\/api\/webhooks\/\d+\/\S+$/, { url: 'https://discord.com/developers/applications' }),
  f('Discord', 'Bot token', /^[MNO][A-Za-z\d]{23,25}\.[\w-]{6}\.[\w-]{27,38}$/, { url: 'https://discord.com/developers/applications' }),
  f('Telegram', 'Bot token', /^\d{8,10}:[A-Za-z0-9_-]{35}$/, { url: 'https://t.me/BotFather' }),
  f('Microsoft 365', 'Webhook URL', /^https:\/\/[a-z0-9-]+\.webhook\.office\.com\/\S+$/, { url: 'https://admin.microsoft.com/' }),
  f('Twilio', 'Account SID', /^AC[a-f0-9]{32}$/, { url: 'https://console.twilio.com/' }),
  f('Twilio', 'API key', /^SK[a-f0-9]{32}$/, { url: 'https://console.twilio.com/' }),
  f('SendGrid', 'API key', /^SG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}$/, { url: 'https://app.sendgrid.com/settings/api_keys' }),
  f('Brevo', 'API key', /^xkeysib-[a-f0-9]{64}-[A-Za-z0-9]{16}$/, { url: 'https://app.brevo.com/settings/keys/api' }),
  f('Brevo', 'Secret key', /^xsmtpsib-[a-f0-9]{64}-[A-Za-z0-9]{16}$/, { url: 'https://app.brevo.com/settings/keys/smtp' }),
  f('Mailgun', 'API key', /^key-[a-f0-9]{32}$/, { url: 'https://app.mailgun.com/settings/api_security' }),
  f('Mailgun', 'API key', /^[a-f0-9]{32}-[a-f0-9]{8}-[a-f0-9]{8}$/, { url: 'https://app.mailgun.com/settings/api_security' }),
  f('Mailchimp', 'API key', /^[a-f0-9]{32}-us\d{1,2}$/, { url: 'https://admin.mailchimp.com/account/api/' }),
  f('Mailchimp', 'API key', /^md-[A-Za-z0-9_-]{22}$/, { url: 'https://mandrillapp.com/settings' }),
  f('Resend', 'API key', /^re_[A-Za-z0-9]{8}_[A-Za-z0-9]{24}$/, { url: 'https://resend.com/api-keys' }),
  f('Plivo', 'Account SID', /^(MA|SA)[A-Z0-9]{18}$/, { url: 'https://console.plivo.com/' }),
  f('Ably', 'API key', /^[A-Za-z0-9_-]{6}\.[A-Za-z0-9_-]{6}:[A-Za-z0-9_-]{43}$/, { url: 'https://ably.com/accounts' }),

  // ---- Social & ads ----
  f('Meta', 'Access token', /^EAA[A-Za-z0-9]{80,}$/, { url: 'https://developers.facebook.com/apps/' }),
  f('Instagram', 'Access token', /^IG(QV|AA)[A-Za-z0-9_-]{100,}$/, { url: 'https://developers.facebook.com/apps/' }),
  f('X (Twitter)', 'Access token', /^A{22}[A-Za-z0-9%]{30,}$/, { url: 'https://developer.x.com/en/portal/dashboard' }),
  f('X (Twitter)', 'Access token', /^\d{6,20}-[A-Za-z0-9]{40}$/, { url: 'https://developer.x.com/en/portal/dashboard' }),

  // ---- Keys & certificates (service from title) ----
  f('Private key', 'Private key', /^-----BEGIN (RSA |EC |DSA |OPENSSH |ENCRYPTED |PGP )?PRIVATE KEY( BLOCK)?-----/, { weak: true }),
  f('Public key', 'Public key', /^(ssh-(rsa|ed25519|dss)|ecdsa-sha2-nistp\d+) AAAA[A-Za-z0-9+/=]+/, { weak: true }),
  f('Public key', 'Public key', /^-----BEGIN (PUBLIC KEY|CERTIFICATE|PGP PUBLIC KEY BLOCK)-----/, { weak: true }),
];

// ---- Smart detectors: decode, don't guess ----------------------------------

const b64urlJson = (part: string): Record<string, unknown> | null => {
  try {
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '='));
    const value = JSON.parse(json);
    return value && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
};

/** JWTs say who issued them; read the (unsigned) payload locally. */
function identifyJwt(v: string): KeyMatch | null {
  const parts = v.split('.');
  if (parts.length !== 3 || !/^eyJ/.test(parts[0])) return null;
  const p = b64urlJson(parts[1]);
  if (!p) return { service: 'JWT', kind: 'Token', secret: true, weak: true };
  const iss = String(p.iss ?? '');
  const role = String(p.role ?? '');
  if (iss === 'supabase' || /supabase/.test(iss)) {
    return role === 'service_role'
      ? { service: 'Supabase', kind: 'Secret key', secret: true, url: 'https://supabase.com/dashboard/project/_/settings/api' }
      : { service: 'Supabase', kind: 'Publishable key', secret: false, url: 'https://supabase.com/dashboard/project/_/settings/api' };
  }
  if (/securetoken\.google\.com|firebase/.test(iss)) return { service: 'Firebase', kind: 'Access token', secret: true, url: 'https://console.firebase.google.com/' };
  if (/auth0\.com/.test(iss)) return { service: 'Auth0', kind: 'Access token', secret: true, url: 'https://manage.auth0.com/' };
  if (/clerk/.test(iss)) return { service: 'Clerk', kind: 'Access token', secret: true, url: 'https://dashboard.clerk.com/' };
  if (/shiprocket/.test(iss)) return { service: 'Shiprocket', kind: 'Access token', secret: true, url: 'https://app.shiprocket.in/' };
  if (/calendly/.test(iss)) return { service: 'Calendly', kind: 'Personal access token', secret: true, url: 'https://calendly.com/integrations/api_webhooks' };
  if (/apple\.com|appleid/.test(iss)) return { service: 'Apple Developer', kind: 'Token', secret: true };
  return { service: 'JWT', kind: 'Token', secret: true, weak: true };
}

/** postgres://user:pass@db.x.supabase.co… → Supabase connection string (by host). */
function identifyConnectionString(v: string): KeyMatch | null {
  const m = v.match(/^(postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|redis|rediss|amqps?|mssql|sqlserver|jdbc:[a-z]+|clickhouse|cockroachdb):\/\/(?:[^@\s]*@)?([^/:?\s,]+)/i);
  if (!m) return null;
  const scheme = m[1].toLowerCase();
  const svc = serviceFromHost(m[2]);
  const engine = /mongo/.test(scheme) ? 'MongoDB' : /redis/.test(scheme) ? 'Redis' : /mysql|maria/.test(scheme) ? 'MySQL' : /amqp/.test(scheme) ? 'RabbitMQ' : /mssql|sqlserver/.test(scheme) ? 'SQL Server' : 'PostgreSQL';
  return { service: svc?.name ?? engine, kind: 'Connection string', secret: v.includes('@'), url: svc?.url, weak: !svc };
}

/** Clerk publishable keys are base64 of the instance host ending in "$". */
function identifyClerk(v: string): KeyMatch | null {
  const m = v.match(/^pk_(live|test)_([A-Za-z0-9+/=]{20,})$/);
  if (!m) return null;
  try {
    const host = atob(m[2]);
    if (/clerk\./.test(host) && host.endsWith('$')) return { service: 'Clerk', kind: 'Publishable key', secret: false, mode: m[1] === 'live' ? 'live' : 'test', url: 'https://dashboard.clerk.com/' };
  } catch { /* not base64 */ }
  return null;
}

/** Service-account JSON files (Google, Firebase) pasted whole. */
function identifyServiceAccount(v: string): KeyMatch | null {
  if (!/^\s*\{/.test(v) || !/"type"\s*:\s*"service_account"/.test(v)) return null;
  const firebase = /firebase-adminsdk/.test(v);
  return { service: firebase ? 'Firebase' : 'Google Cloud', kind: 'Service account', secret: true, url: firebase ? 'https://console.firebase.google.com/' : 'https://console.cloud.google.com/iam-admin/serviceaccounts' };
}

/** URL with a password in it (https://user:pass@host). */
function identifyCredentialUrl(v: string): KeyMatch | null {
  const m = v.match(/^https?:\/\/[^\s:@/]+:[^\s@/]+@([^/:?\s]+)/i);
  if (!m) return null;
  const svc = serviceFromHost(m[1]);
  return { service: svc?.name ?? m[1], kind: 'Connection string', secret: true, url: svc?.url, weak: !svc };
}

/** Identifies a key from its format, or null if the format isn't a known one. */
export function identifyKey(value: string): KeyMatch | null {
  const v = value.trim();
  if (v.length < 8) return null;
  const special = identifyServiceAccount(v) ?? identifyConnectionString(v) ?? identifyCredentialUrl(v) ?? identifyClerk(v) ?? identifyJwt(v);
  if (special) return special;
  for (const fmt of FORMATS) {
    const m = v.match(fmt.re);
    if (!m) continue;
    const mode = fmt.modeGroup ? (LIVE.test(m[fmt.modeGroup]) ? 'live' : 'test') : undefined;
    const { re: _re, modeGroup: _g, ...rest } = fmt;
    return { ...rest, ...(mode ? { mode } : {}) };
  }
  return null;
}

/** How many key formats are recognized: fixed patterns + decoded JWT issuers + connection-string hosts. */
export const KNOWN_FORMAT_COUNT = FORMATS.length;

// Identifiers and API keys live in the API key field; everything else a format
// check recognizes (secrets, webhook secrets, private keys) in the Secret key field.
const API_FIELD_KINDS = new Set<KeyKind>(['API key', 'Key ID', 'Access key ID', 'Publishable key', 'Client ID', 'Account SID', 'Site key', 'Personal access token', 'Access token', 'Bot token', 'Consumer key', 'DSN', 'Token', 'Refresh token', 'Deploy token', 'Registration token']);
export const belongsInApiKeyField = (k: KeyMatch) => API_FIELD_KINDS.has(k.kind);

/** "Razorpay Key ID (live)" */
export const describeKey = (k: KeyMatch) => `${k.service} ${k.kind}${k.mode ? ` (${k.mode})` : ''}`;
