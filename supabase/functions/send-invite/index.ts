// Emails a VaultGuru invitation. The browser only sends an invite id; the
// recipient, inviter, and team are resolved server-side from the caller's own
// invitation row, so this can't be used to send arbitrary email.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { appUrl, emailConfigured, corsHeaders, escapeHtml, json, layout, sendEmail, userClient } from "../_shared/email.ts";

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const caller = await userClient(req);
    if (!caller) return json({ error: "Unauthorized" }, 401);

    const payload = await req.json().catch(() => null);
    const inviteId = payload?.inviteId;
    if (typeof inviteId !== "string" || !inviteId) return json({ error: "Missing inviteId" }, 400);

    if (!emailConfigured()) return json({ sent: false, reason: "not_configured" }, 503);

    const { data, error } = await caller.client.rpc("prepare_invite_email", { p_invite_id: inviteId });
    if (error) return json({ error: "Could not prepare invite" }, 400);
    const invite = (data ?? [])[0] as { recipient_email: string; inviter_email: string; team_name: string | null } | undefined;
    if (!invite) return json({ sent: false, reason: "recently_sent_or_not_found" }, 409);

    const inviter = escapeHtml(invite.inviter_email);
    const team = invite.team_name ? escapeHtml(invite.team_name) : null;
    const link = `${appUrl()}/signup?email=${encodeURIComponent(invite.recipient_email)}`;
    const result = await sendEmail(
      invite.recipient_email,
      team ? `${invite.inviter_email} invited you to the "${invite.team_name}" team on VaultGuru` : `${invite.inviter_email} invited you to VaultGuru`,
      layout(
        team ? `Join "${team}" on VaultGuru` : "You're invited to VaultGuru",
        `<p><strong>${inviter}</strong> invited you to ${team ? `their team <strong>${team}</strong> on ` : ""}VaultGuru, an end-to-end encrypted password manager.</p>
         <p>1. Create your account with this email address.<br>2. Choose your own master password. Never share it with anyone, including ${inviter}.</p>
         ${team ? `<p>Once your vault is set up, ${inviter} can add you to the team, and its items will appear under <em>Teams</em>.</p>` : ""}`,
        { label: "Create your account", href: link },
      ),
      invite.inviter_email, // replies go to the person who invited
    );

    if (!result.ok) {
      // Let the user retry straight away instead of waiting out the resend limit.
      await caller.client.from("team_members").update({ invite_sent_at: null }).eq("id", inviteId);
      return json({ sent: false, reason: result.reason, detail: result.detail }, 502);
    }
    return json({ sent: true });
  } catch (err) {
    console.error("send-invite error", err);
    return json({ error: "Unexpected error" }, 500);
  }
});
