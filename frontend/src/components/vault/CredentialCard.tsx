import { ReactNode, useState } from 'react';
import { Copy, Edit3, ExternalLink, Eye, EyeOff, History, Share2, Star, Trash2, Undo2, AlertTriangle } from 'lucide-react';
import { CREDENTIAL_TYPES, Credential } from '../../lib/vault';
import { copySecret } from '../../lib/clipboard';
import { logActivity } from '../../lib/supabase';
import { safeHref } from '../../lib/url';
import { TotpDisplay } from './TotpDisplay';

interface CardActions {
  onEdit: () => void;
  /** Omitted for items that can't be shared (team items). */
  onShare?: () => void;
  onHistory: () => void;
  onToggleFavorite: () => void;
  onTrash: () => void;
  onRestore: () => void;
  onErase: () => void;
}

type CredentialCardProps = {
  credential: Credential;
  /** Small label above the title, e.g. "Work · Acme Corp" or "From alice@...". */
  label?: string;
} & (
  | (CardActions & { readOnly?: false })
  /** Read-only view (e.g. Inbox): custom label + custom action buttons. */
  | ({ readOnly: true; actions: ReactNode } & Partial<CardActions>)
);

function SecretRow({ label, value, credentialId }: { label: string; value: string; credentialId: string }) {
  const [revealed, setRevealed] = useState(false);
  const toggle = () => {
    if (!revealed) logActivity('Revealed Secret', 'credential', credentialId, { field: label });
    setRevealed(!revealed);
  };
  return (
    <div>
      <span className="text-slate-400 text-xs font-medium block mb-1">{label}</span>
      <div className="flex items-center gap-2 min-w-0">
        <button type="button" onClick={toggle} title={revealed ? 'Hide' : 'Click to reveal'} className="text-slate-200 font-mono tracking-wider truncate text-left bg-transparent border-none p-0 cursor-pointer hover:text-secure-300 min-w-0">
          {revealed ? value : '••••••••••••'}
        </button>
        <button type="button" onClick={toggle} aria-label={revealed ? `Hide ${label}` : `Reveal ${label}`} className="text-slate-400 hover:text-white cursor-pointer bg-transparent border-none shrink-0">
          {revealed ? <EyeOff size={13} /> : <Eye size={13} />}
        </button>
        <button type="button" onClick={() => copySecret(value, label)} aria-label={`Copy ${label}`} className="text-slate-400 hover:text-white cursor-pointer bg-transparent border-none shrink-0">
          <Copy size={13} />
        </button>
      </div>
    </div>
  );
}

// 40px+ hit area on touch screens (UI UX Pro Max: touch targets).
const iconButton = 'flex h-10 min-w-10 items-center justify-center rounded-lg px-2 text-slate-400 transition-colors duration-150 hover:bg-white/[0.08] hover:text-white cursor-pointer';

export function CredentialCard(props: CredentialCardProps) {
  const { credential: c } = props;
  const typeLabel = CREDENTIAL_TYPES.find((t) => t.value === c.type)?.label ?? 'Password';
  const href = c.url ? safeHref(c.url) : undefined;

  return (
    <article className="group relative flex flex-col justify-between rounded-2xl md:min-h-[200px] border border-white/[0.08] bg-ink-750/70 p-5 transition-colors duration-200 hover:border-white/15">
      <div>
        <div className="flex justify-between items-start gap-3 mb-5">
          <div className="min-w-0">
            <span className="text-slate-400 text-xs font-medium block mb-2 truncate">
              <span className="text-secure-300">{props.label || 'Uncategorized'}</span> <span className="mx-1 text-slate-500" aria-hidden="true">·</span> {typeLabel}
            </span>
            <h3 title={c.title} className="m-0 text-lg font-semibold text-white [overflow-wrap:anywhere]">{c.title}</h3>
          </div>
          {!c.deletedAt && !props.readOnly && (
            <button onClick={props.onToggleFavorite} aria-label={c.isFavorite ? 'Remove from favorites' : 'Add to favorites'} className="-mr-2 -mt-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-amber-300 cursor-pointer">
              <Star size={18} className={c.isFavorite ? 'fill-amber-300 text-amber-300' : ''} />
            </button>
          )}
        </div>

        {c.decryptError ? (
          <p className="flex items-center gap-2 text-amber-300/80 text-sm"><AlertTriangle size={14} /> This record couldn't be decrypted with your current key.</p>
        ) : (
          <div className="space-y-4">
            {c.username && (
              <div>
                <span className="text-slate-400 text-xs font-medium block mb-1">Username</span>
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-slate-200 font-mono truncate">{c.username}</span>
                  <button onClick={() => copySecret(c.username, 'Username')} aria-label="Copy username" className="text-slate-400 hover:text-white cursor-pointer bg-transparent border-none shrink-0"><Copy size={13} /></button>
                </div>
              </div>
            )}
            {c.password && <SecretRow label="Password" value={c.password} credentialId={c.id} />}
            {c.apiKey && <SecretRow label="API Key" value={c.apiKey} credentialId={c.id} />}
            {c.secretKey && <SecretRow label="Secret Key" value={c.secretKey} credentialId={c.id} />}
            {c.totpSecret && (
              <div className="rounded-xl border border-secure-400/15 bg-secure-400/[0.05] px-4 py-2.5">
                <span className="mb-1 block text-xs font-medium text-secure-300">Authenticator code</span>
                <TotpDisplay secret={c.totpSecret} onCopy={(code) => copySecret(code, 'Authenticator code')} />
              </div>
            )}
            {c.phone && (
              <div>
                <span className="text-slate-400 text-xs font-medium block mb-1">Phone</span>
                <span className="text-slate-300 font-mono text-sm">{c.phone}</span>
              </div>
            )}
            {c.url && (
              <div>
                <span className="text-slate-400 text-xs font-medium block mb-1">URL</span>
                {href ? (
                  <a href={href} target="_blank" rel="noopener noreferrer" className="flex min-w-0 items-center gap-1 font-mono text-sm text-trust-300 hover:text-trust-200 hover:underline">
                    <span className="truncate">{c.url}</span> <ExternalLink size={11} className="shrink-0" />
                  </a>
                ) : (
                  <span className="text-slate-300 font-mono text-sm break-all">{c.url}</span>
                )}
              </div>
            )}
            {c.notes && (
              <div>
                <span className="text-slate-400 text-xs font-medium block mb-1">Notes</span>
                <p className="text-slate-300 text-xs whitespace-pre-wrap break-words line-clamp-6 m-0">{c.notes}</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Always visible on touch screens; revealed on hover/focus on desktop. */}
      <div className="mt-5 flex justify-end gap-0.5 border-t border-white/[0.06] pt-3 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity">
        {props.readOnly ? props.actions : c.deletedAt ? (
          <>
            <button onClick={props.onRestore} className={`${iconButton} gap-1 text-xs font-medium`}><Undo2 size={14} /> Restore</button>
            <button onClick={props.onErase} aria-label="Delete forever" title="Delete forever" className={`${iconButton} hover:text-red-400`}><Trash2 size={16} /></button>
          </>
        ) : (
          <>
            {!c.decryptError && props.onShare && <button onClick={props.onShare} aria-label="Share" title="Share" className={`${iconButton} hover:text-trust-400`}><Share2 size={16} /></button>}
            {!c.decryptError && <button onClick={props.onHistory} aria-label="Version history" title="Version history" className={`${iconButton} hover:text-amber-300`}><History size={16} /></button>}
            {!c.decryptError && <button onClick={props.onEdit} aria-label="Edit" title="Edit" className={iconButton}><Edit3 size={16} /></button>}
            <button onClick={props.onTrash} aria-label="Move to trash" title="Move to trash" className={`${iconButton} hover:text-red-400`}><Trash2 size={16} /></button>
          </>
        )}
      </div>
    </article>
  );
}
