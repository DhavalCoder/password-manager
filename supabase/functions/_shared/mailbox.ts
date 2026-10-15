// Connected mailboxes ("Connect Google / Connect Microsoft" in Settings).
//
// Secrets (supabase secrets set ...):
//   EMAIL_TOKEN_KEY        long random string; encrypts stored refresh tokens
//                          and signs the OAuth state. Changing it disconnects everyone.
//   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET      Google Cloud OAuth client (Web)
//   MS_OAUTH_CLIENT_ID, MS_OAUTH_CLIENT_SECRET  Microsoft Entra app (any account type)
// Both providers' redirect URI: <SUPABASE_URL>/functions/v1/email-connect
//
// Refresh tokens are AES-GCM encrypted here before they reach the database,
// and the email_senders table is readable only by the service role.

import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

export type Provider = "google" | "microsoft";
export type Owner = { orgId: string | null; userId: string | null };

export const serviceClient = (): SupabaseClient =>
  createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", {
    auth: { persistSession: false },
  });

export const redirectUri = () => `${(Deno.env.get("SUPABASE_URL") ?? "").replace(/\/+$/, "")}/functions/v1/email-connect`;

export function providerConfigured(p: Provider) {
  return p === "google"
    ? !!(Deno.env.get("GOOGLE_CLIENT_ID") && Deno.env.get("GOOGLE_CLIENT_SECRET"))
    : !!(Deno.env.get("MS_OAUTH_CLIENT_ID") && Deno.env.get("MS_OAUTH_CLIENT_SECRET"));
}

// --- Encryption and signing ----------------------------------------------------

const enc = new TextEncoder();
const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function keyMaterial(purpose: string) {
  const secret = Deno.env.get("EMAIL_TOKEN_KEY");
  if (!secret || secret.length < 32) throw new Error("EMAIL_TOKEN_KEY is not set (32+ characters)");
  return new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(`${purpose}:${secret}`)));
}

export async function encryptToken(token: string) {
  const key = await crypto.subtle.importKey("raw", await keyMaterial("token"), "AES-GCM", false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(token)));
  return `v1.${b64url(iv)}.${b64url(ct)}`;
}

export async function decryptToken(stored: string) {
  const [, iv, ct] = stored.split(".");
  const key = await crypto.subtle.importKey("raw", await keyMaterial("token"), "AES-GCM", false, ["decrypt"]);
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64url(iv) }, key, fromB64url(ct)));
}

type State = { p: Provider; o: string | null; u: string; by: string; exp: number };

async function hmac(data: string) {
  const key = await crypto.subtle.importKey("raw", await keyMaterial("state"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data))));
}

/** A signed, 10-minute state for the OAuth round trip, so the callback can't be forged. */
export async function signState(s: Omit<State, "exp">) {
  const body = b64url(enc.encode(JSON.stringify({ ...s, exp: Date.now() + 10 * 60_000 })));
  return `${body}.${await hmac(body)}`;
}

export async function verifyState(state: string): Promise<State | null> {
  const [body, sig] = state.split(".");
  if (!body || !sig || (await hmac(body)) !== sig) return null;
  const s = JSON.parse(new TextDecoder().decode(fromB64url(body))) as State;
  return s.exp > Date.now() ? s : null;
}

// --- OAuth ----------------------------------------------------------------------

const GOOGLE_SCOPES = "openid email https://www.googleapis.com/auth/gmail.send";
const MS_SCOPES = "offline_access openid email User.Read Mail.Send";

export function authorizeUrl(p: Provider, state: string) {
  const q = (o: Record<string, string>) => new URLSearchParams(o).toString();
  return p === "google"
    ? `https://accounts.google.com/o/oauth2/v2/auth?${q({
      client_id: Deno.env.get("GOOGLE_CLIENT_ID")!, redirect_uri: redirectUri(), response_type: "code",
      scope: GOOGLE_SCOPES, access_type: "offline", prompt: "consent select_account", state,
    })}`
    : `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?${q({
      client_id: Deno.env.get("MS_OAUTH_CLIENT_ID")!, redirect_uri: redirectUri(), response_type: "code",
      scope: MS_SCOPES, prompt: "select_account", state,
    })}`;
}

async function tokenRequest(p: Provider, params: Record<string, string>) {
  const res = await fetch(p === "google" ? "https://oauth2.googleapis.com/token" : "https://login.microsoftonline.com/common/oauth2/v2.0/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(p === "google"
      ? { client_id: Deno.env.get("GOOGLE_CLIENT_ID")!, client_secret: Deno.env.get("GOOGLE_CLIENT_SECRET")!, ...params }
      : { client_id: Deno.env.get("MS_OAUTH_CLIENT_ID")!, client_secret: Deno.env.get("MS_OAUTH_CLIENT_SECRET")!, scope: MS_SCOPES, ...params }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || typeof data.access_token !== "string") {
    const err = new Error(data.error_description ?? data.error ?? `HTTP ${res.status}`) as Error & { revoked?: boolean };
    err.revoked = data.error === "invalid_grant";
    throw err;
  }
  return data as { access_token: string; refresh_token?: string; expires_in?: number };
}

/** Exchanges the callback code; returns the mailbox address and its refresh token. */
export async function finishConnect(p: Provider, code: string) {
  const tokens = await tokenRequest(p, { code, redirect_uri: redirectUri(), grant_type: "authorization_code" });
  if (!tokens.refresh_token) throw new Error("No offline access was granted. Try connecting again.");
  const me = await fetch(
    p === "google" ? "https://openidconnect.googleapis.com/v1/userinfo" : "https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName",
    { headers: { Authorization: `Bearer ${tokens.access_token}` } },
  ).then((r) => r.json());
  const email = String(p === "google" ? me.email ?? "" : me.mail ?? me.userPrincipalName ?? "").toLowerCase();
  if (!email.includes("@")) throw new Error("Could not read the mailbox address.");
  return { email, refreshToken: tokens.refresh_token };
}

export async function revoke(p: Provider, refreshToken: string) {
  // Microsoft has no per-token revoke endpoint; the user can remove the app at account.microsoft.com.
  if (p === "google") await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(refreshToken)}`, { method: "POST" }).catch(() => {});
}

// --- Sending --------------------------------------------------------------------

type SenderRow = { id: string; provider: Provider; email: string; encrypted_refresh_token: string; status: string };

/** The connected mailbox for this user: their organization's, else their own. */
export async function senderFor(userId: string): Promise<SenderRow | null> {
  const db = serviceClient();
  const { data: m } = await db.from("org_members").select("org_id").eq("user_id", userId).order("created_at").limit(1).maybeSingle();
  const q = db.from("email_senders").select("id, provider, email, encrypted_refresh_token, status");
  const { data } = await (m?.org_id ? q.eq("org_id", m.org_id) : q.eq("user_id", userId)).maybeSingle();
  return data && data.status === "active" ? (data as SenderRow) : null;
}

const accessTokens = new Map<string, { value: string; expires: number }>();

async function accessToken(row: SenderRow) {
  const cached = accessTokens.get(row.id);
  if (cached && cached.expires > Date.now() + 60_000) return cached.value;
  const refresh = await decryptToken(row.encrypted_refresh_token);
  try {
    const t = await tokenRequest(row.provider, { refresh_token: refresh, grant_type: "refresh_token" });
    accessTokens.set(row.id, { value: t.access_token, expires: Date.now() + (t.expires_in ?? 3600) * 1000 });
    // Microsoft rotates refresh tokens: keep the newest.
    if (t.refresh_token && t.refresh_token !== refresh) {
      await serviceClient().from("email_senders")
        .update({ encrypted_refresh_token: await encryptToken(t.refresh_token), updated_at: new Date().toISOString() }).eq("id", row.id);
    }
    return t.access_token;
  } catch (err) {
    // The person removed access, or Google/Microsoft expired it: show "Reconnect" in Settings.
    if ((err as { revoked?: boolean }).revoked) {
      await serviceClient().from("email_senders").update({ status: "needs_reconnect" }).eq("id", row.id);
    }
    throw err;
  }
}

/** RFC 2047 encoded header, for non-ASCII subjects. */
const header = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${btoa(String.fromCharCode(...enc.encode(s)))}?=`);

export async function sendFromMailbox(row: SenderRow, to: string, subject: string, html: string) {
  const token = await accessToken(row);
  if (row.provider === "google") {
    const body = btoa(String.fromCharCode(...enc.encode(html))).replace(/(.{76})/g, "$1\r\n");
    const mime = [
      `From: ${header("VaultGuru")} <${row.email}>`,
      `To: <${to}>`,
      `Subject: ${header(subject)}`,
      "MIME-Version: 1.0",
      'Content-Type: text/html; charset="UTF-8"',
      "Content-Transfer-Encoding: base64",
      "",
      body,
    ].join("\r\n");
    const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ raw: b64url(enc.encode(mime)) }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error?.message ?? `Gmail HTTP ${res.status}`);
    return `gmail:${data.id}`;
  }
  const res = await fetch("https://graph.microsoft.com/v1.0/me/sendMail", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      message: { subject, body: { contentType: "HTML", content: html }, toRecipients: [{ emailAddress: { address: to } }] },
      saveToSentItems: true,
    }),
  });
  if (res.status !== 202) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error?.message ?? `Graph HTTP ${res.status}`);
  }
  return `graph:${crypto.randomUUID()}`;
}
