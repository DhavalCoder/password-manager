import React, { useState, useEffect } from 'react';
import { supabase, logActivity } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { changeMasterPassword, WrongMasterPasswordError } from '../lib/vault';
import { passwordScore } from '../lib/strength';
import { Shield, Key, CheckCircle, Smartphone, MessageSquare, Mail, Settings as SettingsIcon } from 'lucide-react';
import { EmailSenderSettings } from '../components/EmailSenderSettings';
import { Button, Card, Field, PageHeader, PasswordInput, Select, TextArea, TextInput } from '../components/ui';
import toast from 'react-hot-toast';

export default function Settings() {
  const { user } = useAuth();
  
  // Master Password State
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [isChangingPwd, setIsChangingPwd] = useState(false);

  // MFA State
  const [mfaFactors, setMfaFactors] = useState<any[]>([]);
  const [qrCode, setQrCode] = useState('');
  const [mfaSecret, setMfaSecret] = useState('');
  const [factorId, setFactorId] = useState('');
  const [verifyCode, setVerifyCode] = useState('');
  const [isEnrollingMfa, setIsEnrollingMfa] = useState(false);

  const loadMfaFactors = async () => {
    try {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) throw error;
      setMfaFactors(data.totp || []);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    loadMfaFactors();
  }, []);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (newPwd !== confirmPwd) {
      toast.error("New passwords do not match.");
      return;
    }
    if (newPwd.length < 10 || (await passwordScore(newPwd)) < 2) {
      toast.error("Choose a stronger master password (at least 10 characters, hard to guess).");
      return;
    }
    if (newPwd === currentPwd) {
      toast.error("The new password must be different.");
      return;
    }

    setIsChangingPwd(true);
    try {
      // Re-wraps the vault key; throws if the current password is wrong.
      await changeMasterPassword(user.id, currentPwd, newPwd);
      await logActivity('Changed Master Password', 'account');
      setCurrentPwd('');
      setNewPwd('');
      setConfirmPwd('');
      toast.success("Master password changed. Use the new one next time you unlock.");
    } catch (e) {
      toast.error(e instanceof WrongMasterPasswordError ? "Current master password is incorrect." : (e as Error).message || "Failed to change password.");
    } finally {
      setIsChangingPwd(false);
    }
  };

  const handleEnrollMfa = async () => {
    try {
      setIsEnrollingMfa(true);
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
      });
      if (error) throw error;
      
      setFactorId(data.id);
      setQrCode(data.totp.qr_code);
      setMfaSecret(data.totp.secret);
    } catch (e: any) {
      toast.error(e.message || "Failed to start MFA enrollment");
    } finally {
      setIsEnrollingMfa(false);
    }
  };

  const handleVerifyMfa = async () => {
    try {
      const challenge = await supabase.auth.mfa.challenge({ factorId });
      if (challenge.error) throw challenge.error;

      const verify = await supabase.auth.mfa.verify({
        factorId,
        challengeId: challenge.data.id,
        code: verifyCode
      });
      if (verify.error) throw verify.error;

      toast.success("MFA successfully enabled!");
      setQrCode('');
      setFactorId('');
      setVerifyCode('');
      loadMfaFactors();
    } catch (e: any) {
      toast.error(e.message || "Failed to verify MFA code");
    }
  };

  const handleUnenrollMfa = async (fId: string) => {
    if (!confirm("Are you sure you want to disable MFA? This reduces your account security.")) return;
    try {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: fId });
      if (error) throw error;
      toast.success("MFA disabled.");
      loadMfaFactors();
    } catch (e: any) {
      toast.error(e.message || "Failed to disable MFA");
    }
  };

  // supabase-js returns the QR as a data: URL; older versions returned raw SVG.
  const qrSrc = qrCode.startsWith('data:') ? qrCode : `data:image/svg+xml;utf8,${encodeURIComponent(qrCode)}`;

  return (
    <div>
      <PageHeader eyebrow="Account" title="Settings" icon={SettingsIcon} description="Your master password, two-factor sign-in, email sending, and support." />

      <div className="space-y-6">
        <Section icon={Key} title="Change master password" description="Re-wraps your vault key with the new password. Your items don't need to be re-encrypted.">
          <form onSubmit={handleChangePassword} className="max-w-md space-y-5">
            <Field label="Current master password">
              {(p) => <PasswordInput {...p} required autoComplete="current-password" value={currentPwd} onChange={(e) => setCurrentPwd(e.target.value)} />}
            </Field>
            <Field label="New master password" hint="At least 10 characters and hard to guess. We can't recover it for you.">
              {(p) => <PasswordInput {...p} required autoComplete="new-password" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} />}
            </Field>
            <Field label="Confirm new master password" error={confirmPwd && confirmPwd !== newPwd ? "Passwords don't match." : undefined}>
              {(p) => <PasswordInput {...p} required autoComplete="new-password" value={confirmPwd} onChange={(e) => setConfirmPwd(e.target.value)} />}
            </Field>
            <Button type="submit" variant="primary" loading={isChangingPwd}>{isChangingPwd ? 'Updating...' : 'Update master password'}</Button>
          </form>
        </Section>

        <Section icon={Smartphone} title="Two-factor sign-in" description="Require a code from an authenticator app when signing in to your account.">
          {mfaFactors.length > 0 ? (
            <ul className="m-0 space-y-3 p-0 list-none">
              {mfaFactors.map((factor) => (
                <li key={factor.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-secure-400/20 bg-secure-400/[0.05] p-4">
                  <span className="flex items-center gap-3 text-sm text-secure-200">
                    <CheckCircle size={18} aria-hidden="true" /> Authenticator app is on
                  </span>
                  <Button size="sm" variant="ghost" className="!text-red-300 hover:!bg-red-500/10" onClick={() => handleUnenrollMfa(factor.id)}>Turn off</Button>
                </li>
              ))}
            </ul>
          ) : !qrCode ? (
            <Button icon={Shield} loading={isEnrollingMfa} onClick={handleEnrollMfa}>{isEnrollingMfa ? 'Starting...' : 'Set up authenticator app'}</Button>
          ) : (
            <div className="max-w-md space-y-5">
              <p className="m-0 text-sm text-slate-300">1. Scan this QR code with an authenticator app (Google Authenticator, Authy, 1Password...).</p>
              <img src={qrSrc} alt="QR code for your authenticator app" width={180} height={180} className="rounded-xl bg-white p-3" />
              <p className="m-0 text-sm text-slate-300">
                Can't scan? Enter this key instead: <code className="break-all rounded-md bg-ink-950/60 px-2 py-1 font-mono text-secure-300">{mfaSecret}</code>
              </p>
              <Field label="2. Enter the 6-digit code from the app">
                {(p) => (
                  <div className="flex gap-3">
                    <TextInput {...p} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={verifyCode} onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, ''))} className="font-mono tracking-[0.3em]" placeholder="000000" />
                    <Button variant="primary" onClick={handleVerifyMfa} disabled={verifyCode.length < 6}>Verify</Button>
                  </div>
                )}
              </Field>
            </div>
          )}
        </Section>

        <div id="email" className="scroll-mt-24">
          <Section icon={Mail} title="Email sending" description="Send share and invite emails from your own Gmail or Outlook address.">
            <EmailSenderSettings />
          </Section>
        </div>

        <Section icon={MessageSquare} title="Support & feedback" description="Report a bug or request a feature.">
          <SupportForm />
        </Section>
      </div>
    </div>
  );
}

function Section({ icon: Icon, title, description, children }: { icon: typeof Key; title: string; description: string; children: React.ReactNode }) {
  return (
    <Card className="p-6 sm:p-7">
      <div className="mb-6 flex items-start gap-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] text-secure-300"><Icon size={20} aria-hidden="true" /></span>
        <div>
          <h2 className="m-0 text-lg font-semibold text-white">{title}</h2>
          <p className="m-0 mt-1 text-sm text-slate-400">{description}</p>
        </div>
      </div>
      {children}
    </Card>
  );
}

function SupportForm() {
  const [type, setType] = useState('bug');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not logged in");

      const { error } = await supabase.from('feedback').insert({
        user_id: user.id,
        type,
        message
      });

      if (error) throw error;
      toast.success("Feedback submitted successfully!");
      setMessage('');
    } catch (err: any) {
      toast.error(err.message || "Failed to submit feedback");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-md space-y-5">
      <Field label="Type">
        {(p) => (
          <Select {...p} value={type} onChange={(e) => setType(e.target.value)}>
            <option value="bug" className="bg-ink-800">Report a bug</option>
            <option value="feature_request" className="bg-ink-800">Feature request</option>
            <option value="general" className="bg-ink-800">General feedback</option>
          </Select>
        )}
      </Field>
      <Field label="Message">
        {(p) => <TextArea {...p} required rows={4} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="What happened, or what would help?" />}
      </Field>
      <Button type="submit" loading={isSubmitting} disabled={!message.trim()}>{isSubmitting ? 'Sending...' : 'Send feedback'}</Button>
    </form>
  );
}
