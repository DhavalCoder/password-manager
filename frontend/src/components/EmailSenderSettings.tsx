import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle, Mail } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase } from '../lib/supabase';
import { Button, Notice } from './ui';

type Provider = 'google' | 'microsoft';
interface SenderStatus {
  scope: 'organization' | 'personal';
  can_manage: boolean;
  provider: Provider | null;
  email: string | null;
  status: 'active' | 'needs_reconnect' | null;
}

const NAMES: Record<Provider, string> = { google: 'Google', microsoft: 'Microsoft' };

// Shown after Google/Microsoft send the browser back to /settings?email=...
const RETURN_MESSAGES: Record<string, [ok: boolean, text: string]> = {
  connected: [true, 'Mailbox connected. VaultGuru emails now come from it.'],
  cancelled: [false, 'Connection cancelled. Nothing was changed.'],
  expired: [false, 'That sign-in took too long. Try connecting again.'],
  not_allowed: [false, 'Only an organization admin or superadmin can connect the mailbox.'],
  failed: [false, "Couldn't connect the mailbox. Try again, and allow sending email when asked."],
};

const GoogleLogo = () => (
  <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
);
const MicrosoftLogo = () => (
  <svg width="16" height="16" viewBox="0 0 23 23" aria-hidden="true"><path fill="#f35325" d="M1 1h10v10H1z"/><path fill="#81bc06" d="M12 1h10v10H12z"/><path fill="#05a6f0" d="M1 12h10v10H1z"/><path fill="#ffba08" d="M12 12h10v10H12z"/></svg>
);

/** Settings → "Email sending": connect a Google or Microsoft mailbox to send VaultGuru emails from. */
export function EmailSenderSettings() {
  const [params, setParams] = useSearchParams();
  const [sender, setSender] = useState<SenderStatus | null>(null);
  const [busy, setBusy] = useState<Provider | 'disconnect' | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_email_sender');
    if (error) {
      // Before the database update (migration 20261015000000) there's nothing to show.
      console.warn('get_email_sender unavailable', error.message);
      setUnavailable(true);
      return;
    }
    setSender(data as SenderStatus);
  }, []);

  useEffect(() => {
    void load();
    const result = params.get('email');
    if (result && RETURN_MESSAGES[result]) {
      const [ok, text] = RETURN_MESSAGES[result];
      if (ok) toast.success(text); else toast.error(text);
      params.delete('email');
      setParams(params, { replace: true });
    }
    // Only on first load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connect = async (provider: Provider) => {
    setBusy(provider);
    const { data, error } = await supabase.functions.invoke('email-connect', { body: { action: 'start', provider } });
    if (error || !data?.url) {
      let message = `Couldn't start ${NAMES[provider]} sign-in.`;
      if (error && 'context' in error && error.context instanceof Response) {
        const payload = await error.context.clone().json().catch(() => null);
        if (typeof payload?.error === 'string') message = payload.error;
      }
      toast.error(message);
      setBusy(null);
      return;
    }
    window.location.assign(data.url);
  };

  const disconnect = async () => {
    if (!confirm('Stop sending VaultGuru emails from this mailbox?')) return;
    setBusy('disconnect');
    const { error } = await supabase.functions.invoke('email-connect', { body: { action: 'disconnect' } });
    setBusy(null);
    if (error) return toast.error("Couldn't disconnect. Try again.");
    toast.success('Mailbox disconnected.');
    void load();
  };

  if (unavailable) return <Notice>Email sending needs the latest database update (migration 20261015000000).</Notice>;
  if (!sender) return <p className="m-0 text-sm text-slate-400">Loading...</p>;

  const connected = !!sender.email;
  const whose = sender.scope === 'organization' ? "your organization's" : 'your';

  return (
    <div className="max-w-xl space-y-5">
      {connected ? (
        <div className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${sender.status === 'active' ? 'border-secure-400/20 bg-secure-400/[0.05]' : 'border-amber-500/30 bg-amber-500/10'}`}>
          <span className="flex min-w-0 items-center gap-3 text-sm">
            {sender.status === 'active'
              ? <CheckCircle size={18} className="shrink-0 text-secure-300" aria-hidden="true" />
              : <AlertTriangle size={18} className="shrink-0 text-amber-300" aria-hidden="true" />}
            <span className="min-w-0">
              <span className="block text-slate-200">
                {sender.status === 'active' ? 'Sending as ' : 'Needs reconnecting: '}
                <strong className="break-all text-white">{sender.email}</strong>
              </span>
              <span className="block text-xs text-slate-400">via {NAMES[sender.provider!]}{sender.scope === 'organization' ? ' · for everyone in your organization' : ''}</span>
            </span>
          </span>
          {sender.can_manage && (
            <Button size="sm" variant="ghost" className="!text-red-300 hover:!bg-red-500/10" loading={busy === 'disconnect'} onClick={disconnect}>Disconnect</Button>
          )}
        </div>
      ) : (
        <p className="m-0 flex items-start gap-2 text-sm text-slate-300">
          <Mail size={16} className="mt-0.5 shrink-0 text-slate-400" aria-hidden="true" />
          Not connected. Share and invite emails {sender.can_manage ? 'will' : "can't"} go out from {whose} mailbox once it's connected.
        </p>
      )}

      {sender.can_manage ? (
        <>
          <div className="flex flex-wrap gap-3">
            {(['google', 'microsoft'] as const).map((p) => (
              <Button key={p} onClick={() => connect(p)} loading={busy === p} disabled={!!busy}>
                {busy !== p && (p === 'google' ? <GoogleLogo /> : <MicrosoftLogo />)}
                {connected && sender.provider === p ? `Reconnect ${NAMES[p]}` : `Connect ${NAMES[p]}`}
              </Button>
            ))}
          </div>
          <p className="m-0 text-xs leading-relaxed text-slate-400">
            You'll sign in with Google or Microsoft and allow VaultGuru to <strong className="text-slate-300">send email only</strong>. It can't read your inbox.
            Emails never contain passwords. Works with Gmail, Outlook.com and Microsoft 365.
          </p>
        </>
      ) : (
        <Notice>Only an organization admin or superadmin can change this.</Notice>
      )}
    </div>
  );
}
