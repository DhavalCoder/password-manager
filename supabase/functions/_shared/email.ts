// Shared helpers for VaultGuru Edge Functions that send email.
//
// Emails are sent through Resend (supabase secrets set ...):
//   RESEND_API_KEY
//   EMAIL_FROM   e.g. "VaultGuru <no-reply@mail.yourdomain.com>", on a domain
//                verified in Resend (SPF + DKIM records), so mail isn't marked spam.
//                Defaults to Resend's test sender, which can ONLY deliver to the
//                email address that owns the Resend account.
// The person who shared or invited is the Reply-To, so replies reach them.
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

/**
 * Email layout: table-based with inline styles so it renders the same in
 * Gmail, Outlook and Apple Mail. Never put secrets in emails.
 */
export const layout = (heading: string, bodyHtml: string, cta?: { label: string; href: string }, preheader = "") => `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light"><title>${heading}</title></head>
<body style="margin:0;padding:0;background:#07070b">
<span style="display:none;max-height:0;overflow:hidden;opacity:0">${preheader}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#07070b;padding:32px 12px">
  <tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
      <tr><td style="padding:0 8px 20px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
        <table role="presentation" cellpadding="0" cellspacing="0"><tr>
          <td style="width:34px;height:34px;border-radius:10px;background:#7b61ff;text-align:center;vertical-align:middle;font-size:17px;color:#fff">&#128274;</td>
          <td style="padding-left:10px;font-size:15px;font-weight:700;letter-spacing:.02em;color:#fff">VaultGuru</td>
        </tr></table>
      </td></tr>
      <tr><td style="background:#12121a;border:1px solid #26263a;border-radius:20px;padding:36px 32px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
        <h1 style="margin:0 0 14px;font-size:24px;line-height:1.3;color:#ffffff">${heading}</h1>
        <div style="font-size:15px;line-height:1.65;color:#cfcdd8">${bodyHtml}</div>
        ${cta ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:30px 0 8px"><tr>
          <td style="border-radius:12px;background:#7b61ff"><a href="${cta.href}" style="display:inline-block;padding:14px 26px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:12px">${cta.label} &rarr;</a></td>
        </tr></table>
        <p style="margin:14px 0 0;font-size:12px;color:#8a8796;word-break:break-all">Or open: <a href="${cta.href}" style="color:#a99bff">${cta.href}</a></p>` : ""}
      </td></tr>
      <tr><td style="padding:22px 12px 0;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:12px;line-height:1.6;color:#77748a;text-align:center">
        &#128737; End-to-end encrypted. VaultGuru never includes passwords in emails and will never ask for your master password.
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;

export type SendResult = { ok: true; id: string } | { ok: false; reason: "not_configured" | "provider_error"; detail?: string };

export const emailConfigured = () => !!Deno.env.get("RESEND_API_KEY");

/** Plain-text copy of the HTML: mail clients and spam filters expect both. */
const toText = (html: string) =>
  html
    .replace(/<(style|title)[\s\S]*?<\/\1>/gi, "")
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, "$2 ($1)")
    .replace(/<br\s*\/?>|<\/(p|tr|h1|div)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&rarr;/g, "->").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#\d+;/g, "")
    .replace(/[ \t]+/g, " ").replace(/\n\s*\n\s*/g, "\n\n").trim();

/** Sends through Resend. replyTo: the person who shared or invited. */
export async function sendEmail(to: string, subject: string, html: string, replyTo?: string): Promise<SendResult> {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey) return { ok: false, reason: "not_configured" };
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      from: Deno.env.get("EMAIL_FROM") ?? "VaultGuru <onboarding@resend.dev>",
      to,
      subject,
      html,
      text: toText(html),
      ...(replyTo ? { reply_to: replyTo } : {}),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error("Resend error", res.status, data);
    return { ok: false, reason: "provider_error", detail: typeof data?.message === "string" ? data.message : `HTTP ${res.status}` };
  }
  return { ok: true, id: data.id };
}
