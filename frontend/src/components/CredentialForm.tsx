import React, { useState } from 'react';
import { supabase } from '../lib/supabase';
import { Eye, EyeOff, Shuffle } from 'lucide-react';
import { encryptItemData } from '../lib/crypto';
import { logActivity } from '../lib/supabase';
import zxcvbn from 'zxcvbn';

export function CredentialForm({ onSuccess, credential, vaultKey }: { onSuccess: () => void, credential?: any, vaultKey?: CryptoKey | null }) {
  const [title, setTitle] = useState(credential?.title || '');
  const [username, setUsername] = useState(credential?.username || '');
  const [password, setPassword] = useState(credential?.password_hash || '');
  const [totpSecret, setTotpSecret] = useState(credential?.totp_secret || '');
  const [url, setUrl] = useState(credential?.access_url || '');
  const [notes, setNotes] = useState(credential?.notes || '');
  
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const generatePassword = () => {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+";
    let pass = "";
    const array = new Uint32Array(16);
    window.crypto.getRandomValues(array);
    for (let i = 0; i < 16; i++) {
      pass += chars[array[i] % chars.length];
    }
    setPassword(pass);
  };

  const getScoreColor = (score: number) => {
    switch(score) {
      case 0: case 1: return 'bg-red-500';
      case 2: return 'bg-yellow-500';
      case 3: return 'bg-blue-500';
      case 4: return 'bg-green-500';
      default: return 'bg-white/10';
    }
  };

  const passwordScore = password ? zxcvbn(password).score : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      if (!vaultKey) throw new Error('Master Vault Key is missing. Please refresh the page.');

      const encryptedPassword = await encryptItemData(password, vaultKey);
      const encryptedNotes = await encryptItemData(notes, vaultKey);
      const encryptedTitle = await encryptItemData(title, vaultKey);
      const encryptedUsername = await encryptItemData(username, vaultKey);
      const encryptedUrl = await encryptItemData(url, vaultKey);
      const encryptedTotpSecret = await encryptItemData(totpSecret, vaultKey);

      const payload = {
        owner_id: user.id,
        // Never retain credential metadata in the legacy plaintext columns.
        title: null,
        username: null,
        access_url: null,
        password_hash: null,
        encrypted_password: encryptedPassword,
        encrypted_title: encryptedTitle,
        encrypted_username: encryptedUsername,
        encrypted_url: encryptedUrl,
        encrypted_totp_secret: encryptedTotpSecret,
        notes: encryptedNotes,
        category: 'Default',
        enc_version: 2
      };

      if (credential?.id) {
        const { error: updateError } = await supabase
          .from('credentials')
          .update(payload)
          .eq('id', credential.id);
        if (updateError) throw updateError;
        
        await logActivity('Updated Password', 'credential', credential.id, { title });
      } else {
        const { error: insertError } = await supabase
          .from('credentials')
          .insert(payload);
        if (insertError) throw insertError;
        
        await logActivity('Added Password', 'credential', undefined, { title });
      }
      onSuccess();
    } catch (err: any) {
      setError(err.message || 'An error occurred');
    } finally {
      setIsLoading(false);
    }
  };

  const inputClass = "w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-white/40 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all text-sm backdrop-blur-sm";
  const labelClass = "text-xs font-medium text-white/70 block mb-1.5";

  return (
    <form onSubmit={handleSubmit} className="space-y-5 max-h-[70vh] overflow-y-auto pr-4 custom-scrollbar">
      {error && (
        <div className="p-4 rounded-xl border border-red-500/30 bg-red-500/10 text-red-200 text-sm backdrop-blur-md">
          {error}
        </div>
      )}
      
      <div>
        <label className={labelClass}>Title</label>
        <input required value={title} onChange={e => setTitle(e.target.value)} className={inputClass} placeholder="e.g. Netflix, GitHub" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div>
          <label className={labelClass}>Username / Email</label>
          <input required value={username} onChange={e => setUsername(e.target.value)} className={inputClass} placeholder="user@example.com" />
        </div>
        <div className="relative">
          <div className="flex justify-between items-center mb-1.5">
            <label className="text-xs font-medium text-white/70">Password</label>
            <button type="button" onClick={generatePassword} className="text-[10px] text-indigo-400 hover:text-indigo-300 flex items-center gap-1 uppercase tracking-widest bg-transparent border-none cursor-pointer">
              <Shuffle size={10} /> Generate
            </button>
          </div>
          <input required type={showPassword ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} className={inputClass} placeholder="••••••••" />
          <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-9 text-white/40 hover:text-white transition-colors bg-transparent border-none cursor-pointer">
            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
          <div className="flex gap-1 mt-2">
            {[1,2,3,4].map(i => (
              <div key={i} className={`h-1 flex-1 rounded-full ${password.length > 0 && passwordScore >= (i === 1 ? 0 : i) ? getScoreColor(passwordScore) : 'bg-white/10'}`} />
            ))}
          </div>
        </div>
      </div>

      <div>
        <label className={labelClass}>Authenticator (TOTP) Secret (Optional)</label>
        <input type="text" value={totpSecret} onChange={e => setTotpSecret(e.target.value)} className={inputClass} placeholder="e.g. JBSWY3DPEHPK3PXP" />
      </div>

      <div>
        <label className={labelClass}>Website URL</label>
        <input type="url" value={url} onChange={e => setUrl(e.target.value)} className={inputClass} placeholder="https://..." />
      </div>

      <div>
        <label className={labelClass}>Notes</label>
        <textarea value={notes} onChange={e => setNotes(e.target.value)} className={`${inputClass} resize-none h-24`} placeholder="Any additional details..." />
      </div>

      <button disabled={isLoading} type="submit" className="w-full py-3.5 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-600 hover:to-purple-600 text-white font-medium text-sm transition-all shadow-lg shadow-indigo-500/25 disabled:opacity-50 mt-6">
        {isLoading ? 'Saving...' : (credential ? 'Update Credential' : 'Save Credential')}
      </button>
    </form>
  );
}
