import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  title: React.ReactNode;
  /** One short line under the title. */
  description?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
  tone?: 'default' | 'danger';
}

const widths = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-2xl' };

/**
 * Native <dialog> opened with showModal(): built-in focus trapping, Escape to
 * close, and an inert page behind it. Closes on backdrop click too.
 */
export function Modal({ title, description, onClose, children, size = 'md', tone = 'default' }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  useLayoutEffect(() => { onCloseRef.current = onClose; });

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    const handleCancel = (e: Event) => { e.preventDefault(); onCloseRef.current(); };
    dialog.addEventListener('cancel', handleCancel);
    return () => {
      dialog.removeEventListener('cancel', handleCancel);
      if (dialog.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="vg-modal-title"
      onMouseDown={(e) => e.target === ref.current && onClose()}
      className={`vg-dialog m-auto w-[calc(100%-2rem)] ${widths[size]} max-h-[90vh] overflow-y-auto rounded-2xl border ${tone === 'danger' ? 'border-red-400/25' : 'border-white/10'} bg-ink-800 p-0 text-slate-100 shadow-2xl shadow-black/50 backdrop:bg-ink-950/70 backdrop:backdrop-blur-sm`}
    >
      <div className="p-6 sm:p-7">
        <div className="mb-6 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id="vg-modal-title" className={`m-0 text-xl font-bold tracking-tight ${tone === 'danger' ? 'text-red-300' : 'text-white'}`}>{title}</h2>
            {description && <p className="m-0 mt-1.5 text-sm text-slate-400">{description}</p>}
          </div>
          <button onClick={onClose} aria-label="Close" className="-mr-2 -mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-white/[0.08] hover:text-white cursor-pointer">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
