import { Link } from 'react-router-dom';
import { KeyRound, LockKeyhole } from 'lucide-react';
import { AuthShell } from '../components/AuthShell';
import { Notice } from '../components/ui';

/**
 * Explains recovery honestly. Note: this page intentionally does not trigger a
 * password reset (see scripts/verify-security-contract.mjs).
 */
export default function ForgotPassword() {
  return (
    <AuthShell
      title="Forgot a password?"
      subtitle="VaultGuru has two passwords. Here's what can and can't be recovered."
      footer={<Link to="/login" className="font-semibold text-secure-300 no-underline hover:text-secure-200">Back to sign in</Link>}
    >
      <div className="space-y-5">
        <div className="flex gap-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] text-slate-300"><KeyRound size={20} aria-hidden="true" /></span>
          <div>
            <h2 className="m-0 text-base font-semibold text-white">Master password</h2>
            <p className="m-0 mt-1 text-sm text-slate-400">
              It encrypts your vault on your device and is never sent to us, so nobody, including us, can reset it or decrypt your data without it.
              If you still have access in another browser, export your vault from Settings as a backup.
            </p>
          </div>
        </div>
        <div className="flex gap-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] text-slate-300"><LockKeyhole size={20} aria-hidden="true" /></span>
          <div>
            <h2 className="m-0 text-base font-semibold text-white">Account password</h2>
            <p className="m-0 mt-1 text-sm text-slate-400">
              Used only to sign in. If you signed up with Google, use “Continue with Google” instead. Otherwise contact your VaultGuru administrator.
            </p>
          </div>
        </div>
        <Notice tone="amber">Tip: store your master password somewhere offline and safe. Without it, your vault can’t be opened.</Notice>
      </div>
    </AuthShell>
  );
}
