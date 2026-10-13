import React from 'react';
import { Check, Shield } from 'lucide-react';

const POINTS = [
  'Every client login, API key and 2FA code in one place',
  'Encrypted on your device with AES-256-GCM',
  'Share with your team without sharing passwords',
];

/** Two-column frame for sign-in / sign-up / recovery screens. */
export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="relative min-h-screen bg-ink-900 text-slate-100">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-96 bg-gradient-to-b from-trust/30 to-transparent" />
      <div className="relative mx-auto grid min-h-screen max-w-6xl lg:grid-cols-2">
        <aside className="hidden flex-col justify-between p-12 lg:flex">
          <a href="/" className="flex items-center gap-2.5 text-lg font-semibold text-white no-underline">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-secure-400 text-secure-950" aria-hidden="true"><Shield size={17} strokeWidth={2.5} /></span>
            VaultGuru
          </a>
          <div>
            <p className="m-0 text-4xl font-bold leading-tight tracking-tight text-white">Every client login.<br /><span className="text-secure-300">One encrypted vault.</span></p>
            <ul className="m-0 mt-8 space-y-3 p-0 list-none">
              {POINTS.map((p) => (
                <li key={p} className="flex items-center gap-3 text-slate-300">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-secure-400/10 text-secure-300"><Check size={14} aria-hidden="true" /></span>
                  {p}
                </li>
              ))}
            </ul>
          </div>
          <p className="m-0 text-sm text-slate-400">Free during early access.</p>
        </aside>

        <main className="flex flex-col justify-center px-4 py-10 sm:px-6 lg:px-12">
          <a href="/" className="mb-10 flex items-center gap-2.5 font-semibold text-white no-underline lg:hidden">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-secure-400 text-secure-950" aria-hidden="true"><Shield size={17} strokeWidth={2.5} /></span>
            VaultGuru
          </a>
          <div className="mx-auto w-full max-w-md rounded-2xl border border-white/[0.08] bg-ink-800/80 p-7 shadow-2xl shadow-black/30 backdrop-blur sm:p-8">
            <h1 className="m-0 text-2xl font-bold tracking-tight text-white">{title}</h1>
            {subtitle && <p className="m-0 mt-2 text-[15px] text-slate-400">{subtitle}</p>}
            <div className="mt-7">{children}</div>
          </div>
          {footer && <div className="mx-auto mt-6 w-full max-w-md text-center text-sm text-slate-400">{footer}</div>}
        </main>
      </div>
    </div>
  );
}

/** "Continue with Google" button + divider, shared by sign-in and sign-up. */
export function GoogleButton({ onClick, disabled, label }: { onClick: () => void; disabled?: boolean; label: string }) {
  return (
    <>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className="flex h-11 w-full items-center justify-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] text-sm font-semibold text-white transition-colors duration-200 hover:bg-white/[0.08] disabled:opacity-50 cursor-pointer"
      >
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
          <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
          <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
          <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
        </svg>
        {label}
      </button>
      <div className="my-6 flex items-center gap-3 text-xs text-slate-400" aria-hidden="true">
        <span className="h-px flex-1 bg-white/10" /> or with email <span className="h-px flex-1 bg-white/10" />
      </div>
    </>
  );
}
