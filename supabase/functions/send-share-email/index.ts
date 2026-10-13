// Notifies the recipient of a one-off share. The browser only sends a share id;
// the recipient is resolved server-side, and each share is notified at most once
// (prepare_share_notification). The email never contains the shared item.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { appUrl, corsHeaders, escapeHtml, json, layout, sendEmail, userClient } from "../_shared/email.ts";

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const caller = await userClient(req);
    if (!caller) return json({ error: "Unauthorized" }, 401);

    const payload = await req.json().catch(() => ({}));
    const { shareId } = payload;
    if (typeof shareId !== "string" || !shareId) return json({ error: "Bad Request: missing share identifier" }, 400);

    if (!Deno.env.get("RESEND_API_KEY")) return json({ sent: false, reason: "not_configured" }, 503);

    // The caller may notify only a share they created.
    const { data: share, error: shareError } = await caller.client
      .from("credential_shares")
      .select("id")
      .eq("id", shareId)
      .eq("sender_id", caller.userId)
      .single();
    if (shareError || !share) return json({ error: "Share not found" }, 404);

    const { data: recipientEmail, error: recipientError } = await caller.client
      .rpc("prepare_share_notification", { p_share_id: share.id });
    if (recipientError || !recipientEmail) return json({ sent: false, reason: "already_notified" }, 409);

    const { data: { user } } = await caller.client.auth.getUser();
    const sender = escapeHtml(user?.email ?? "A VaultGuru user");
    const result = await sendEmail(
      recipientEmail,
      `${user?.email ?? "Someone"} shared an item with you on VaultGuru`,
      layout(
        "An item was shared with you",
        `<p><strong>${sender}</strong> securely shared an item with you. It's end-to-end encrypted: only your vault can open it.</p>
         <p>Sign in and unlock your vault, then open your <em>Inbox</em>.</p>`,
        { label: "Open your Inbox", href: `${appUrl()}/inbox` },
      ),
    );
    if (!result.ok) return json({ sent: false, reason: result.reason, detail: result.detail }, 502);
    return json({ sent: true });
  } catch (err) {
    console.error("send-share-email error", err);
    return json({ error: "Unexpected error" }, 500);
  }
});
