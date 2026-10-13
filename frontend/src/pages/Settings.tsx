import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { generateSalt, deriveKeyEncryptionKey, wrapVaultKey } from '../lib/crypto';
import { Shield, Key, ArrowLeft, CheckCircle, Smartphone } from 'lucide-react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';

export default function Settings() {
  const { vaultKey, rawMasterPassword, setRawMasterPassword } = useAuth();
  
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

  useEffect(() => {
    loadMfaFactors();
  }, []);

  const loadMfaFactors = async () => {
    try {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) throw error;
      setMfaFactors(data.totp || []);
    } catch (e) {
      console.error(e);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vaultKey || !rawMasterPassword) {
      toast.error("Vault is locked. Please unlock first.");
      return;
    }
    if (currentPwd !== rawMasterPassword) {
      toast.error("Current password is incorrect.");
      return;
    }
    if (newPwd !== confirmPwd) {
      toast.error("New passwords do not match.");
      return;
    }
    if (newPwd.length < 8) {
      toast.error("Password must be at least 8 characters.");
      return;
    }

    setIsChangingPwd(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      // 1. Generate new salt and KEK
      const newSalt = await generateSalt();
      const newKek = await deriveKeyEncryptionKey(newPwd, newSalt);
      
      // 2. Wrap existing Vault Key with new KEK
      const newWrappedVaultKey = await wrapVaultKey(vaultKey, newKek);

      // 3. Update database
      const { error } = await supabase.from('user_keys').update({
        salt: newSalt,
        wrapped_vault_key: newWrappedVaultKey
      }).eq('user_id', user.id);

      if (error) throw error;

      // 4. Update local session
      setRawMasterPassword(newPwd);
      
      setCurrentPwd('');
      setNewPwd('');
      setConfirmPwd('');
      toast.success("Master password changed successfully!");
    } catch (e: any) {
      toast.error(e.message || "Failed to change password.");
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

  return (
    <div className="min-h-screen bg-[#030303] text-white p-6 md:p-12 font-sans selection:bg-indigo-500/30">
      <div className="max-w-4xl mx-auto space-y-12">
        <div>
          <Link to="/" className="inline-flex items-center gap-2 text-white/40 hover:text-white mb-4 transition-colors font-display uppercase tracking-widest text-[10px]">
            <ArrowLeft size={12} /> Back to Vault
          </Link>
          <h1 className="text-4xl font-serif font-bold tracking-tight">Account Settings</h1>
          <p className="text-white/50 mt-2">Manage your master password, multi-factor authentication, and account security.</p>
        </div>

        {/* Master Password Section */}
        <div className="bg-white/5 border border-white/10 rounded-3xl p-8">
          <div className="flex items-center gap-3 mb-6 border-b border-white/10 pb-6">
            <Key className="text-indigo-400" size={24} />
            <div>
              <h2 className="text-xl font-serif">Change Master Password</h2>
              <p className="text-white/40 text-xs">This instantly re-wraps your Vault Key without needing to re-encrypt your passwords.</p>
            </div>
          </div>
          
          <form onSubmit={handleChangePassword} className="space-y-4 max-w-md">
            <div>
              <label className="text-xs font-medium text-white/70 block mb-1.5">Current Master Password</label>
              <input type="password" required value={currentPwd} onChange={e => setCurrentPwd(e.target.value)} className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-white/40 focus:outline-none focus:border-indigo-500 transition-all text-sm" placeholder="••••••••" />
            </div>
            <div>
              <label className="text-xs font-medium text-white/70 block mb-1.5">New Master Password</label>
              <input type="password" required value={newPwd} onChange={e => setNewPwd(e.target.value)} className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-white/40 focus:outline-none focus:border-indigo-500 transition-all text-sm" placeholder="••••••••" />
            </div>
            <div>
              <label className="text-xs font-medium text-white/70 block mb-1.5">Confirm New Password</label>
              <input type="password" required value={confirmPwd} onChange={e => setConfirmPwd(e.target.value)} className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-white/40 focus:outline-none focus:border-indigo-500 transition-all text-sm" placeholder="••••••••" />
            </div>
            <button disabled={isChangingPwd} type="submit" className="w-full py-3 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white font-medium text-sm transition-all disabled:opacity-50 mt-4 cursor-pointer">
              {isChangingPwd ? 'Updating...' : 'Update Master Password'}
            </button>
          </form>
        </div>

        {/* MFA Section */}
        <div className="bg-white/5 border border-white/10 rounded-3xl p-8">
          <div className="flex items-center gap-3 mb-6 border-b border-white/10 pb-6">
            <Smartphone className="text-pink-400" size={24} />
            <div>
              <h2 className="text-xl font-serif">Multi-Factor Authentication (MFA)</h2>
              <p className="text-white/40 text-xs">Add an extra layer of security to your account using an Authenticator app.</p>
            </div>
          </div>

          {mfaFactors.length > 0 ? (
            <div className="space-y-4">
              {mfaFactors.map(factor => (
                <div key={factor.id} className="flex items-center justify-between p-4 border border-green-500/30 bg-green-500/10 rounded-xl">
                  <div className="flex items-center gap-3">
                    <CheckCircle className="text-green-400" size={20} />
                    <div>
                      <span className="block text-green-400 font-medium text-sm">Authenticator App Enrolled</span>
                      <span className="text-green-400/60 text-xs">{factor.id}</span>
                    </div>
                  </div>
                  <button onClick={() => handleUnenrollMfa(factor.id)} className="text-xs text-red-400 hover:text-red-300 font-display uppercase tracking-widest cursor-pointer bg-transparent border-none">Remove</button>
                </div>
              ))}
            </div>
          ) : (
            <div>
              {!qrCode ? (
                <button onClick={handleEnrollMfa} disabled={isEnrollingMfa} className="px-6 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium text-sm transition-all disabled:opacity-50 cursor-pointer flex items-center gap-2">
                  <Shield size={16} /> {isEnrollingMfa ? 'Starting...' : 'Enroll Authenticator App'}
                </button>
              ) : (
                <div className="space-y-6 max-w-md">
                  <p className="text-sm text-white/70">1. Scan this QR code with your Authenticator app (like Authy or Google Authenticator).</p>
                  <div className="bg-white p-4 rounded-xl inline-block" dangerouslySetInnerHTML={{ __html: qrCode }} />
                  <p className="text-sm text-white/70">Or enter this secret manually: <code className="bg-black/30 px-2 py-1 rounded font-mono text-indigo-400">{mfaSecret}</code></p>
                  
                  <div>
                    <label className="text-xs font-medium text-white/70 block mb-1.5">2. Enter the 6-digit code from your app</label>
                    <div className="flex gap-3">
                      <input type="text" value={verifyCode} onChange={e => setVerifyCode(e.target.value)} className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-indigo-500 font-mono tracking-[0.2em]" placeholder="000000" maxLength={6} />
                      <button onClick={handleVerifyMfa} disabled={verifyCode.length < 6} className="px-6 py-3 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white font-medium text-sm transition-all disabled:opacity-50 cursor-pointer">Verify</button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Support & Feedback Section */}
        <div className="bg-white/5 border border-white/10 rounded-3xl p-8">
          <div className="flex items-center gap-3 mb-6 border-b border-white/10 pb-6">
            <div className="text-blue-400">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
            </div>
            <div>
              <h2 className="text-xl font-serif">Internal Support & Feedback</h2>
              <p className="text-white/40 text-xs">Report a bug or request a feature for the internal company VaultGuru instance.</p>
            </div>
          </div>
          <SupportForm />
        </div>

      </div>
    </div>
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
    <form onSubmit={handleSubmit} className="space-y-4 max-w-md">
      <div>
        <label className="text-xs font-medium text-white/70 block mb-1.5">Feedback Type</label>
        <select value={type} onChange={e => setType(e.target.value)} className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-indigo-500 transition-all text-sm appearance-none">
          <option value="bug" className="bg-[#111]">Report a Bug</option>
          <option value="feature_request" className="bg-[#111]">Feature Request</option>
          <option value="general" className="bg-[#111]">General Feedback</option>
        </select>
      </div>
      <div>
        <label className="text-xs font-medium text-white/70 block mb-1.5">Message</label>
        <textarea required value={message} onChange={e => setMessage(e.target.value)} rows={4} className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-white/40 focus:outline-none focus:border-indigo-500 transition-all text-sm resize-none" placeholder="What's on your mind?"></textarea>
      </div>
      <button disabled={isSubmitting || !message.trim()} type="submit" className="w-full py-3 rounded-xl bg-blue-500 hover:bg-blue-600 text-white font-medium text-sm transition-all disabled:opacity-50 mt-4 cursor-pointer">
        {isSubmitting ? 'Submitting...' : 'Submit to IT Support'}
      </button>
    </form>
  );
}
