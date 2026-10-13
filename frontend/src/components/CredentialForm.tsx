import React, { useState } from 'react';
import { Eye, EyeOff, Shuffle } from 'lucide-react';
import zxcvbn from 'zxcvbn';
import { supabase, logActivity } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { PasswordGenerator } from './PasswordGenerator';
import { generatePassword, DEFAULT_GENERATOR_OPTIONS } from '../lib/passwordGenerator';
import {
  CREDENTIAL_TYPES,
  Credential,
  CredentialFields,
  CredentialType,
  encryptCredentialFields,
} from '../lib/vault';

interface CredentialFormProps {
  credential?: Credential | null;
  /** Existing category names, offered as suggestions. */
  categories?: string[];
  onSuccess: () => void;
}

const inputClass =
  'w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-white/40 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all text-sm';
const labelClass = 'text-xs font-medium text-white/70 block mb-1.5';

const scoreColor = (score: number) =>
  score <= 1 ? 'bg-red-500' : score === 2 ? 'bg-yellow-500' : score === 3 ? 'bg-blue-500' : 'bg-green-500';

function SecretInput({ id, value, onChange, placeholder }: { id: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${inputClass} pr-10 font-mono`}
        placeholder={placeholder}
        autoComplete="new-password"
      />
      <button
        type="button"
        onClick={() => setVisible(!visible)}
        aria-label={visible ? 'Hide' : 'Show'}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white bg-transparent border-none cursor-pointer"
      >
        {visible ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}

export function CredentialForm({ credential, categories = [], onSuccess }: CredentialFormProps) {
  const { user, vaultKey } = useAuth();
  const [type, setType] = useState<CredentialType>(credential?.type ?? 'password');
  const [category, setCategory] = useState(credential?.category ?? '');
  const [fields, setFields] = useState<CredentialFields>({
    title: credential?.title ?? '',
    username: credential?.username ?? '',
    password: credential?.password ?? '',
    apiKey: credential?.apiKey ?? '',
    secretKey: credential?.secretKey ?? '',
    phone: credential?.phone ?? '',
    url: credential?.url ?? '',
    notes: credential?.notes ?? '',
    totpSecret: credential?.totpSecret ?? '',
  });
  const [showGenerator, setShowGenerator] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const set = (key: keyof CredentialFields) => (value: string) => setFields((f) => ({ ...f, [key]: value }));
  const passwordScore = fields.password ? zxcvbn(fields.password.slice(0, 100)).score : 0;

  const isKeyType = type === 'api_key' || type === 'key';
  const showPassword = type === 'password' || !!fields.password;
  const showKeys = isKeyType || !!fields.apiKey || !!fields.secretKey;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!user) return setError('You are signed out. Please sign in again.');
    if (!vaultKey) return setError('Your vault locked. Unlock it and try again.');

    setIsLoading(true);
    try {
      const payload = {
        ...(await encryptCredentialFields({ ...fields, title: fields.title.trim() }, vaultKey)),
        credential_type: type,
        category: category.trim() || null,
        updated_at: new Date().toISOString(),
      };

      if (credential?.id) {
        const { error: updateError } = await supabase.from('credentials').update(payload).eq('id', credential.id);
        if (updateError) throw updateError;
        await logActivity('Updated Password', 'credential', credential.id);
      } else {
        const { data, error: insertError } = await supabase
          .from('credentials')
          .insert({ ...payload, owner_id: user.id })
          .select('id')
          .single();
        if (insertError) throw insertError;
        await logActivity('Added Password', 'credential', data.id);
      }
      onSuccess();
    } catch (err) {
      setError((err as Error).message || 'Could not save. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error && (
        <div className="p-4 rounded-xl border border-red-500/30 bg-red-500/10 text-red-200 text-sm" role="alert">{error}</div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div>
          <label htmlFor="cf-type" className={labelClass}>Type</label>
          <select id="cf-type" value={type} onChange={(e) => setType(e.target.value as CredentialType)} className={`${inputClass} appearance-none`}>
            {CREDENTIAL_TYPES.map((t) => <option key={t.value} value={t.value} className="bg-[#111]">{t.label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="cf-category" className={labelClass}>Category</label>
          <input id="cf-category" list="cf-categories" value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass} placeholder="e.g. Work, Social" maxLength={80} />
          <datalist id="cf-categories">
            {categories.map((c) => <option key={c} value={c} />)}
          </datalist>
        </div>
      </div>

      <div>
        <label htmlFor="cf-title" className={labelClass}>Title</label>
        <input id="cf-title" required value={fields.title} onChange={(e) => set('title')(e.target.value)} className={inputClass} placeholder="e.g. Netflix, GitHub" maxLength={200} />
      </div>

      {type !== 'secure_note' && (
        <div>
          <label htmlFor="cf-username" className={labelClass}>{isKeyType ? 'Client ID / Username' : 'Username / Email'}</label>
          <input id="cf-username" value={fields.username} onChange={(e) => set('username')(e.target.value)} className={inputClass} placeholder="user@example.com" autoComplete="off" />
        </div>
      )}

      {showPassword && (
        <div>
          <div className="flex justify-between items-center mb-1.5">
            <label htmlFor="cf-password" className="text-xs font-medium text-white/70">Password</label>
            <button
              type="button"
              onClick={() => {
                if (!showGenerator) set('password')(generatePassword(DEFAULT_GENERATOR_OPTIONS));
                setShowGenerator(!showGenerator);
              }}
              className="text-[10px] text-indigo-400 hover:text-indigo-300 flex items-center gap-1 uppercase tracking-widest bg-transparent border-none cursor-pointer"
            >
              <Shuffle size={10} /> {showGenerator ? 'Hide generator' : 'Generate'}
            </button>
          </div>
          <SecretInput id="cf-password" value={fields.password} onChange={set('password')} placeholder="••••••••" />
          {fields.password && (
            <div className="flex gap-1 mt-2" aria-label={`Strength ${passwordScore} of 4`}>
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className={`h-1 flex-1 rounded-full ${passwordScore >= i ? scoreColor(passwordScore) : 'bg-white/10'}`} />
              ))}
            </div>
          )}
          {showGenerator && <PasswordGenerator onGenerate={set('password')} />}
        </div>
      )}

      {showKeys && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label htmlFor="cf-apikey" className={labelClass}>API Key</label>
            <SecretInput id="cf-apikey" value={fields.apiKey} onChange={set('apiKey')} />
          </div>
          <div>
            <label htmlFor="cf-secret" className={labelClass}>Secret Key</label>
            <SecretInput id="cf-secret" value={fields.secretKey} onChange={set('secretKey')} />
          </div>
        </div>
      )}

      {type !== 'secure_note' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label htmlFor="cf-totp" className={labelClass}>Authenticator (TOTP) Secret</label>
            <input id="cf-totp" value={fields.totpSecret} onChange={(e) => set('totpSecret')(e.target.value)} className={`${inputClass} font-mono`} placeholder="Optional, e.g. JBSWY3DPEHPK3PXP" autoComplete="off" />
          </div>
          <div>
            <label htmlFor="cf-phone" className={labelClass}>Recovery / 2FA Phone</label>
            <input id="cf-phone" type="tel" value={fields.phone} onChange={(e) => set('phone')(e.target.value)} className={inputClass} placeholder="Optional" />
          </div>
        </div>
      )}

      {type !== 'secure_note' && (
        <div>
          <label htmlFor="cf-url" className={labelClass}>Website URL</label>
          <input id="cf-url" value={fields.url} onChange={(e) => set('url')(e.target.value)} className={inputClass} placeholder="https://..." inputMode="url" />
        </div>
      )}

      <div>
        <label htmlFor="cf-notes" className={labelClass}>{type === 'secure_note' ? 'Note' : 'Notes'}</label>
        <textarea
          id="cf-notes"
          required={type === 'secure_note'}
          value={fields.notes}
          onChange={(e) => set('notes')(e.target.value)}
          className={`${inputClass} resize-y ${type === 'secure_note' ? 'h-48' : 'h-24'}`}
          placeholder="Any additional details..."
        />
      </div>

      <button disabled={isLoading} type="submit" className="w-full py-3.5 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-600 hover:to-purple-600 text-white font-medium text-sm transition-all shadow-lg shadow-indigo-500/25 disabled:opacity-50 border-none cursor-pointer">
        {isLoading ? 'Encrypting & saving...' : credential ? 'Save Changes' : 'Save Credential'}
      </button>
    </form>
  );
}
