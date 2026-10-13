import {
  ArrowRight, Briefcase, Check, Clock, Download, FileSpreadsheet, History, KeyRound, Lock, ScrollText, X,
  Shield, ShieldCheck, Share2, Smartphone, Users,
} from 'lucide-react';
import { EncryptionDemo } from './EncryptionDemo';
import { HeroScene } from './HeroScene';
import { FAQ } from './content';

// Plain <a> links on purpose: the landing page is its own tiny bundle, and
// /signup and /login boot the full app.
const CTA_HREF = '/signup';

const NAV = [
  { href: '#how', label: 'How it works' },
  { href: '#features', label: 'Features' },
  { href: '#security', label: 'Security' },
  { href: '#pricing', label: 'Pricing' },
  { href: '#faq', label: 'FAQ' },
];

function Logo() {
  return (
    <a href="/" className="flex items-center gap-2.5 text-white no-underline font-semibold tracking-tight text-lg">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-secure-500 text-secure-950" aria-hidden="true">
        <Shield size={17} strokeWidth={2.5} />
      </span>
      VaultGuru
    </a>
  );
}

function PrimaryCta({ children = 'Create free vault', className = '' }: { children?: string; className?: string }) {
  return (
    <a
      href={CTA_HREF}
      className={`group inline-flex items-center justify-center gap-2 rounded-xl bg-secure-400 px-5 py-3 text-[15px] font-semibold text-secure-950 no-underline shadow-lg shadow-secure-500/20 transition-colors duration-200 hover:bg-secure-300 ${className}`}
    >
      {children}
      <ArrowRight size={17} className="transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
    </a>
  );
}

function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/5 bg-ink-900/80 backdrop-blur-lg">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Logo />
        <nav aria-label="Primary" className="hidden md:flex items-center gap-7 text-sm text-slate-300">
          {NAV.map((n) => <a key={n.href} href={n.href} className="no-underline hover:text-white transition-colors">{n.label}</a>)}
        </nav>
        <div className="hidden md:flex items-center gap-3">
          <a href="/login" className="text-sm text-slate-300 hover:text-white no-underline px-3 py-2">Sign in</a>
          <a href={CTA_HREF} className="rounded-lg bg-secure-400 px-4 py-2 text-sm font-semibold text-secure-950 no-underline hover:bg-secure-300 transition-colors">Create free vault</a>
        </div>
        {/* Mobile menu: native <details>, works before JavaScript loads. */}
        <details className="md:hidden relative">
          <summary className="list-none cursor-pointer rounded-lg border border-white/10 px-3 py-2 text-sm text-slate-200 [&::-webkit-details-marker]:hidden">Menu</summary>
          <div className="absolute right-0 mt-2 w-60 rounded-2xl border border-white/10 bg-ink-800 p-2 shadow-2xl">
            {NAV.map((n) => <a key={n.href} href={n.href} className="block rounded-lg px-3 py-2.5 text-slate-200 no-underline hover:bg-white/5">{n.label}</a>)}
            <div className="my-2 h-px bg-white/10" />
            <a href="/login" className="block rounded-lg px-3 py-2.5 text-slate-200 no-underline hover:bg-white/5">Sign in</a>
            <a href={CTA_HREF} className="mt-1 block rounded-lg bg-secure-400 px-3 py-2.5 text-center font-semibold text-secure-950 no-underline">Create free vault</a>
          </div>
        </details>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="vg-grid absolute inset-0" aria-hidden="true" />
      <div aria-hidden="true" className="absolute left-1/2 top-[-12rem] h-[34rem] w-[60rem] -translate-x-1/2 rounded-full bg-trust/40 blur-[120px]" />
      <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-4 sm:px-6 pb-20 pt-16 md:pt-24 lg:grid-cols-[1.05fr_1fr]">
        <div>
          <p className="vg-rise m-0 mb-6 inline-flex items-center gap-2 rounded-full border border-secure-400/30 bg-secure-400/10 px-3 py-1 text-xs font-medium text-secure-300" style={{ ['--d' as string]: 0 }}>
            <span className="h-1.5 w-1.5 rounded-full bg-secure-400" aria-hidden="true" /> Free during early access
          </p>
          <h1 className="m-0 text-[2.6rem] leading-[1.05] sm:text-6xl font-bold tracking-tight text-white">
            Every client login.<br />
            <span className="text-secure-300">One encrypted vault.</span>
          </h1>
          <p className="vg-rise m-0 mt-6 max-w-xl text-lg leading-relaxed text-slate-300" style={{ ['--d' as string]: 1 }}>
            VaultGuru keeps your agency&apos;s passwords, API keys and 2FA codes organized by client and encrypted on your
            device before they reach our servers. Share with your team without sharing a master password.
          </p>
          <div className="vg-rise mt-9 flex flex-col sm:flex-row gap-3" style={{ ['--d' as string]: 2 }}>
            <PrimaryCta />
            <a href="#how" className="inline-flex items-center justify-center rounded-xl border border-white/15 px-5 py-3 text-[15px] font-medium text-slate-200 no-underline hover:border-white/30 hover:text-white transition-colors">
              See how it works
            </a>
          </div>
          <ul className="vg-rise m-0 mt-8 flex flex-wrap gap-x-6 gap-y-2 p-0 list-none text-sm text-slate-400" style={{ ['--d' as string]: 3 }}>
            {['No credit card', 'Import your spreadsheet', 'Zero-knowledge encryption'].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-secure-400" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
                {t}
              </li>
            ))}
          </ul>
        </div>
        <div className="vg-rise relative" style={{ ['--d' as string]: 2 }}>
          <HeroScene />
          <div className="relative z-10">
            <EncryptionDemo />
          </div>
        </div>
      </div>
    </section>
  );
}

const SPECS = [
  { k: 'AES-256-GCM', v: 'item encryption' },
  { k: 'PBKDF2 · 600,000', v: 'iterations on your master password' },
  { k: 'RSA-OAEP 2048', v: 'per-person keys for sharing' },
  { k: 'Headers only', v: 'ever sent to the import AI' },
];

function Specs() {
  return (
    <section aria-label="Encryption at a glance" className="border-y border-white/5 bg-ink-950/60">
      <dl className="vg-stagger mx-auto m-0 grid max-w-6xl grid-cols-2 lg:grid-cols-4 gap-px px-4 sm:px-6 py-8">
        {SPECS.map((s, i) => (
          <div key={s.k} style={{ ['--i' as string]: i }} className="px-2 py-3 sm:px-4">
            <dt className="font-mono text-sm sm:text-base font-semibold text-white">{s.k}</dt>
            <dd className="m-0 mt-1 text-sm text-slate-400">{s.v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const PAINS = [
  { before: 'Client passwords in a shared spreadsheet', after: 'Encrypted items, grouped by client' },
  { before: 'API keys pasted into Slack and email', after: 'End-to-end encrypted sharing to a teammate’s inbox' },
  { before: '2FA codes on one person’s phone', after: 'Authenticator codes the whole team can use' },
  { before: 'A freelancer leaves and keeps access', after: 'Remove them and the team key is rotated automatically' },
];

function Problem() {
  return (
    <section className="mx-auto max-w-6xl px-4 sm:px-6 py-24">
      <div className="vg-reveal max-w-2xl">
        <h2 className="m-0 text-3xl sm:text-4xl font-bold tracking-tight text-white">Agency credentials end up everywhere.</h2>
        <p className="m-0 mt-4 text-lg text-slate-400">Spreadsheets, chat threads and browser autofill were never meant to hold the keys to your clients’ businesses.</p>
      </div>
      <ul className="vg-stagger m-0 mt-12 grid gap-4 p-0 list-none md:grid-cols-2">
        {PAINS.map((p, i) => (
          <li key={p.before} style={{ ['--i' as string]: i }} className="rounded-2xl border border-white/10 bg-ink-850 p-5">
            <p className="m-0 flex items-start gap-3 text-slate-400"><X size={16} className="mt-1 shrink-0 text-red-400" aria-hidden="true" /><span><span className="sr-only">Before: </span>{p.before}</span></p>
            <p className="m-0 mt-3 flex items-start gap-3 font-medium text-white"><Check size={16} className="mt-1 shrink-0 text-secure-400" aria-hidden="true" /><span><span className="sr-only">With VaultGuru: </span>{p.after}</span></p>
          </li>
        ))}
      </ul>
    </section>
  );
}

const SHEET = ['Asset Label', 'Login / Client ID', 'Secret Value', 'Endpoint'];
const FIELDS = ['Title', 'Username', 'Password', 'URL'];

function ImportMap() {
  return (
    <div className="vg-map rounded-2xl border border-white/10 bg-ink-850 p-5" role="img" aria-label="Spreadsheet columns Asset Label, Login / Client ID, Secret Value and Endpoint mapped to Title, Username, Password and URL">
      <div className="grid grid-cols-[1fr_56px_1fr] items-center gap-y-3 text-sm">
        {SHEET.map((h, i) => (
          <div key={h} className="contents">
            <span className="rounded-lg border border-white/10 bg-ink-800 px-3 py-2 font-mono text-[12px] text-slate-300 truncate">{h}</span>
            <svg className="vg-draw h-5 w-full text-secure-400" viewBox="0 0 56 20" fill="none" aria-hidden="true">
              <path d="M2 10 H50 M44 4 L50 10 L44 16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" pathLength={1} />
            </svg>
            <span className="rounded-lg border border-secure-400/30 bg-secure-400/10 px-3 py-2 text-[13px] font-medium text-secure-200">{FIELDS[i]}</span>
          </div>
        ))}
      </div>
      <p className="m-0 mt-4 text-xs text-slate-400">Only the column names above leave your device. Values are encrypted first.</p>
    </div>
  );
}

function HowItWorks() {
  const steps = [
    { n: '01', title: 'Import what you already have', body: 'Drop in a CSV, Excel or JSON export. AI matches the columns, you check the mapping, and everything is encrypted on your device before upload.', visual: <ImportMap /> },
    { n: '02', title: 'Organize by client', body: 'Every login, API key, secure note and 2FA code sits under the client it belongs to. Client and category names are encrypted too.', visual: null },
    { n: '03', title: 'Share with your team, safely', body: 'Invite teammates into a team vault. Each person gets their own encrypted copy of the team key, so nobody ever hands over a master password.', visual: null },
  ];
  return (
    <section id="how" className="border-t border-white/5 bg-ink-950/40">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-24">
        <h2 className="vg-reveal m-0 text-3xl sm:text-4xl font-bold tracking-tight text-white">Set up in three steps.</h2>
        <div className="mt-14 grid gap-12 lg:grid-cols-[1fr_1fr] lg:items-start">
          <ol className="m-0 p-0 list-none space-y-10">
            {steps.map((s) => (
              <li key={s.n} className="vg-reveal flex gap-5">
                <span className="font-mono text-sm font-semibold text-secure-400 pt-1">{s.n}</span>
                <div>
                  <h3 className="m-0 text-xl font-semibold text-white">{s.title}</h3>
                  <p className="m-0 mt-2 text-slate-400 leading-relaxed">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="vg-reveal lg:sticky lg:top-28">{steps[0].visual}</div>
        </div>
      </div>
    </section>
  );
}

const FEATURES = [
  { icon: Briefcase, title: 'Clients & categories', body: 'Filter the whole vault by client in one click. Names are encrypted, not just the passwords.' },
  { icon: Users, title: 'Team vaults with roles', body: 'Owners, admins and read-only members. Removing someone re-encrypts the team under a new key.' },
  { icon: FileSpreadsheet, title: 'Smart import', body: 'CSV, Excel and JSON (including Bitwarden). Review the AI’s column mapping before anything uploads.' },
  { icon: Clock, title: 'Built-in 2FA codes', body: 'Store TOTP secrets next to the login and copy the live 6-digit code.' },
  { icon: ShieldCheck, title: 'Breach & reuse scan', body: 'Finds weak, reused and breached passwords. Breach checks send only a 5-character hash prefix.' },
  { icon: History, title: 'Version history', body: 'The last 20 versions of every item, with one-click restore. Saved as ciphertext.' },
  { icon: Share2, title: 'One-off secure sharing', body: 'Send a single item to anyone with a VaultGuru account, end-to-end encrypted to their inbox.' },
  { icon: ScrollText, title: 'Activity log', body: 'A record of what was revealed, copied, shared or exported in your vault, and when.' },
  { icon: KeyRound, title: 'Password generator', body: 'Unbiased, cryptographically random passwords with length and character controls.' },
  { icon: Smartphone, title: 'Installable & offline', body: 'Install from your browser. Your last synced vault stays readable offline.' },
  { icon: Download, title: 'Export anytime', body: 'Your data is yours. Export the full vault to CSV after confirming your master password.' },
  { icon: Lock, title: 'Auto-lock', body: 'The vault locks after 5 minutes of inactivity and on every page reload.' },
];

function Features() {
  return (
    <section id="features" className="mx-auto max-w-6xl px-4 sm:px-6 py-24">
      <div className="vg-reveal max-w-2xl">
        <h2 className="m-0 text-3xl sm:text-4xl font-bold tracking-tight text-white">Everything an agency vault needs.</h2>
        <p className="m-0 mt-4 text-lg text-slate-400">Built for people who manage other people’s logins all day.</p>
      </div>
      <ul className="vg-stagger m-0 mt-12 grid gap-4 p-0 list-none sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f, i) => (
          <li key={f.title} style={{ ['--i' as string]: i % 3 }} className="vg-card rounded-2xl border border-white/10 bg-ink-850 p-6 hover:border-white/20 hover:bg-ink-800">
            <f.icon size={20} className="text-secure-400" aria-hidden="true" />
            <h3 className="m-0 mt-4 text-base font-semibold text-white">{f.title}</h3>
            <p className="m-0 mt-2 text-sm leading-relaxed text-slate-400">{f.body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

const CANT_SEE = ['Passwords and API keys', 'Usernames and URLs', 'Item titles and notes', '2FA secrets', 'Client and category names', 'Your master password'];
const CAN_SEE = ['Your account email', 'How many items you have, and when they changed', 'Item type (password, API key, note)', 'Team names and who is in them', 'Activity log entries (actions, not contents)'];

function Security() {
  return (
    <section id="security" className="border-y border-white/5 bg-ink-950/40">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-24">
        <div className="vg-reveal max-w-2xl">
          <h2 className="m-0 text-3xl sm:text-4xl font-bold tracking-tight text-white">Exactly what we can and can’t see.</h2>
          <p className="m-0 mt-4 text-lg text-slate-400">Your master password unlocks a key that never leaves your device. Here is the honest list.</p>
        </div>
        <div className="mt-12 grid gap-6 md:grid-cols-2">
          <div className="vg-reveal rounded-2xl border border-secure-400/20 bg-ink-850 p-6">
            <h3 className="m-0 flex items-center gap-2 text-base font-semibold text-secure-300"><Lock size={18} aria-hidden="true" /> We can’t see</h3>
            <ul className="m-0 mt-5 space-y-3 p-0 list-none">
              {CANT_SEE.map((t) => (
                <li key={t} className="flex items-center justify-between gap-4 text-slate-200">
                  <span>{t}</span>
                  <span className="vg-redact font-mono text-sm shrink-0" aria-hidden="true">encrypted</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="vg-reveal rounded-2xl border border-white/10 bg-ink-850 p-6">
            <h3 className="m-0 text-base font-semibold text-slate-200">We can see</h3>
            <ul className="m-0 mt-5 space-y-3 p-0 list-none text-slate-400">
              {CAN_SEE.map((t) => <li key={t}>{t}</li>)}
            </ul>
            <p className="m-0 mt-6 rounded-xl border border-amber-400/20 bg-amber-400/5 p-4 text-sm text-amber-100/90">
              Because we never hold your key, we can’t reset a forgotten master password. Keep it somewhere safe.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function Pricing() {
  const included = ['Unlimited items, clients and categories', 'Team vaults with roles', 'Spreadsheet & JSON import', 'Breach scan, history, 2FA codes', 'CSV export anytime'];
  return (
    <section id="pricing" className="mx-auto max-w-6xl px-4 sm:px-6 py-24">
      <div className="vg-reveal mx-auto max-w-xl rounded-3xl border border-secure-400/25 bg-gradient-to-b from-ink-800 to-ink-850 p-8 sm:p-10 text-center">
        <h2 className="m-0 text-sm font-semibold uppercase tracking-[0.14em] text-secure-300">Pricing</h2>
        <p className="m-0 mt-4 text-5xl font-bold text-white">Free</p>
        <p className="m-0 mt-2 text-slate-400">while VaultGuru is in early access</p>
        <ul className="m-0 mt-8 space-y-3 p-0 list-none text-left text-slate-200">
          {included.map((t) => (
            <li key={t} className="flex items-center gap-3">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-secure-400 shrink-0" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
              {t}
            </li>
          ))}
        </ul>
        <PrimaryCta className="mt-9 w-full" />
        <p className="m-0 mt-3 text-xs text-slate-400">No credit card required.</p>
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section id="faq" className="border-t border-white/5 bg-ink-950/40">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 py-24">
        <h2 className="vg-reveal m-0 text-3xl sm:text-4xl font-bold tracking-tight text-white text-center">Questions, answered.</h2>
        {/* Native <details>: accessible, works without JS, and answers stay indexable. */}
        <div className="vg-faq mt-12 divide-y divide-white/10 border-y border-white/10">
          {FAQ.map((item) => (
            <details key={item.q} name="vg-faq" className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-left text-lg font-medium text-white">
                {item.q}
                <span className="vg-chevron text-2xl leading-none text-slate-400" aria-hidden="true">+</span>
              </summary>
              <p className="m-0 pb-6 pr-10 leading-relaxed text-slate-400">{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function FinalCta() {
  return (
    <section className="relative overflow-hidden">
      <div aria-hidden="true" className="absolute left-1/2 top-1/2 h-80 w-[50rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-secure-500/10 blur-[100px]" />
      <div className="vg-reveal relative mx-auto max-w-3xl px-4 sm:px-6 py-28 text-center">
        <h2 className="m-0 text-3xl sm:text-5xl font-bold tracking-tight text-white">Get your client logins out of the spreadsheet.</h2>
        <p className="m-0 mt-5 text-lg text-slate-400">Create your vault, import your sheet, and invite your team today.</p>
        <PrimaryCta className="mt-9" />
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-white/5">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 sm:px-6 py-10 sm:flex-row sm:items-center sm:justify-between">
        <Logo />
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-400">
          <a href="#security" className="no-underline hover:text-white">Security</a>
          <a href="#faq" className="no-underline hover:text-white">FAQ</a>
          <a href="/legal" className="no-underline hover:text-white">Privacy & terms</a>
          <a href="/login" className="no-underline hover:text-white">Sign in</a>
        </nav>
        <p className="m-0 text-sm text-slate-400" suppressHydrationWarning>© {new Date().getFullYear()} VaultGuru</p>
      </div>
    </footer>
  );
}

export function LandingPage() {
  return (
    <div className="vg-landing min-h-screen bg-ink-900 text-slate-100 font-sans">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-ink-900">Skip to content</a>
      <Header />
      <main id="main">
        <Hero />
        <Specs />
        <Problem />
        <HowItWorks />
        <Features />
        <Security />
        <Pricing />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </div>
  );
}
