import { useEffect, useMemo, useState } from 'react';
import * as OTPAuth from 'otpauth';

function parseTotp(secret: string): OTPAuth.TOTP | null {
  try {
    if (secret.startsWith('otpauth://')) {
      const parsed = OTPAuth.URI.parse(secret);
      return parsed instanceof OTPAuth.TOTP ? parsed : null;
    }
    return new OTPAuth.TOTP({ secret: OTPAuth.Secret.fromBase32(secret.replace(/[\s-]/g, '').toUpperCase()) });
  } catch {
    return null;
  }
}

/** Live authenticator code with a countdown ring. */
export function TotpDisplay({ secret, onCopy }: { secret: string; onCopy?: (code: string) => void }) {
  const totp = useMemo(() => parseTotp(secret), [secret]);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!totp) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [totp]);

  if (!totp) return <span className="text-white/30 text-xs font-mono">Invalid authenticator secret</span>;

  const code = totp.generate({ timestamp: now });
  const remaining = totp.period - (Math.floor(now / 1000) % totp.period);
  const progress = (remaining / totp.period) * 100;

  return (
    <button
      type="button"
      onClick={() => onCopy?.(code)}
      title="Copy code"
      className="flex items-center gap-3 bg-transparent border-none p-0 cursor-pointer"
    >
      <span className="text-2xl font-mono tracking-[0.2em] text-indigo-400 font-bold">{code.slice(0, 3)} {code.slice(3)}</span>
      <span className="w-4 h-4 rounded-full relative" style={{ background: `conic-gradient(#818cf8 ${progress}%, transparent ${progress}%)` }} aria-label={`${remaining}s left`}>
        <span className="absolute inset-[2px] bg-[#0a0a0a] rounded-full" />
      </span>
    </button>
  );
}
