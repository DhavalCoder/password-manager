import { useEffect, useRef, useState } from 'react';

// A real demo: values are encrypted with AES-256-GCM by the visitor's own
// browser (Web Crypto), using a throwaway key that never leaves the page.

const SAMPLES = [
  { client: 'Northwind Studio', label: 'Stripe API key', value: 'demo_live_8Fq2Lx9TbV1mKc4R' },
  { client: 'Bluebird Bakery', label: 'WordPress admin', value: 'Croissant!Oven-2291' },
  { client: 'Atlas Logistics', label: 'AWS secret key', value: 'demoAK/7hQe+Rv2WmZx0pLs81' },
];

// Server-rendered (and reduced-motion) state: genuine AES-256-GCM output for the
// first sample, generated once with a discarded key, so the HTML is meaningful without JS.
const STATIC_CIPHERTEXT = 'v2:hLdVE+norTvBzaEyT0pDZ5DDytRq9fOG4D899AldZmlzvX2vjpcLNt4lQPG6w8CfN14Y2fh5';

const SCRAMBLE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

type Phase = 'typing' | 'encrypting' | 'encrypted';

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

async function encryptForDemo(text: string, key: CryptoKey) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text)));
  const payload = new Uint8Array(iv.length + ct.length);
  payload.set(iv);
  payload.set(ct, iv.length);
  return 'v2:' + toBase64(payload);
}

export function EncryptionDemo() {
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>('encrypted');
  const [typed, setTyped] = useState(SAMPLES[0].value);
  const [cipher, setCipher] = useState(STATIC_CIPHERTEXT);
  const [paused, setPaused] = useState(false);
  const [interactive, setInteractive] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const visible = useRef(true);
  const keyRef = useRef<CryptoKey | null>(null);

  // Start animating only on the client, only if motion is welcome and Web Crypto exists.
  useEffect(() => {
    const motionOk = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!motionOk || !window.crypto?.subtle) return;
    crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt']).then((key) => {
      keyRef.current = key;
      setInteractive(true);
      setPhase('typing');
      setTyped('');
    });
    // Pause while offscreen to save battery/CPU.
    const observer = new IntersectionObserver(([entry]) => { visible.current = entry.isIntersecting; });
    if (rootRef.current) observer.observe(rootRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!interactive || paused) return;
    const sample = SAMPLES[index];
    let timer: ReturnType<typeof setTimeout>;
    const tick = (fn: () => void, ms: number) => { timer = setTimeout(() => (visible.current ? fn() : tick(fn, 400)), ms); };

    if (phase === 'typing') {
      if (typed.length < sample.value.length) tick(() => setTyped(sample.value.slice(0, typed.length + 1)), 45);
      else tick(() => setPhase('encrypting'), 650);
    } else if (phase === 'encrypting') {
      encryptForDemo(sample.value, keyRef.current!).then((real) => {
        // Scramble briefly, then settle on the real ciphertext.
        let frame = 0;
        const run = () => {
          frame += 1;
          if (frame > 14) { setCipher(real); setPhase('encrypted'); return; }
          const settled = Math.floor((frame / 14) * real.length);
          setCipher(real.slice(0, settled) + Array.from({ length: real.length - settled }, () => SCRAMBLE[Math.floor(Math.random() * SCRAMBLE.length)]).join(''));
          timer = setTimeout(run, 45);
        };
        run();
      });
    } else {
      tick(() => {
        setIndex((i) => (i + 1) % SAMPLES.length);
        setTyped('');
        setPhase('typing');
      }, 3200);
    }
    return () => clearTimeout(timer);
  }, [interactive, paused, phase, typed, index]);

  const sample = SAMPLES[index];
  const locked = phase === 'encrypted';

  return (
    <div ref={rootRef} className="relative">
      <div aria-hidden="true" className="absolute -inset-8 rounded-[2.5rem] bg-trust-500/10 blur-3xl" />
      <figure className="relative m-0 rounded-3xl border border-white/10 bg-ink-800/65 backdrop-blur-md shadow-2xl shadow-black/40 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 border-b border-white/5 bg-ink-850/80">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className="h-2.5 w-2.5 rounded-full bg-secure-400" aria-hidden="true" />
            <span>Client vault · <span className="text-slate-200">{sample.client}</span></span>
          </div>
          {interactive && (
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              aria-pressed={paused}
              className="text-[11px] font-medium text-slate-400 hover:text-white px-2 py-1 rounded-md hover:bg-white/5 cursor-pointer"
            >
              {paused ? 'Play demo' : 'Pause demo'}
            </button>
          )}
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          <div>
            <p className="m-0 text-[11px] uppercase tracking-[0.14em] text-slate-400">What you type</p>
            <p className="m-0 mt-1.5 text-sm text-slate-400">{sample.label}</p>
            <p className="m-0 mt-1 font-mono text-[15px] text-white min-h-[1.5em] break-all">
              {typed}
              {phase === 'typing' && <span className="inline-block w-[2px] h-[1.05em] align-[-2px] bg-secure-400 ml-0.5 animate-pulse" aria-hidden="true" />}
            </p>
          </div>

          <div className="flex items-center gap-3" aria-hidden="true">
            <span className="h-px flex-1 bg-gradient-to-r from-transparent via-white/15 to-transparent" />
            <span className={`flex h-9 w-9 items-center justify-center rounded-full border transition-colors duration-300 ${locked ? 'border-secure-400/50 bg-secure-400/10 text-secure-300' : 'border-white/15 text-slate-400'}`}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="4" y="11" width="16" height="10" rx="2" />
                <path d={locked ? 'M8 11V7a4 4 0 0 1 8 0v4' : 'M8 11V7a4 4 0 0 1 7.5-2'} />
              </svg>
            </span>
            <span className="h-px flex-1 bg-gradient-to-r from-transparent via-white/15 to-transparent" />
          </div>

          <div>
            <p className="m-0 text-[11px] uppercase tracking-[0.14em] text-slate-400">What our servers store</p>
            <p className={`m-0 mt-2 font-mono text-[13px] leading-relaxed break-all transition-colors duration-300 ${locked ? 'text-trust-300' : 'text-slate-400'}`}>
              {phase === 'typing' ? '·'.repeat(24) : cipher}
            </p>
          </div>
        </div>

        <figcaption className="px-5 sm:px-6 py-3 border-t border-white/5 bg-ink-850/60 text-xs text-slate-400 flex items-center gap-2">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-secure-400 shrink-0" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
          {interactive ? 'Real AES-256-GCM, running in your browser right now.' : 'Encrypted with AES-256-GCM on your device.'}
        </figcaption>
      </figure>
    </div>
  );
}
