import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.7.1";

// Two jobs, both on NAMES only (credential values never reach this function):
// 1. { headers } -> maps spreadsheet header names to VaultGuru fields.
// 2. { names }   -> sorts platform names the app's catalog doesn't know
//    ("Mailbite.io", "capnel") into a company + category.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const FIELDS: Record<string, string> = {
  titleColumn: 'name/label of the account or item',
  usernameColumn: 'username, login, email, or client ID',
  passwordColumn: 'password or passphrase',
  apiKeyColumn: 'API key or access key ID',
  secretKeyColumn: 'secret key, client secret, private key, or token',
  phoneColumn: 'phone number used for authentication',
  urlColumn: 'website URL, host, or API endpoint',
  totpColumn: 'TOTP / 2FA / authenticator secret or otpauth:// URI',
  notesColumn: 'free-form notes or comments',
  descriptionColumn: 'description, details, or instructions',
  categoryColumn: 'category, folder, or group',
  typeColumn: 'record type or kind (e.g. Password, API Key)',
  projectColumn: 'project, application, or client the record belongs to',
};

// Preview models can be removed by Groq without notice, so always keep a
// production model as a fallback. https://console.groq.com/docs/models
const FALLBACK_MODEL = 'llama-3.3-70b-versatile';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

// Must match ServiceGroup in frontend/src/lib/serviceCatalog.ts.
const GROUPS = [
  'Payments', 'Cloud & hosting', 'Domains & DNS', 'AI', 'Developer tools', 'Databases',
  'Email & SMS', 'Messaging', 'Social & ads', 'Marketing & CRM', 'E-commerce', 'Productivity',
  'Design', 'Analytics & SEO', 'Auth & identity', 'Maps & location', 'Logistics', 'Finance & accounting',
  'Storage & media', 'Websites & CMS', 'Microsoft', 'Google', 'Other',
];

async function chat(apiKey: string, model: string, system: string, prompt: string, maxTokens: number) {
  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      temperature: 0,
      max_completion_tokens: maxTokens,
      response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }],
    }),
  });
  if (!response.ok) {
    throw new Error(`Groq request failed for ${model} (HTTP ${response.status}): ${(await response.text()).slice(0, 300)}`);
  }
  const result = await response.json();
  const content: string = result?.choices?.[0]?.message?.content ?? '';
  const match = content.match(/\{[\s\S]*\}/);
  if (!match) throw new Error(`Model ${model} returned no JSON`);
  return JSON.parse(match[0]) as Record<string, unknown>;
}

function askGroqNames(apiKey: string, model: string, names: string[]) {
  const prompt = `These are names of accounts/platforms from a company's password sheet: ${JSON.stringify(names)}

For each name, identify the product or company it refers to (fix typos: "capnel" is cPanel; strip suffixes: "Mailbite.io" is Mailbite) and pick its category from exactly this list: ${JSON.stringify(GROUPS)}.
If a name is an internal project or you are not sure what it is, use the name itself as company and "Other" as category. Never invent products.

Respond with a JSON object: { "<name exactly as given>": { "company": "...", "category": "..." }, ... } covering every name.`;
  return chat(apiKey, model, 'You classify software products and online services. Output only a JSON object.', prompt, 2000);
}

function askGroq(apiKey: string, model: string, headers: string[]) {
  const fieldList = Object.entries(FIELDS).map(([k, d]) => `- ${k}: ${d}`).join('\n');
  const prompt = `Spreadsheet headers: ${JSON.stringify(headers)}

Map each of these fields to the single best matching header, using the header text exactly as given:
${fieldList}

Rules:
- Use "" when no header fits. Never invent header names.
- Use each header for at most one of passwordColumn, apiKeyColumn, secretKeyColumn, totpColumn, usernameColumn.
- A generic "secret"/"value" column that holds the main credential is passwordColumn.

Respond with a JSON object containing exactly these keys: ${Object.keys(FIELDS).join(', ')}.`;
  return chat(apiKey, model, 'You map spreadsheet columns to a schema. Output only a JSON object.', prompt, 800);
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  try {
    // 1. Only signed-in users may use the (paid) AI mapper.
    const accessToken = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const authKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    if (!supabaseUrl || !authKey) return json({ error: 'Server configuration error (Supabase auth settings)' }, 500);
    if (!accessToken) return json({ error: 'Unauthorized' }, 401);
    const { data: { user }, error: authError } = await createClient(supabaseUrl, authKey).auth.getUser(accessToken);
    if (authError || !user) return json({ error: 'Unauthorized' }, 401);

    const body = await req.json().catch(() => null);
    const groqApiKey = Deno.env.get('GROQ_API_KEY');
    if (!groqApiKey) return json({ error: 'Server configuration error (GROQ_API_KEY not set)' }, 500);
    const models = [...new Set([Deno.env.get('GROQ_MODEL'), FALLBACK_MODEL].filter(Boolean) as string[])];

    // Job 2: sort unknown platform names into company + category.
    if (Array.isArray(body?.names)) {
      const names: unknown[] = body.names;
      if (names.length === 0 || names.length > 200 || names.some((n) => typeof n !== 'string' || !n.trim() || n.length > 60)) {
        return json({ error: 'Invalid payload: expected { names: string[] } (1-200 names, max 60 chars each)' }, 400);
      }
      let raw: Record<string, unknown> | null = null;
      for (const model of models) {
        try { raw = await askGroqNames(groqApiKey, model, names as string[]); break; } catch (err) {
          console.error(err instanceof Error ? err.message : String(err));
        }
      }
      if (!raw) return json({ error: 'AI sorting is temporarily unavailable' }, 502);
      const services: Record<string, { company: string; category: string }> = {};
      for (const name of names as string[]) {
        const v = raw[name] as { company?: unknown; category?: unknown } | undefined;
        const company = typeof v?.company === 'string' ? v.company.trim().slice(0, 60) : '';
        const category = typeof v?.category === 'string' && GROUPS.includes(v.category) ? v.category : 'Other';
        if (company) services[name] = { company, category };
      }
      return json({ services });
    }

    // Job 1: validate input: header names only.
    const headers = body?.headers;
    if (
      !Array.isArray(headers) || headers.length === 0 || headers.length > 100 ||
      headers.some((h: unknown) => typeof h !== 'string' || h.length > 128)
    ) {
      return json({ error: 'Invalid payload: expected { headers: string[] } (1-100 headers, max 128 chars each)' }, 400);
    }

    // Ask the configured model, falling back to a production model.
    let raw: Record<string, unknown> | null = null;
    let lastError = '';
    for (const model of models) {
      try {
        raw = await askGroq(groqApiKey, model, headers);
        break;
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
        console.error(lastError);
      }
    }
    if (!raw) return json({ error: 'AI mapping is temporarily unavailable' }, 502);

    // 4. Return only known fields whose values are real headers.
    const mapping: Record<string, string> = {};
    for (const field of Object.keys(FIELDS)) {
      const value = raw[field];
      mapping[field] = typeof value === 'string' && headers.includes(value) ? value : '';
    }
    return json(mapping);
  } catch (error) {
    console.error('ai-map-columns error:', error instanceof Error ? error.message : error);
    return json({ error: 'Unexpected error while mapping columns' }, 500);
  }
});
