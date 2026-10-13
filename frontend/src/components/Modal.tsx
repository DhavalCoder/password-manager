import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface ModalProps {
  title: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
  tone?: 'default' | 'danger';
}

const widths = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-2xl' };

/**
 * Accessible modal dialog: closes on Escape or backdrop click. Rendered into
 * document.body so page stacking contexts (e.g. the mobile nav bar) can't cover it.
 */
export function Modal({ title, onClose, children, size = 'md', tone = 'default' }: ModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`w-full ${widths[size]} bg-[#0c0c10]/95 border ${tone === 'danger' ? 'border-red-500/30' : 'border-white/10'} rounded-3xl p-6 md:p-8 relative max-h-[90vh] overflow-y-auto shadow-2xl`}
      >
        <button onClick={onClose} aria-label="Close" className="absolute top-5 right-5 text-white/40 hover:text-white cursor-pointer bg-transparent border-none">
          <X size={20} />
        </button>
        <h2 className={`font-serif text-2xl pr-8 border-b border-white/10 pb-4 mb-6 ${tone === 'danger' ? 'text-red-400' : 'text-white'}`}>{title}</h2>
        {children}
      </div>
    </div>,
    document.body,
  );
}
