import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { loadCredentials } from '../lib/vault';
import { loadZxcvbn } from '../lib/strength';
import { ShieldAlert, ShieldCheck, AlertTriangle, Key, RefreshCw } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Notice, PageHeader } from '../components/ui';

interface Analysis {
  id: string;
  title: string;
  pwnedCount: number;
  strength: number;
  isReused: boolean;
}

/** HIBP k-anonymity lookup: only the first 5 hex chars of the SHA-1 leave the browser. */
async function sha1Hex(text: string) {
  const hash = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

export default function Security() {
  const { user, vaultKey } = useAuth();
  const [analyzed, setAnalyzed] = useState<Analysis[]>([]);
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState(0);
  const [breachCheckFailed, setBreachCheckFailed] = useState(false);

  const loadAndAnalyze = useCallback(async () => {
    if (!user || !vaultKey) return;
    setLoading(true);
    setProgress(0);
    setBreachCheckFailed(false);
    try {
      const { credentials } = await loadCredentials(user.id, vaultKey);
      // Only items that actually have a password are scored.
      const withPasswords = credentials.filter((c) => !c.deletedAt && !c.decryptError && c.password);
      const zxcvbn = await loadZxcvbn();
      const reuseCounts = new Map<string, number>();
      for (const c of withPasswords) reuseCounts.set(c.password, (reuseCounts.get(c.password) || 0) + 1);

      // One HIBP request per unique hash prefix.
      const hashes = new Map<string, string>();
      for (const c of withPasswords) if (!hashes.has(c.password)) hashes.set(c.password, await sha1Hex(c.password));
      const prefixes = [...new Set([...hashes.values()].map((h) => h.slice(0, 5)))];
      const ranges = new Map<string, Map<string, number>>();
      let failed = false;
      for (let i = 0; i < prefixes.length; i++) {
        try {
          const res = await fetch(`https://api.pwnedpasswords.com/range/${prefixes[i]}`, { headers: { 'Add-Padding': 'true' } });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const counts = new Map<string, number>();
          for (const line of (await res.text()).split('\n')) {
            const [suffix, count] = line.trim().split(':');
            if (suffix && count) counts.set(suffix, parseInt(count, 10));
          }
          ranges.set(prefixes[i], counts);
        } catch (err) {
          console.error('Breach check failed', err);
          failed = true;
        }
        setProgress(Math.round(((i + 1) / prefixes.length) * 100));
      }
      setBreachCheckFailed(failed);

      setAnalyzed(withPasswords.map((c) => {
        const hash = hashes.get(c.password)!;
        return {
          id: c.id,
          title: c.title,
          pwnedCount: ranges.get(hash.slice(0, 5))?.get(hash.slice(5)) ?? 0,
          strength: zxcvbn(c.password.slice(0, 100)).score,
          isReused: (reuseCounts.get(c.password) || 0) > 1,
        };
      }));
    } catch (e) {
      console.error(e);
      setBreachCheckFailed(true);
    } finally {
      setLoading(false);
    }
  }, [user, vaultKey]);

  useEffect(() => { loadAndAnalyze(); }, [loadAndAnalyze]);

  const pwned = analyzed.filter(a => a.pwnedCount > 0);
  const weak = analyzed.filter(a => a.strength < 3 && a.pwnedCount === 0);
  const reused = analyzed.filter(a => a.isReused);

  return (
    <div>
      <div>
        <PageHeader
          eyebrow="Vault health"
          title="Security scan"
          icon={ShieldCheck}
          description="Checks run in your browser. Breach lookups use k-anonymity: only the first 5 characters of a password's SHA-1 hash are sent, never the password."
          actions={<Button variant="primary" icon={RefreshCw} loading={loading} onClick={loadAndAnalyze}>{loading ? 'Scanning...' : 'Rescan'}</Button>}
        />

        {loading ? (
          <Card className="px-6 py-16 text-center">
            <div className="mx-auto mb-4 h-2 w-64 max-w-full overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Scan progress">
              <div className="h-full bg-secure-400 transition-[width] duration-300" style={{ width: `${progress}%` }} />
            </div>
            <p className="m-0 text-sm text-slate-300">Checking your passwords ({progress}%)</p>
          </Card>
        ) : (
          <div className="space-y-8">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {[
                { label: 'Compromised', hint: 'Found in public breaches', value: pwned.length, icon: ShieldAlert, tone: 'text-red-300' },
                { label: 'Weak', hint: 'Easy to guess', value: weak.length, icon: AlertTriangle, tone: 'text-amber-200' },
                { label: 'Reused', hint: 'Same password on several items', value: reused.length, icon: Key, tone: 'text-trust-300' },
              ].map((m) => (
                <Card key={m.label} className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-slate-400">{m.label}</span>
                    <m.icon size={18} className={m.value ? m.tone : 'text-secure-300'} aria-hidden="true" />
                  </div>
                  <p className={`m-0 mt-3 text-3xl font-bold tabular-nums ${m.value ? m.tone : 'text-white'}`}>{m.value}</p>
                  <p className="m-0 mt-1 text-xs text-slate-400">{m.hint}</p>
                </Card>
              ))}
            </div>

            {breachCheckFailed && (
              <Notice>The breach check couldn't reach Have I Been Pwned (offline or blocked), so compromised passwords may be missing. Try Rescan.</Notice>
            )}

            {analyzed.length === 0 && !breachCheckFailed && (
              <EmptyState icon={Key} title="No passwords to scan yet" description="Add logins to your vault and they'll be checked here." />
            )}

            {analyzed.length > 0 && !breachCheckFailed && pwned.length === 0 && weak.length === 0 && reused.length === 0 && (
              <div className="flex flex-col items-center rounded-2xl border border-secure-400/20 bg-secure-400/[0.04] px-6 py-14 text-center">
                <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-secure-400/10 text-secure-300">
                  <ShieldCheck size={28} aria-hidden="true" data-anim-in="draw" />
                </span>
                <p className="m-0 text-lg font-semibold text-white">Your vault is in great shape</p>
                <p className="m-0 mt-1.5 text-sm text-slate-400">No weak, reused or compromised passwords found.</p>
              </div>
            )}

            <ResultList title="Compromised: change these first" icon={ShieldAlert} tone="text-red-300" items={pwned}
              badge={(a) => <Badge tone="red">Seen in {a.pwnedCount.toLocaleString()} breaches</Badge>} />
            <ResultList title="Weak passwords" icon={AlertTriangle} tone="text-amber-200" items={weak}
              badge={(a) => <Badge tone="amber">Strength {a.strength}/4</Badge>} />
            <ResultList title="Reused passwords" icon={Key} tone="text-trust-300" items={reused}
              badge={() => <Badge tone="blue">Used on several items</Badge>} />
          </div>
        )}
      </div>
    </div>
  );
}

function ResultList({ title, icon: Icon, tone, items, badge }: {
  title: string;
  icon: typeof Key;
  tone: string;
  items: Analysis[];
  badge: (a: Analysis) => React.ReactNode;
}) {
  if (!items.length) return null;
  return (
    <section>
      <h2 className={`m-0 mb-3 flex items-center gap-2 text-sm font-semibold ${tone}`}>
        <Icon size={16} aria-hidden="true" /> {title}
        <span className="text-slate-400 font-normal">({items.length})</span>
      </h2>
      <Card className="divide-y divide-white/[0.06] overflow-hidden">
        {items.map((a) => (
          <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5">
            <span className="min-w-0 truncate text-sm font-medium text-white">{a.title}</span>
            {badge(a)}
          </div>
        ))}
      </Card>
    </section>
  );
}
