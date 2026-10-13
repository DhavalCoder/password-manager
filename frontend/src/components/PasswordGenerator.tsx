import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  DEFAULT_GENERATOR_OPTIONS,
  GeneratorOptions,
  MAX_LENGTH,
  MIN_LENGTH,
  generatePassword,
} from '../lib/passwordGenerator';

interface PasswordGeneratorProps {
  onGenerate: (password: string) => void;
}

const TOGGLES: { id: keyof Omit<GeneratorOptions, 'length'>; label: string }[] = [
  { id: 'uppercase', label: 'A-Z' },
  { id: 'lowercase', label: 'a-z' },
  { id: 'numbers', label: '0-9' },
  { id: 'symbols', label: '!@#' },
  { id: 'avoidAmbiguous', label: 'No look-alikes' },
];

/** Inline generator panel; calls onGenerate with each new password. */
export function PasswordGenerator({ onGenerate }: PasswordGeneratorProps) {
  const [options, setOptions] = useState<GeneratorOptions>(DEFAULT_GENERATOR_OPTIONS);
  const [error, setError] = useState('');

  const regenerate = (next: GeneratorOptions) => {
    setOptions(next);
    try {
      onGenerate(generatePassword(next));
      setError('');
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="mt-3 p-4 rounded-xl border border-white/10 bg-white/5 space-y-3">
      <div className="flex items-center gap-3">
        <label htmlFor="gen-length" className="text-xs text-slate-300 shrink-0">Length {options.length}</label>
        <input
          id="gen-length"
          type="range"
          min={MIN_LENGTH}
          max={64}
          value={Math.min(options.length, MAX_LENGTH)}
          onChange={(e) => regenerate({ ...options, length: Number(e.target.value) })}
          className="flex-1 accent-secure-400"
        />
        <button
          type="button"
          onClick={() => regenerate(options)}
          className="flex items-center gap-1 text-xs text-secure-300 hover:text-secure-200 bg-transparent border-none cursor-pointer"
        >
          <RefreshCw size={12} /> New
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {TOGGLES.map((t) => (
          <label key={t.id} className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={options[t.id]}
              onChange={() => regenerate({ ...options, [t.id]: !options[t.id] })}
              className="accent-secure-400"
            />
            {t.label}
          </label>
        ))}
      </div>
      {error && <p className="text-red-400 text-xs">{error}</p>}
    </div>
  );
}
