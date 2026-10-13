// Shared helpers for VaultGuru Edge Functions that send email.
//
// Two providers; the first one configured wins (supabase secrets set ...):
//
// 1. Microsoft 365 mailbox via Microsoft Graph (sends as your own address,
//    copies land in its Sent Items). Needs an Entra ID app registration with
//    the Mail.Send *application* permission (admin-consented):
//      MS_TENANT_ID, MS_CLIENT_ID, MS_CLIENT_SECRET
//      MS_SENDER       mailbox to send as, e.g. info@yourdomain.com
//    (SMTP can't be used: Edge Functions block outbound port 587.)
//
// 2. Resend:
//      RESEND_API_KEY
//      EMAIL_FROM      e.g. "VaultGuru <no-reply@yourdomain.com>" (domain verified in Resend).
//                      Defaults to Resend's test sender, which can ONLY deliver to the
//                      email address that owns the Resend account.
//
// APP_URL  public site, used for links (default https://valutguru.web.app)

import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

export const appUrl = () => (Deno.env.get("APP_URL") ?? "https://valutguru.web.app").replace(/\/+$/, "");

/** A Supabase client acting as the calling user (RLS applies), or null if unauthenticated. */
export async function userClient(req: Request): Promise<{ client: SupabaseClient; userId: string } | null> {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return null;
  const client = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_ANON_KEY") ?? "", {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user) return null;
  return { client, userId: user.id };
}

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

/** Simple, client-safe HTML layout. Never put secrets in emails. */
export const layout = (heading: string, bodyHtml: string, cta?: { label: string; href: string }) => `
<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:560px;margin:0 auto;padding:32px;background:#0b0b10;color:#f4f3ef;border-radius:16px">
  <p style="letter-spacing:.2em;font-size:11px;color:#a5a2ff;margin:0 0 16px">VAULTGURU</p>
  <h1 style="font-size:22px;margin:0 0 16px;color:#fff">${heading}</h1>
  <div style="font-size:15px;line-height:1.6;color:#d6d4cf">${bodyHtml}</div>
  ${cta ? `<p style="margin:28px 0"><a href="${cta.href}" style="background:#7b61ff;color:#fff;text-decoration:none;padding:12px 22px;border-radius:10px;display:inline-block">${cta.label}</a></p>` : ""}
  <p style="font-size:12px;color:#8a8790;margin-top:28px">VaultGuru will never ask for your master password by email, and never includes passwords in emails.</p>
</div>`;

export type SendResult = { ok: true; id: string } | { ok: false; reason: "not_configured" | "provider_error"; detail?: string };

export async function sendEmail(to: string, subject: string, html: string): Promise<SendResult> {
  if (Deno.env.get("MS_CLIENT_SECRET")) return sendViaGraph(to, subject, html);
  if (Deno.env.get("RESEND_API_KEY")) return sendViaResend(to, subject, html);
  return { ok: false, reason: "not_configured" };
}

// --- Microsoft Graph (Microsoft 365 mailbox) ---------------------------------

let graphToken: { value: string; expires: number } | null = null;

async function graphAccessToken(): Promise<string> {
  if (graphToken && graphToken.expires > Date.now() + 60_000) return graphToken.value;
  const tenant = Deno.env.get("MS_TENANT_ID") ?? "";
  const res = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: Deno.env.get("MS_CLIENT_ID") ?? "",
      client_secret: Deno.env.get("MS_CLIENT_SECRET") ?? "",
      scope: "https://graph.microsoft.com/.default",
      grant_type: "client_credentials",
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || typeof data.access_token !== "string") {
    throw new Error(`token: ${data.error_description ?? data.error ?? `HTTP ${res.status}`}`);
  }
  graphToken = { value: data.access_token, expires: Date.now() + (Number(data.expires_in) || 3600) * 1000 };
  return graphToken.value;
}

async function sendViaGraph(to: string, subject: string, html: string): Promise<SendResult> {
  const sender = Deno.env.get("MS_SENDER");
  if (!sender || !Deno.env.get("MS_TENANT_ID") || !Deno.env.get("MS_CLIENT_ID")) return { ok: false, reason: "not_configured" };
  try {
    const token = await graphAccessToken();
    const res = await fetch(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(sender)}/sendMail`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        message: {
          subject,
          body: { contentType: "HTML", content: html },
          toRecipients: [{ emailAddress: { address: to } }],
        },
        saveToSentItems: true,
      }),
    });
    if (res.status !== 202) {
      const data = await res.json().catch(() => ({}));
      console.error("Graph sendMail error", res.status, data);
      return { ok: false, reason: "provider_error", detail: data?.error?.message ?? `HTTP ${res.status}` };
    }
    // Graph returns no message id for sendMail.
    return { ok: true, id: `graph:${crypto.randomUUID()}` };
  } catch (err) {
    console.error("Graph sendMail failed", err);
    return { ok: false, reason: "provider_error", detail: (err as Error).message };
  }
}

// --- Resend --------------------------------------------------------------------

async function sendViaResend(to: string, subject: string, html: string): Promise<SendResult> {
  const apiKey = Deno.env.get("RESEND_API_KEY")!;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ from: Deno.env.get("EMAIL_FROM") ?? "VaultGuru <onboarding@resend.dev>", to, subject, html }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error("Resend error", res.status, data);
    return { ok: false, reason: "provider_error", detail: typeof data?.message === "string" ? data.message : `HTTP ${res.status}` };
  }
  return { ok: true, id: data.id };
}
