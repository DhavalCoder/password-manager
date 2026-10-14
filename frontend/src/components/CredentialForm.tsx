import React, { useState } from 'react';
import { Eye, EyeOff, ScanSearch, Shuffle } from 'lucide-react';
import { usePasswordScore } from '../lib/strength';
import { belongsInApiKeyField, describeKey, identifyKey } from '../lib/keyFormats';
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
import { NamedItem, TaxonomyTable, ensureNamed } from '../lib/taxonomy';
import { inputBase } from './ui';

interface CredentialFormProps {
  credential?: Credential | null;
  categories?: NamedItem[];
  clients?: NamedItem[];
  /** Save into a team vault with that team's key (no personal category/client). */
  team?: { id: string; key: CryptoKey };
  /** Preselected client / category for a new item (e.g. "New item" inside a folder). */
  defaults?: { categoryId?: string; clientId?: string };
  onSuccess: () => void;
}

const NEW_OPTION = '__new__';

/** "Detected: Razorpay Key ID (live)" under a secret field (format check runs on this device only). */
function KeyHint({ value, action }: { value: string; action?: { label: string; run: () => void } }) {
  const match = identifyKey(value);
  if (!match) return null;
  return (
    <p className="m-0 mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400" role="status">
      <ScanSearch size={13} className="text-secure-300" aria-hidden="true" />
      Detected: <span className="font-medium text-slate-200">{describeKey(match)}</span>
      {!match.secret && <span className="text-slate-500">· public identifier</span>}
      {action && (
        <button type="button" onClick={action.run} className="rounded px-1 font-medium text-secure-300 hover:bg-secure-400/10 cursor-pointer">{action.label}</button>
      )}
    </p>
  );
}

/** Select for an encrypted category/client, with an inline "+ New…" option. */
function TaxonomySelect({ id, label, items, value, onChange, newName, onNewName }: {
  id: string; label: string; items: NamedItem[]; value: string; onChange: (v: string) => void; newName: string; onNewName: (v: string) => void;
}) {
  return (
    <div>
      <label htmlFor={id} className={labelClass}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={`${inputClass} appearance-none`}>
        <option value="" className="bg-ink-800">None</option>
        {items.map((c) => <option key={c.id} value={c.id} className="bg-ink-800">{c.name}</option>)}
        <option value={NEW_OPTION} className="bg-ink-800">+ New {label.toLowerCase()}...</option>
      </select>
      {value === NEW_OPTION && (
        <input autoFocus value={newName} onChange={(e) => onNewName(e.target.value)} maxLength={80} className={`${inputClass} mt-2`} placeholder={`New ${label.toLowerCase()} name`} aria-label={`New ${label.toLowerCase()} name`} />
      )}
    </div>
  );
}

const inputClass = inputBase;
const labelClass = 'block mb-1.5 text-sm font-medium text-slate-200';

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
        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white bg-transparent border-none cursor-pointer"
      >
        {visible ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}

export function CredentialForm({ credential, categories = [], clients = [], team, defaults, onSuccess }: CredentialFormProps) {
  const { user, vaultKey: personalKey } = useAuth();
  const vaultKey = team ? team.key : personalKey;
  const [type, setType] = useState<CredentialType>(credential?.type ?? 'password');
  const [categoryId, setCategoryId] = useState(credential ? credential.categoryId ?? '' : defaults?.categoryId ?? '');
  const [clientId, setClientId] = useState(credential ? credential.clientId ?? '' : defaults?.clientId ?? '');
  const [newCategory, setNewCategory] = useState('');
  const [newClient, setNewClient] = useState('');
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

  // Typing a key in a recognized format fills an empty title / website (never overwrites).
  const set = (key: keyof CredentialFields) => (value: string) => setFields((f) => {
    const next = { ...f, [key]: value };
    if (key === 'password' || key === 'apiKey' || key === 'secretKey') {
      const match = identifyKey(value);
      if (match && match.service !== 'Private key') {
        if (!f.title.trim()) next.title = `${match.service} ${match.kind}${match.mode ? ` (${match.mode})` : ''}`;
        if (!f.url.trim() && match.url) next.url = match.url;
      }
    }
    return next;
  });
  /** Moves a key pasted into the password box to the field (and item type) it belongs in. */
  const moveKeyFromPassword = () => {
    const match = identifyKey(fields.password);
    if (!match) return;
    const asApi = belongsInApiKeyField(match);
    setFields((f) => ({ ...f, password: '', ...(asApi ? { apiKey: f.apiKey || f.password } : { secretKey: f.secretKey || f.password }) }));
    setType(asApi ? 'api_key' : 'key');
  };
  const passwordScore = usePasswordScore(fields.password);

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
      // Resolve "+ New..." selections into real (encrypted) records first.
      const resolve = async (table: TaxonomyTable, value: string, name: string, cache: NamedItem[]) => {
        if (team || !personalKey) return null;
        if (value !== NEW_OPTION) return value || null;
        if (!name.trim()) throw new Error(`Enter a name for the new ${table === 'clients' ? 'client' : 'category'}.`);
        return ensureNamed(table, user.id, personalKey, name, [...cache]);
      };
      const payload = {
        ...(await encryptCredentialFields({ ...fields, title: fields.title.trim() }, vaultKey)),
        credential_type: type,
        category_id: await resolve('categories', categoryId, newCategory, categories),
        client_id: await resolve('clients', clientId, newClient, clients),
        // Legacy plaintext column; never written any more.
        category: null,
        updated_at: new Date().toISOString(),
      };

      if (credential?.id) {
        const { error: updateError } = await supabase.from('credentials').update(payload).eq('id', credential.id);
        if (updateError) throw updateError;
        await logActivity('Updated Password', 'credential', credential.id);
      } else {
        const { data, error: insertError } = await supabase
          .from('credentials')
          .insert({ ...payload, owner_id: user.id, vault_id: team?.id ?? null })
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
            {CREDENTIAL_TYPES.map((t) => <option key={t.value} value={t.value} className="bg-ink-800">{t.label}</option>)}
          </select>
        </div>
        {!team && (
          <TaxonomySelect id="cf-category" label="Category" items={categories} value={categoryId} onChange={setCategoryId} newName={newCategory} onNewName={setNewCategory} />
        )}
      </div>

      {!team && (
        <TaxonomySelect id="cf-client" label="Client" items={clients} value={clientId} onChange={setClientId} newName={newClient} onNewName={setNewClient} />
      )}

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
            <label htmlFor="cf-password" className="text-sm font-medium text-slate-200">Password</label>
            <button
              type="button"
              onClick={() => {
                if (!showGenerator) set('password')(generatePassword(DEFAULT_GENERATOR_OPTIONS));
                setShowGenerator(!showGenerator);
              }}
              className="flex items-center gap-1.5 rounded-md px-1.5 py-1 text-sm font-medium text-secure-300 hover:bg-secure-400/10 cursor-pointer"
            >
              <Shuffle size={14} aria-hidden="true" /> {showGenerator ? 'Hide generator' : 'Generate'}
            </button>
          </div>
          <SecretInput id="cf-password" value={fields.password} onChange={set('password')} placeholder="••••••••" />
          <KeyHint value={fields.password} action={{ label: 'Move to key field', run: moveKeyFromPassword }} />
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
            <KeyHint value={fields.apiKey} />
          </div>
          <div>
            <label htmlFor="cf-secret" className={labelClass}>Secret Key</label>
            <SecretInput id="cf-secret" value={fields.secretKey} onChange={set('secretKey')} />
            <KeyHint value={fields.secretKey} />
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

      <button disabled={isLoading} type="submit" className="w-full py-3.5 rounded-xl bg-secure-400 hover:bg-secure-300 !text-secure-950 text-white font-medium text-sm transition-all shadow-sm shadow-secure-500/20 disabled:opacity-50 border-none cursor-pointer">
        {isLoading ? 'Encrypting & saving...' : credential ? 'Save Changes' : 'Save Credential'}
      </button>
    </form>
  );
}
