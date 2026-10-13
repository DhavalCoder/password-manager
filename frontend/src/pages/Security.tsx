import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { loadCredentials } from '../lib/vault';
import zxcvbn from 'zxcvbn';
import { ShieldAlert, ShieldCheck, AlertTriangle, Key, RefreshCw } from 'lucide-react';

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
    <div className="text-white">
      <div className="max-w-5xl mx-auto">
        <div className="flex justify-between items-start gap-4 flex-wrap mb-12">
          <div>
            <h1 className="text-4xl font-serif font-bold tracking-tight">Security Dashboard</h1>
            <p className="text-white/50 mt-2 max-w-xl">We analyze your passwords locally in your browser. Breach checks use strict k-anonymity (sending only a 5-character hash prefix) to ensure your passwords never leave your device.</p>
          </div>
          <button onClick={loadAndAnalyze} disabled={loading} className="px-6 py-3 bg-indigo-500 hover:bg-indigo-600 disabled:opacity-50 rounded-xl font-display uppercase tracking-widest text-xs flex items-center gap-2 transition-all shadow-lg shadow-indigo-500/20 cursor-pointer">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            {loading ? 'Scanning...' : 'Rescan'}
          </button>
        </div>

        {loading ? (
          <div className="text-center py-20">
            <div className="w-64 h-2 bg-white/10 rounded-full mx-auto mb-4 overflow-hidden">
              <div className="h-full bg-indigo-500 transition-all duration-300" style={{ width: `${progress}%` }} />
            </div>
            <p className="text-white/60 font-display uppercase tracking-widest text-xs">Analyzing Vault ({progress}%)</p>
          </div>
        ) : (
          <div className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-red-500/10 border border-red-500/30 p-6 rounded-3xl">
                <ShieldAlert className="text-red-400 mb-4" size={32} />
                <h3 className="text-4xl font-bold font-serif mb-1 text-red-400">{pwned.length}</h3>
                <p className="text-red-400/60 font-display uppercase tracking-widest text-[10px]">Compromised Passwords</p>
              </div>
              <div className="bg-orange-500/10 border border-orange-500/30 p-6 rounded-3xl">
                <AlertTriangle className="text-orange-400 mb-4" size={32} />
                <h3 className="text-4xl font-bold font-serif mb-1 text-orange-400">{weak.length}</h3>
                <p className="text-orange-400/60 font-display uppercase tracking-widest text-[10px]">Weak Passwords</p>
              </div>
              <div className="bg-yellow-500/10 border border-yellow-500/30 p-6 rounded-3xl">
                <Key className="text-yellow-400 mb-4" size={32} />
                <h3 className="text-4xl font-bold font-serif mb-1 text-yellow-400">{reused.length}</h3>
                <p className="text-yellow-400/60 font-display uppercase tracking-widest text-[10px]">Reused Passwords</p>
              </div>
            </div>

            {breachCheckFailed && (
              <div className="p-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-200 text-sm">
                The breach check couldn't reach Have I Been Pwned (offline or blocked), so compromised passwords may be missing. Try Rescan.
              </div>
            )}

            {analyzed.length === 0 && !breachCheckFailed && (
              <p className="text-white/50 text-center py-12">No passwords to scan yet.</p>
            )}

            {analyzed.length > 0 && !breachCheckFailed && pwned.length === 0 && weak.length === 0 && reused.length === 0 && (
              <div className="text-center py-16 bg-green-500/5 border border-green-500/20 rounded-3xl">
                <ShieldCheck size={48} className="text-green-500 mx-auto mb-4" />
                <h3 className="text-2xl font-serif text-green-400 mb-2">Your vault is in great shape!</h3>
                <p className="text-green-400/60">No weak, reused, or compromised passwords found.</p>
              </div>
            )}

            {pwned.length > 0 && (
              <div>
                <h3 className="text-red-400 font-display uppercase tracking-widest text-sm mb-4 flex items-center gap-2"><ShieldAlert size={16} /> Pwned Passwords (Change Immediately)</h3>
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
                <h3 className="text-orange-400 font-display uppercase tracking-widest text-sm mb-4 flex items-center gap-2"><AlertTriangle size={16} /> Weak Passwords</h3>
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
                <h3 className="text-yellow-400 font-display uppercase tracking-widest text-sm mb-4 flex items-center gap-2"><Key size={16} /> Reused Passwords</h3>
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
