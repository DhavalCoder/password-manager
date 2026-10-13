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
      <span className="text-white/30 text-[10px] uppercase tracking-widest block mb-1">{label}</span>
      <div className="flex items-center gap-2 min-w-0">
        <button type="button" onClick={toggle} title={revealed ? 'Hide' : 'Click to reveal'} className="text-white/80 font-mono tracking-wider truncate text-left bg-transparent border-none p-0 cursor-pointer hover:text-indigo-300 min-w-0">
          {revealed ? value : '••••••••••••'}
        </button>
        <button type="button" onClick={toggle} aria-label={revealed ? `Hide ${label}` : `Reveal ${label}`} className="text-white/30 hover:text-white cursor-pointer bg-transparent border-none shrink-0">
          {revealed ? <EyeOff size={13} /> : <Eye size={13} />}
        </button>
        <button type="button" onClick={() => copySecret(value, label)} aria-label={`Copy ${label}`} className="text-white/30 hover:text-white cursor-pointer bg-transparent border-none shrink-0">
          <Copy size={13} />
        </button>
      </div>
    </div>
  );
}

const iconButton = 'text-white/50 hover:text-white cursor-pointer transition-colors bg-transparent border-none flex items-center justify-center p-1.5 rounded-lg hover:bg-white/10';

export function CredentialCard(props: CredentialCardProps) {
  const { credential: c } = props;
  const typeLabel = CREDENTIAL_TYPES.find((t) => t.value === c.type)?.label ?? 'Password';
  const href = c.url ? safeHref(c.url) : undefined;

  return (
    <article className="group flex flex-col justify-between relative p-5 border border-white/15 bg-white/[0.07] backdrop-blur-xl hover:bg-white/[0.12] transition-colors min-h-[200px] rounded-3xl shadow-xl">
      <div>
        <div className="flex justify-between items-start gap-3 mb-5">
          <div className="min-w-0">
            <span className="text-white/40 font-display text-[10px] uppercase tracking-[0.2em] block mb-2 truncate">
              <span className="text-indigo-400">{props.label || 'Uncategorized'}</span> <span className="opacity-50 mx-1">•</span> {typeLabel}
            </span>
            <h3 title={c.title} className="font-serif text-2xl font-bold text-white tracking-tight [overflow-wrap:anywhere]">{c.title}</h3>
          </div>
          {!c.deletedAt && !props.readOnly && (
            <button onClick={props.onToggleFavorite} aria-label={c.isFavorite ? 'Remove from favorites' : 'Add to favorites'} className="text-white/30 hover:text-yellow-400 transition-colors cursor-pointer bg-transparent border-none shrink-0">
              <Star size={20} className={c.isFavorite ? 'fill-yellow-400 text-yellow-400' : ''} />
            </button>
          )}
        </div>

        {c.decryptError ? (
          <p className="flex items-center gap-2 text-amber-300/80 text-sm"><AlertTriangle size={14} /> This record couldn't be decrypted with your current key.</p>
        ) : (
          <div className="space-y-4">
            {c.username && (
              <div>
                <span className="text-white/30 text-[10px] uppercase tracking-widest block mb-1">Username</span>
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-white/80 font-mono truncate">{c.username}</span>
                  <button onClick={() => copySecret(c.username, 'Username')} aria-label="Copy username" className="text-white/30 hover:text-white cursor-pointer bg-transparent border-none shrink-0"><Copy size={13} /></button>
                </div>
              </div>
            )}
            {c.password && <SecretRow label="Password" value={c.password} credentialId={c.id} />}
            {c.apiKey && <SecretRow label="API Key" value={c.apiKey} credentialId={c.id} />}
            {c.secretKey && <SecretRow label="Secret Key" value={c.secretKey} credentialId={c.id} />}
            {c.totpSecret && (
              <div className="py-2 px-4 bg-indigo-500/5 rounded-xl border border-indigo-500/10">
                <span className="text-indigo-400/60 text-[10px] uppercase tracking-widest block mb-1 font-display">Authenticator Code</span>
                <TotpDisplay secret={c.totpSecret} onCopy={(code) => copySecret(code, 'Authenticator code')} />
              </div>
            )}
            {c.phone && (
              <div>
                <span className="text-white/30 text-[10px] uppercase tracking-widest block mb-1">Phone</span>
                <span className="text-white/70 font-mono text-sm">{c.phone}</span>
              </div>
            )}
            {c.url && (
              <div>
                <span className="text-white/30 text-[10px] uppercase tracking-widest block mb-1">URL</span>
                {href ? (
                  <a href={href} target="_blank" rel="noopener noreferrer" className="text-indigo-400/80 hover:text-indigo-300 hover:underline font-mono text-sm flex items-center gap-1 min-w-0">
                    <span className="truncate">{c.url}</span> <ExternalLink size={11} className="shrink-0" />
                  </a>
                ) : (
                  <span className="text-white/60 font-mono text-sm break-all">{c.url}</span>
                )}
              </div>
            )}
            {c.notes && (
              <div>
                <span className="text-white/30 text-[10px] uppercase tracking-widest block mb-1">Notes</span>
                <p className="text-white/60 text-xs whitespace-pre-wrap break-words line-clamp-6 m-0">{c.notes}</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Always visible on touch screens; revealed on hover/focus on desktop. */}
      <div className="mt-6 pt-3 border-t border-white/10 flex justify-end gap-1 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity">
        {props.readOnly ? props.actions : c.deletedAt ? (
          <>
            <button onClick={props.onRestore} className={`${iconButton} gap-1 text-[10px] uppercase tracking-widest font-display`}><Undo2 size={14} /> Restore</button>
            <button onClick={props.onErase} aria-label="Delete forever" title="Delete forever" className={`${iconButton} hover:text-red-400`}><Trash2 size={16} /></button>
          </>
        ) : (
          <>
            {!c.decryptError && props.onShare && <button onClick={props.onShare} aria-label="Share" title="Share" className={`${iconButton} hover:text-cyan-400`}><Share2 size={16} /></button>}
            {!c.decryptError && <button onClick={props.onHistory} aria-label="Version history" title="Version history" className={`${iconButton} hover:text-amber-300`}><History size={16} /></button>}
            {!c.decryptError && <button onClick={props.onEdit} aria-label="Edit" title="Edit" className={iconButton}><Edit3 size={16} /></button>}
            <button onClick={props.onTrash} aria-label="Move to trash" title="Move to trash" className={`${iconButton} hover:text-red-400`}><Trash2 size={16} /></button>
          </>
        )}
      </div>
    </article>
  );
}
