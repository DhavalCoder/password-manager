// Notifies the recipient of a share: one item, or a whole folder in one email.
// The browser only sends share ids; the recipient is resolved server-side, and
// each share is notified at most once (prepare_share_notification). The email
// never contains the shared items, their names, or the folder name.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { appUrl, emailConfigured, corsHeaders, escapeHtml, json, layout, sendEmail, userClient } from "../_shared/email.ts";

const MAX_SHARES = 500;

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const caller = await userClient(req);
    if (!caller) return json({ error: "Unauthorized" }, 401);

    const payload = await req.json().catch(() => ({}));
    const ids: unknown[] = Array.isArray(payload.shareIds) ? payload.shareIds : [payload.shareId];
    if (!ids.length || ids.length > MAX_SHARES || ids.some((id) => typeof id !== "string" || !id)) {
      return json({ error: `Bad Request: expected shareId or shareIds (1-${MAX_SHARES})` }, 400);
    }
    const shareIds = [...new Set(ids as string[])];

    if (!emailConfigured()) return json({ sent: false, reason: "not_configured" }, 503);

    // The caller may notify only shares they created, all for one recipient.
    const { data: shares, error: shareError } = await caller.client
      .from("credential_shares")
      .select("id, recipient_id")
      .in("id", shareIds)
      .eq("sender_id", caller.userId);
    if (shareError || !shares || shares.length !== shareIds.length) return json({ error: "Share not found" }, 404);
    if (new Set(shares.map((s) => s.recipient_id)).size !== 1) return json({ error: "Shares must be for one recipient" }, 400);

    let recipientEmail = "";
    let fresh = 0;
    for (const share of shares) {
      const { data } = await caller.client.rpc("prepare_share_notification", { p_share_id: share.id });
      if (data) { recipientEmail = data; fresh++; }
    }
    if (!fresh) return json({ sent: false, reason: "already_notified" }, 409);

    const { data: { user } } = await caller.client.auth.getUser();
    const senderEmail = user?.email ?? "A VaultGuru user";
    const sender = escapeHtml(senderEmail);
    const what = fresh === 1 ? "an item" : `${fresh} items`;
    const result = await sendEmail(
      recipientEmail,
      `${senderEmail} shared ${what} with you on VaultGuru`,
      layout(
        fresh === 1 ? "An item was shared with you" : `${fresh} items were shared with you`,
        `<p style="margin:0 0 14px"><strong style="color:#fff">${sender}</strong> securely shared ${what} with you.</p>
         <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:18px 0;background:#0c0c13;border:1px solid #26263a;border-radius:14px">
           <tr><td style="padding:16px 18px;font-size:14px;line-height:1.6;color:#cfcdd8">
             <strong style="color:#fff">How to open ${fresh === 1 ? "it" : "them"}</strong><br>
             1. Click the button below.<br>
             2. Sign in (or create your account with this email).<br>
             3. Unlock your vault. ${fresh === 1 ? "It's" : "They're"} waiting in your <strong style="color:#fff">Inbox</strong>.
           </td></tr>
         </table>
         <p style="margin:0;font-size:13px;color:#8a8796">Only your vault can decrypt ${fresh === 1 ? "it" : "them"}. Not even VaultGuru can see what was shared.</p>`,
        { label: "Open my Inbox", href: `${appUrl()}/inbox` },
        `${senderEmail} shared ${what} with you. Open your VaultGuru Inbox.`,
      ),
      user?.email, // replies go to the person who shared
    );
    if (!result.ok) return json({ sent: false, reason: result.reason, detail: result.detail }, 502);
    return json({ sent: true, count: fresh });
  } catch (err) {
    console.error("send-share-email error", err);
    return json({ error: "Unexpected error" }, 500);
  }
});
