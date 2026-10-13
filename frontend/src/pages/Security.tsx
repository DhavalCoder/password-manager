import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { loadCredentials } from '../lib/vault';
import zxcvbn from 'zxcvbn';
import { ShieldAlert, ShieldCheck, AlertTriangle, Key, RefreshCw } from 'lucide-react';
import { Button, Card, PageHeader } from '../components/ui';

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
              <div className="p-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-200 text-sm">
                The breach check couldn't reach Have I Been Pwned (offline or blocked), so compromised passwords may be missing. Try Rescan.
              </div>
            )}

            {analyzed.length === 0 && !breachCheckFailed && (
              <p className="text-slate-400 text-center py-12">No passwords to scan yet.</p>
            )}

            {analyzed.length > 0 && !breachCheckFailed && pwned.length === 0 && weak.length === 0 && reused.length === 0 && (
              <div className="text-center py-16 bg-green-500/5 border border-green-500/20 rounded-2xl">
                <ShieldCheck size={48} className="text-green-500 mx-auto mb-4" />
                <h3 className="text-2xl text-green-400 mb-2">Your vault is in great shape!</h3>
                <p className="text-green-400/60">No weak, reused, or compromised passwords found.</p>
              </div>
            )}

            {pwned.length > 0 && (
              <div>
                <h3 className="text-red-400 uppercase tracking-widest text-sm mb-4 flex items-center gap-2"><ShieldAlert size={16} /> Pwned Passwords (Change Immediately)</h3>
                <div className="bg-white/5 border border-white/10 rounded-2xl overflow-hidden">
                  {pwned.map((a) => (
                    <div key={a.id} className="p-4 border-b border-white/10 last:border-0 flex justify-between items-center">
                      <span className="font-bold">{a.title}</span>
                      <span className="text-red-400 text-xs font-mono bg-red-400/10 px-3 py-1 rounded-full">Exposed {a.pwnedCount.toLocaleString()} times</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {weak.length > 0 && (
              <div>
                <h3 className="text-orange-400 uppercase tracking-widest text-sm mb-4 flex items-center gap-2"><AlertTriangle size={16} /> Weak Passwords</h3>
                <div className="bg-white/5 border border-white/10 rounded-2xl overflow-hidden">
                  {weak.map((a) => (
                    <div key={a.id} className="p-4 border-b border-white/10 last:border-0 flex justify-between items-center">
                      <span className="font-bold">{a.title}</span>
                      <span className="text-orange-400 text-xs font-mono bg-orange-400/10 px-3 py-1 rounded-full">Score: {a.strength}/4</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            
            {reused.length > 0 && (
              <div>
                <h3 className="text-yellow-400 uppercase tracking-widest text-sm mb-4 flex items-center gap-2"><Key size={16} /> Reused Passwords</h3>
                <div className="bg-white/5 border border-white/10 rounded-2xl overflow-hidden">
                  {reused.map((a) => (
                    <div key={a.id} className="p-4 border-b border-white/10 last:border-0">
                      <span className="font-bold">{a.title}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
