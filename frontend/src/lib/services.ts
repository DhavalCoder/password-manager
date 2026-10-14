// Platforms agencies use daily: sign-in links and names recognized in item
// titles ("razorpay test acc" -> Razorpay). Shared by the importer and the
// folder collections, kept free of heavy dependencies.

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const hostOf = (url: string) => {
  try { return new URL(url.includes('://') ? url : `https://${url}`).hostname; } catch { return ''; }
};

// Sign-in pages for platforms agencies use daily, keyed by normalized name.
const KNOWN_SITES: Record<string, string> = {
  instagram: 'https://www.instagram.com/', facebook: 'https://www.facebook.com/', metabusiness: 'https://business.facebook.com/',
  metabusinesssuite: 'https://business.facebook.com/', businessmanager: 'https://business.facebook.com/', linkedin: 'https://www.linkedin.com/',
  twitter: 'https://x.com/', x: 'https://x.com/', youtube: 'https://www.youtube.com/', pinterest: 'https://www.pinterest.com/',
  threads: 'https://www.threads.net/', tiktok: 'https://www.tiktok.com/', snapchat: 'https://www.snapchat.com/', quora: 'https://www.quora.com/',
  reddit: 'https://www.reddit.com/', medium: 'https://medium.com/', behance: 'https://www.behance.net/', dribbble: 'https://dribbble.com/',
  gmail: 'https://mail.google.com/', google: 'https://accounts.google.com/', googleads: 'https://ads.google.com/', googleanalytics: 'https://analytics.google.com/',
  searchconsole: 'https://search.google.com/search-console', googlesearchconsole: 'https://search.google.com/search-console',
  googlemybusiness: 'https://business.google.com/', googlebusinessprofile: 'https://business.google.com/', tagmanager: 'https://tagmanager.google.com/',
  googletagmanager: 'https://tagmanager.google.com/', wordpress: 'https://wordpress.com/', godaddy: 'https://sso.godaddy.com/',
  hostinger: 'https://hpanel.hostinger.com/', namecheap: 'https://www.namecheap.com/myaccount/login/', cloudflare: 'https://dash.cloudflare.com/',
  canva: 'https://www.canva.com/', figma: 'https://www.figma.com/', mailchimp: 'https://login.mailchimp.com/', hubspot: 'https://app.hubspot.com/',
  shopify: 'https://accounts.shopify.com/', zoho: 'https://accounts.zoho.com/', outlook: 'https://outlook.office.com/', microsoft: 'https://login.microsoftonline.com/',
  github: 'https://github.com/login', semrush: 'https://www.semrush.com/', ahrefs: 'https://app.ahrefs.com/', upwork: 'https://www.upwork.com/',
  fiverr: 'https://www.fiverr.com/', justdial: 'https://www.justdial.com/', indiamart: 'https://seller.indiamart.com/', amazon: 'https://sellercentral.amazon.in/',
  flipkart: 'https://seller.flipkart.com/', whatsappbusiness: 'https://business.whatsapp.com/', zoom: 'https://zoom.us/signin', slack: 'https://slack.com/signin',
  notion: 'https://www.notion.so/login', trello: 'https://trello.com/login', asana: 'https://app.asana.com/', clickup: 'https://app.clickup.com/',
  razorpay: 'https://dashboard.razorpay.com/', paypal: 'https://www.paypal.com/signin', stripe: 'https://dashboard.stripe.com/',
  aws: 'https://console.aws.amazon.com/', amazonwebservices: 'https://console.aws.amazon.com/', supabase: 'https://supabase.com/dashboard',
  firebase: 'https://console.firebase.google.com/', vercel: 'https://vercel.com/login', netlify: 'https://app.netlify.com/',
  meta: 'https://business.facebook.com/', lusha: 'https://dashboard.lusha.com/', zohocampaigns: 'https://campaigns.zoho.com/',
  zohomail: 'https://mail.zoho.com/', zohocrm: 'https://crm.zoho.com/', instantly: 'https://app.instantly.ai/', kickbox: 'https://app.kickbox.com/',
  resellerclub: 'https://manage.resellerclub.com/', gupshup: 'https://www.gupshup.io/', spaceship: 'https://www.spaceship.com/',
  sendernet: 'https://app.sender.net/', sender: 'https://app.sender.net/', imagekit: 'https://imagekit.io/dashboard',
  openai: 'https://platform.openai.com/', chatgpt: 'https://chatgpt.com/', gemini: 'https://aistudio.google.com/', anthropic: 'https://console.anthropic.com/',
  googleapi: 'https://console.cloud.google.com/', googlecloud: 'https://console.cloud.google.com/', groq: 'https://console.groq.com/',
  twilio: 'https://console.twilio.com/', sendgrid: 'https://app.sendgrid.com/', brevo: 'https://app.brevo.com/', apollo: 'https://app.apollo.io/',
};
// Longest names first, so "zohocampaigns" wins over "zoho" and "googleads" over "google".
const KNOWN_KEYS = Object.keys(KNOWN_SITES).sort((a, b) => b.length - a.length);

/** A sign-in link for a title that is a domain ("Quickemailverification.com") or starts with a well-known platform name. */
export function urlFromTitle(title: string) {
  const t = title.trim();
  const domain = t.match(/^(?:https?:\/\/)?((?:[a-z0-9-]+\.)+[a-z]{2,})(\/\S*)?$/i);
  if (domain) return t.includes('://') ? t : `https://${domain[1].toLowerCase()}${domain[2] ?? '/'}`;
  const n = norm(t);
  const key = KNOWN_KEYS.find((k) => (k.length < 4 ? n === k : n.startsWith(k)));
  return key ? KNOWN_SITES[key] : '';
}

/**
 * The platform a title names, as written in the title: "Google Ads - main" ->
 * "Google Ads", "razorpay test acc" -> "Razorpay". Empty if none is known.
 */
// Proper names for services whose spelling varies in sheets ("Github", "LUSHA").
const DISPLAY_NAMES: Record<string, string> = {
  github: 'GitHub', godaddy: 'GoDaddy', openai: 'OpenAI', imagekit: 'ImageKit', lusha: 'Lusha', paypal: 'PayPal',
  linkedin: 'LinkedIn', youtube: 'YouTube', tiktok: 'TikTok', aws: 'AWS', amazonwebservices: 'AWS', hubspot: 'HubSpot',
  wordpress: 'WordPress', mailchimp: 'Mailchimp', kickbox: 'KickBox', resellerclub: 'Reseller Club', sendernet: 'Sender.net',
  sender: 'Sender.net', zohocampaigns: 'Zoho Campaigns', zohomail: 'Zoho Mail', zohocrm: 'Zoho CRM', googleads: 'Google Ads',
  googleanalytics: 'Google Analytics', searchconsole: 'Search Console', googlesearchconsole: 'Search Console',
  googlemybusiness: 'Google Business Profile', googlebusinessprofile: 'Google Business Profile', tagmanager: 'Tag Manager',
  googletagmanager: 'Tag Manager', googleapi: 'Google Cloud', googlecloud: 'Google Cloud', metabusiness: 'Meta Business Suite',
  metabusinesssuite: 'Meta Business Suite', businessmanager: 'Meta Business Suite', whatsappbusiness: 'WhatsApp Business',
  chatgpt: 'ChatGPT', semrush: 'Semrush', ahrefs: 'Ahrefs', indiamart: 'IndiaMART', justdial: 'Justdial', clickup: 'ClickUp',
  sendgrid: 'SendGrid', x: 'X', twitter: 'Twitter',
};

export function platformFromTitle(title: string) {
  const n = norm(title);
  const key = KNOWN_KEYS.find((k) => (k.length < 4 ? n === k : n.startsWith(k)));
  if (!key) return '';
  if (DISPLAY_NAMES[key]) return DISPLAY_NAMES[key];
  // Walk the original title until it covers the matched (normalized) name.
  let taken = 0;
  let out = '';
  for (const ch of title.trim()) {
    if (taken >= key.length) break;
    out += ch;
    if (/[a-z0-9]/i.test(ch)) taken++;
  }
  out = out.trim();
  return out === out.toLowerCase() ? out.charAt(0).toUpperCase() + out.slice(1) : out;
}

/**
 * "Rate Calculator - https://rate.example.com/" -> title "Rate Calculator" + that URL.
 * Titles are also folded onto one line (cells sometimes hold line breaks).
 */
export function splitTitle(raw: string) {
  const oneLine = raw.replace(/\s+/g, ' ').trim();
  const link = oneLine.match(/https?:\/\/\S+/i)?.[0] ?? '';
  if (!link) return { title: oneLine, url: '' };
  const title = oneLine.replace(link, '').replace(/[\s\-–—:|()]+$/, '').replace(/^[\s\-–—:|()]+/, '').trim();
  return { title: title || hostOf(link) || oneLine, url: link };
}
