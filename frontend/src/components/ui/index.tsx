// VaultGuru UI primitives (design-system/vaultguru/MASTER.md):
// Minimalism & Swiss style, trust blue + secure green on ink, 150-250ms
// transitions, visible focus rings, 44px touch targets, labelled fields.
import React, { forwardRef, useId, useState } from 'react';
import { Eye, EyeOff, Loader2, type LucideIcon } from 'lucide-react';
import { iconAnim } from './iconAnim';

const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');

// --- Button ---------------------------------------------------------------

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-secure-400 text-secure-950 hover:bg-secure-300 shadow-sm shadow-secure-500/20',
  secondary: 'bg-white/[0.04] text-slate-100 border border-white/10 hover:bg-white/[0.08] hover:border-white/20',
  ghost: 'bg-transparent text-slate-300 hover:bg-white/[0.06] hover:text-white',
  danger: 'bg-red-500 text-white hover:bg-red-400',
};
const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'h-9 px-3 text-sm gap-1.5 rounded-lg',
  md: 'h-11 px-4 text-sm gap-2 rounded-xl',
  lg: 'h-12 px-5 text-[15px] gap-2 rounded-xl',
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  loading?: boolean;
  block?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', icon: Icon, loading, block, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        'group inline-flex items-center justify-center font-semibold transition-colors duration-200 cursor-pointer select-none',
        'disabled:opacity-50 disabled:cursor-not-allowed',
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        block && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : Icon && <Icon size={16} aria-hidden="true" data-anim={iconAnim(Icon)} />}
      {children}
    </button>
  );
});

/** Square icon-only button; `label` is required for screen readers. */
export function IconButton({ icon: Icon, label, tone = 'default', className, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string; tone?: 'default' | 'danger' }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx(
        'group inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors duration-200 cursor-pointer',
        tone === 'danger' ? 'hover:bg-red-500/10 hover:text-red-300' : 'hover:bg-white/[0.08] hover:text-white',
        className,
      )}
      {...rest}
    >
      <Icon size={16} aria-hidden="true" data-anim={iconAnim(Icon)} />
    </button>
  );
}

// --- Form fields ----------------------------------------------------------

export const inputBase =
  'w-full h-11 rounded-xl border border-white/10 bg-ink-950/40 px-3.5 text-[15px] text-white placeholder:text-slate-500 ' +
  'transition-colors duration-200 hover:border-white/20 focus:border-secure-400/60 focus:outline-none focus:ring-2 focus:ring-secure-400/20 ' +
  'disabled:opacity-60 aria-[invalid=true]:border-red-400/60';

interface FieldProps {
  label: string;
  hint?: React.ReactNode;
  error?: string;
  /** Rendered to the right of the label (e.g. "Forgot password?"). */
  aside?: React.ReactNode;
  children: (props: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }) => React.ReactNode;
}

/** Label + control + hint/error, wired up with ids for assistive tech. */
export function Field({ label, hint, error, aside, children }: FieldProps) {
  const id = useId();
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-slate-200">{label}</label>
        {aside}
      </div>
      {children({ id, 'aria-describedby': describedBy, 'aria-invalid': error ? true : undefined })}
      {hint && !error && <p id={`${id}-hint`} className="m-0 mt-1.5 text-xs text-slate-400">{hint}</p>}
      {error && <p id={`${id}-error`} className="m-0 mt-1.5 text-xs text-red-300" role="alert">{error}</p>}
    </div>
  );
}

export const TextInput = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function TextInput({ className, ...rest }, ref) {
  return <input ref={ref} className={cx(inputBase, className)} {...rest} />;
});

export const TextArea = forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(function TextArea({ className, ...rest }, ref) {
  return <textarea ref={ref} className={cx(inputBase, 'h-auto min-h-24 py-2.5 resize-y', className)} {...rest} />;
});

export function Select({ className, children, ...rest }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cx(inputBase, 'appearance-none pr-9 bg-no-repeat bg-[right_0.75rem_center] cursor-pointer', className)}
      style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='%2394A3B8' stroke-width='2' viewBox='0 0 24 24'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }}
      {...rest}
    >
      {children}
    </select>
  );
}

/** Password/secret input with a show/hide toggle. */
export const PasswordInput = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function PasswordInput({ className, ...rest }, ref) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input ref={ref} type={visible ? 'text' : 'password'} className={cx(inputBase, 'pr-11 font-mono', className)} {...rest} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Hide' : 'Show'}
        aria-pressed={visible}
        className="absolute right-1 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:text-white cursor-pointer"
      >
        {visible ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
});

// --- Layout pieces --------------------------------------------------------

export function PageHeader({ title, description, eyebrow, actions, icon: Icon }: { title: string; description?: React.ReactNode; eyebrow?: string; actions?: React.ReactNode; icon?: LucideIcon }) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <p className="m-0 mb-1 text-xs font-semibold uppercase tracking-[0.14em] text-secure-300">{eyebrow}</p>}
        <h1 className="m-0 flex items-center gap-3 text-2xl sm:text-3xl font-bold tracking-tight text-white">
          {Icon && <Icon key={title} size={26} className="text-slate-400 shrink-0" aria-hidden="true" data-anim-in="draw" />}
          <span className="truncate">{title}</span>
        </h1>
        {description && <p className="m-0 mt-2 max-w-2xl text-[15px] text-slate-400">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Card({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cx('rounded-2xl border border-white/[0.08] bg-ink-750/70', className)} {...rest}>{children}</div>;
}

export function EmptyState({ icon: Icon, title, description, action }: { icon: LucideIcon; title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-white/10 px-6 py-14 text-center">
      <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/[0.04] text-slate-400"><Icon size={22} aria-hidden="true" data-anim-in="float" /></span>
      <p className="m-0 text-base font-semibold text-white">{title}</p>
      {description && <p className="m-0 mt-1.5 max-w-sm text-sm text-slate-400">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

type BadgeTone = 'neutral' | 'green' | 'blue' | 'amber' | 'red';
const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: 'bg-white/[0.06] text-slate-300',
  green: 'bg-secure-400/10 text-secure-300',
  blue: 'bg-trust-400/10 text-trust-300',
  amber: 'bg-amber-400/10 text-amber-200',
  red: 'bg-red-400/10 text-red-300',
};

/** Small status label. Always carries text (never color alone). */
export function Badge({ tone = 'neutral', icon: Icon, children }: { tone?: BadgeTone; icon?: LucideIcon; children: React.ReactNode }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium', BADGE_TONES[tone])}>
      {Icon && <Icon size={12} aria-hidden="true" data-anim-in="pop" />}
      {children}
    </span>
  );
}

export function Notice({ tone = 'amber', children }: { tone?: 'amber' | 'red' | 'blue' | 'green'; children: React.ReactNode }) {
  const tones = {
    amber: 'border-amber-400/25 bg-amber-400/[0.06] text-amber-100',
    red: 'border-red-400/25 bg-red-400/[0.06] text-red-100',
    blue: 'border-trust-400/25 bg-trust-400/[0.06] text-trust-200',
    green: 'border-secure-400/25 bg-secure-400/[0.06] text-secure-200',
  };
  return <div role={tone === 'red' ? 'alert' : 'status'} className={cx('rounded-xl border p-4 text-sm', tones[tone])}>{children}</div>;
}

/** Placeholder block shown while data loads (keeps layout stable). */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cx('animate-pulse rounded-xl bg-white/[0.05] motion-reduce:animate-none', className)} />;
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-2 text-sm text-slate-400">
      <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> {label}
    </span>
  );
}
