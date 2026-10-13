import { useEffect, useId, useRef, useState } from 'react';

// A live tool, not an animation: whatever the visitor types is encrypted with
// AES-256-GCM by their own browser (Web Crypto) under a throwaway key that
// never leaves the page, decrypted again to prove the round trip, and shown in
// exactly the "v2:" format VaultGuru stores. Nothing is sent anywhere.

// Server-rendered state: genuine AES-256-GCM output for this value, generated
// once with a discarded key, so the HTML is meaningful before JavaScript runs.
const STATIC_VALUE = 'demo_live_8Fq2Lx9TbV1mKc4R';
const STATIC_CIPHERTEXT = 'v2:hLdVE+norTvBzaEyT0pDZ5DDytRq9fOG4D899AldZmlzvX2vjpcLNt4lQPG6w8CfN14Y2fh5';

const CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*?';

interface Result {
  cipher: string;
  ivHex: string;
  bytes: number;
  ms: number;
  verified: boolean;
}

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const toHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** Unbiased random password (rejection sampling), like the in-app generator. */
function randomPassword(length = 20) {
  const out: string[] = [];
  const limit = 256 - (256 % CHARSET.length);
  while (out.length < length) {
    for (const b of crypto.getRandomValues(new Uint8Array(length * 2))) {
      if (b < limit && out.length < length) out.push(CHARSET[b % CHARSET.length]);
    }
  }
  return out.join('');
}

async function encryptAndVerify(text: string, key: CryptoKey): Promise<Result> {
  const started = performance.now();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = new TextEncoder().encode(text);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain));
  const ms = performance.now() - started;
  const back = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct));
  const payload = new Uint8Array(iv.length + ct.length);
  payload.set(iv);
  payload.set(ct, iv.length);
  return { cipher: 'v2:' + toBase64(payload), ivHex: toHex(iv), bytes: payload.length, ms, verified: back === text };
}

export function EncryptionDemo() {
  const inputId = useId();
  const [value, setValue] = useState(STATIC_VALUE);
  const [result, setResult] = useState<Result | null>(null);
  const [live, setLive] = useState(false);
  const keyRef = useRef<CryptoKey | null>(null);
  const runRef = useRef(0);

  // Client only: make a fresh key and a fresh random sample.
  useEffect(() => {
    if (!window.crypto?.subtle) return;
    crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']).then((key) => {
      keyRef.current = key;
      setValue(randomPassword());
      setLive(true);
    });
  }, []);

  // Re-encrypt on every change (each run gets a new random IV, so even the same
  // text produces different ciphertext: that's expected and correct).
  useEffect(() => {
    if (!live || !keyRef.current) return;
    const run = ++runRef.current;
    encryptAndVerify(value, keyRef.current).then((r) => { if (run === runRef.current) setResult(r); });
  }, [value, live]);

  const cipher = result?.cipher ?? STATIC_CIPHERTEXT;

  return (
    <div className="relative">
      <figure className="relative m-0 overflow-hidden rounded-3xl border border-white/10 bg-ink-800/70 shadow-2xl shadow-black/40 backdrop-blur-md">
        <div className="flex items-center justify-between border-b border-white/5 bg-ink-850/80 px-5 py-3">
          <p className="m-0 flex items-center gap-2 text-xs text-slate-300">
            <span className={`h-2 w-2 rounded-full ${live ? 'bg-glow-400' : 'bg-slate-500'}`} aria-hidden="true" />
            {live ? 'Live encryption in your browser' : 'Encryption preview'}
          </p>
          <span className="font-mono text-[11px] text-slate-400">AES-256-GCM</span>
        </div>

        <div className="space-y-5 p-5 sm:p-6">
          <div>
            <div className="flex items-center justify-between gap-3">
              <label htmlFor={inputId} className="text-[11px] uppercase tracking-[0.14em] text-slate-400">What you type</label>
              {live && (
                <button
                  type="button"
                  onClick={() => setValue(randomPassword())}
                  className="rounded-md px-2 py-1 text-[11px] font-medium text-glow-300 hover:bg-white/5 hover:text-glow-200 cursor-pointer"
                >
                  Generate password
                </button>
              )}
            </div>
            <input
              id={inputId}
              value={value}
              onChange={(e) => setValue(e.target.value.slice(0, 120))}
              readOnly={!live}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              className="mt-2 h-11 w-full rounded-xl border border-white/10 bg-ink-950/50 px-3.5 font-mono text-[15px] text-white placeholder:text-slate-500 focus:border-glow-400/60 focus:outline-none focus:ring-2 focus:ring-glow-400/20"
              placeholder="Type anything"
            />
            <p className="m-0 mt-1.5 text-[11px] text-slate-400">Never leaves this page. Type anything and watch the stored text change.</p>
          </div>

          <div>
            <p className="m-0 text-[11px] uppercase tracking-[0.14em] text-slate-400">What our servers store</p>
            <output htmlFor={inputId} className="mt-2 block min-h-[3.2em] break-all font-mono text-[13px] leading-relaxed text-trust-300">
              {cipher}
            </output>
          </div>

          {result && (
            <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-white/5 pt-4 font-mono text-[11px] sm:grid-cols-4">
              <div><dt className="text-slate-500">Key</dt><dd className="m-0 text-slate-300">256-bit, this tab only</dd></div>
              <div><dt className="text-slate-500">IV (random)</dt><dd className="m-0 truncate text-slate-300" title={result.ivHex}>{result.ivHex.slice(0, 12)}…</dd></div>
              <div><dt className="text-slate-500">Stored</dt><dd className="m-0 text-slate-300">{result.bytes} bytes</dd></div>
              <div><dt className="text-slate-500">Took</dt><dd className="m-0 text-slate-300">{result.ms < 1 ? result.ms.toFixed(2) : result.ms.toFixed(1)} ms</dd></div>
            </dl>
          )}
        </div>

        <figcaption className="flex items-center gap-2 border-t border-white/5 bg-ink-850/60 px-5 py-3 text-xs text-slate-400 sm:px-6">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0 text-glow-400" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
          {result
            ? (result.verified ? 'Decrypted back to exactly what you typed. Without the key, the stored text is unreadable.' : 'Round-trip check failed.')
            : 'Encrypted with AES-256-GCM on your device before upload.'}
        </figcaption>
      </figure>
    </div>
  );
}
