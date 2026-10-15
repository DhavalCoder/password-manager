// "Connect Google / Connect Microsoft" for sending VaultGuru emails from a real mailbox.
//
//   POST { action: "start", provider }  -> { url } to send the browser to (signed-in caller)
//   GET  ?code&state  (or ?error)       -> Google/Microsoft redirect back here; stores the
//                                          encrypted refresh token, then returns to /settings
//   POST { action: "disconnect" }       -> forgets (and, for Google, revokes) the mailbox
//
// Who may connect: a superadmin or admin for their organization's mailbox, or
// anyone without an organization for their own. Rechecked on the callback.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { appUrl, corsHeaders, json, userClient } from "../_shared/email.ts";
import {
  Owner, Provider, authorizeUrl, decryptToken, encryptToken, finishConnect, providerConfigured,
  revoke, serviceClient, signState, verifyState,
} from "../_shared/mailbox.ts";

const backToSettings = (result: string) =>
  new Response(null, { status: 302, headers: { Location: `${appUrl()}/settings?email=${encodeURIComponent(result)}#email` } });

/** Which mailbox this person manages, or null if they may not (plain organization member). */
async function managedOwner(userId: string): Promise<Owner | null> {
  const { data } = await serviceClient().from("org_members").select("org_id, role")
    .eq("user_id", userId).order("created_at").limit(1).maybeSingle();
  if (!data) return { orgId: null, userId };
  return data.role === "superadmin" || data.role === "admin" ? { orgId: data.org_id, userId: null } : null;
}

async function forget(owner: Owner) {
  const db = serviceClient();
  const q = db.from("email_senders").select("id, provider, encrypted_refresh_token");
  const { data } = await (owner.orgId ? q.eq("org_id", owner.orgId) : q.eq("user_id", owner.userId!)).maybeSingle();
  if (!data) return false;
  await revoke(data.provider as Provider, await decryptToken(data.encrypted_refresh_token).catch(() => ""));
  await db.from("email_senders").delete().eq("id", data.id);
  return true;
}

async function audit(owner: Owner, actor: string, action: string, metadata: Record<string, unknown>) {
  if (!owner.orgId) return;
  await serviceClient().from("organization_audit_logs").insert({ org_id: owner.orgId, actor_user_id: actor, action, metadata });
}

async function callback(url: URL) {
  if (url.searchParams.get("error")) return backToSettings("cancelled");
  const state = await verifyState(url.searchParams.get("state") ?? "").catch(() => null);
  const code = url.searchParams.get("code");
  if (!state || !code) return backToSettings("expired");

  // Their role may have changed since they clicked Connect.
  const owner = await managedOwner(state.by);
  if (!owner || owner.orgId !== state.o) return backToSettings("not_allowed");

  try {
    const { email, refreshToken } = await finishConnect(state.p, code);
    await forget(owner);
    const { error } = await serviceClient().from("email_senders").insert({
      org_id: owner.orgId, user_id: owner.userId, provider: state.p, email,
      encrypted_refresh_token: await encryptToken(refreshToken), connected_by: state.by,
    });
    if (error) throw error;
    await audit(owner, state.by, "email.connected", { provider: state.p, email });
    return backToSettings("connected");
  } catch (err) {
    console.error("email-connect callback failed", (err as Error).message);
    return backToSettings("failed");
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const url = new URL(req.url);
  if (req.method === "GET") return callback(url);
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const caller = await userClient(req);
    if (!caller) return json({ error: "Unauthorized" }, 401);
    const owner = await managedOwner(caller.userId);
    if (!owner) return json({ error: "Only an organization admin or superadmin can change the sending mailbox." }, 403);

    const body = await req.json().catch(() => ({}));
    if (body.action === "start") {
      const provider = body.provider as Provider;
      if (provider !== "google" && provider !== "microsoft") return json({ error: "Unknown provider" }, 400);
      if (!providerConfigured(provider)) {
        return json({ error: `${provider === "google" ? "Google" : "Microsoft"} sign-in isn't set up on this VaultGuru server yet.` }, 503);
      }
      const state = await signState({ p: provider, o: owner.orgId, u: owner.userId ?? "", by: caller.userId });
      return json({ url: authorizeUrl(provider, state) });
    }
    if (body.action === "disconnect") {
      const removed = await forget(owner);
      if (removed) await audit(owner, caller.userId, "email.disconnected", {});
      return json({ disconnected: removed });
    }
    return json({ error: "Unknown action" }, 400);
  } catch (err) {
    console.error("email-connect error", (err as Error).message);
    return json({ error: "Unexpected error" }, 500);
  }
});
