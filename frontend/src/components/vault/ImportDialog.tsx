import { useMemo, useRef, useState } from 'react';
import { Upload, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { logActivity } from '../../lib/supabase';
import {
  MAPPING_FIELDS,
  MAPPING_LABELS,
  MappingField,
  PreparedImport,
  classifyRow,
  prepareImport,
  runImport,
} from '../../lib/importer';
import { Modal } from '../Modal';

const selectClass = 'w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-indigo-500 appearance-none';
const buttonBase = 'px-5 py-3 rounded-xl text-white font-display text-xs uppercase tracking-widest transition-colors cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed';

/** Pick a file → review the column mapping → encrypt and upload. */
export function ImportDialog({ onClose, onImported }: { onClose: () => void; onImported: () => void }) {
  const { user, vaultKey } = useAuth();
  const fileInput = useRef<HTMLInputElement>(null);
  const [prepared, setPrepared] = useState<PreparedImport | null>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  const chooseFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setStatus('Reading file and matching columns...');
    try {
      setPrepared(await prepareImport(file));
      setStatus('');
    } catch (err) {
      setStatus('');
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const setField = (field: MappingField, header: string) =>
    setPrepared((p) => (p ? { ...p, mapping: { ...p.mapping, [field]: header } } : p));

  const typeCounts = useMemo(() => {
    if (!prepared) return {};
    const { mapping, rows } = prepared;
    const pick = (row: Record<string, string>, f: MappingField) => (mapping[f] ? row[mapping[f]] ?? '' : '');
    const counts: Record<string, number> = {};
    for (const row of rows) {
      const type = classifyRow(pick(row, 'typeColumn'), {
        password: pick(row, 'passwordColumn'),
        apiKey: pick(row, 'apiKeyColumn'),
        secretKey: pick(row, 'secretKeyColumn'),
        username: pick(row, 'usernameColumn'),
        notes: pick(row, 'notesColumn') || pick(row, 'descriptionColumn'),
      });
      counts[type] = (counts[type] || 0) + 1;
    }
    return counts;
  }, [prepared]);

  const hasSecretColumn = !!prepared && ['passwordColumn', 'apiKeyColumn', 'secretKeyColumn', 'notesColumn', 'totpColumn']
    .some((f) => prepared.mapping[f as MappingField]);

  const submit = async () => {
    if (!prepared || !user || !vaultKey) return;
    setBusy(true);
    try {
      const result = await runImport(prepared, user, vaultKey, setStatus);
      logActivity('Imported Vault', 'vault', undefined, { imported: result.imported, failed: result.failed });
      if (result.failed) {
        toast.error(`Imported ${result.imported} items; ${result.failed} failed. Check your connection and import the file again.`, { duration: 8000 });
      } else {
        toast.success(`Imported ${result.imported} items into ${result.categories} categor${result.categories === 1 ? 'y' : 'ies'}${result.clients ? ` and ${result.clients} client${result.clients === 1 ? '' : 's'}` : ''}.`);
      }
      onImported();
    } catch (err) {
      toast.error((err as Error).message || 'Import failed');
      setBusy(false);
      setStatus('');
    }
  };

  return (
    <Modal title="Import Vault" onClose={busy ? () => undefined : onClose} size="lg">
      <input ref={fileInput} type="file" accept=".csv,.tsv,.txt,.json,.xlsx,.xls" className="hidden" onChange={(e) => chooseFile(e.target.files?.[0])} />

      {!prepared ? (
        <div className="text-center py-6">
          <p className="text-white/60 text-sm mb-6 max-w-md mx-auto">
            Import from a CSV, Excel, or JSON export (Chrome, Bitwarden, LastPass, 1Password CSV, or your own sheet).
            Only column <em>names</em> are sent to the AI to match fields. Every value is encrypted on this device first.
          </p>
          <button onClick={() => fileInput.current?.click()} disabled={busy} className={`${buttonBase} bg-indigo-500 hover:bg-indigo-600 inline-flex items-center gap-2`}>
            <Upload size={14} /> {busy ? 'Reading...' : 'Choose File'}
          </button>
          {status && <p className="text-white/50 text-sm mt-4">{status}</p>}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mb-5 text-sm">
            <span className="text-white font-mono truncate max-w-full">{prepared.fileName}</span>
            <span className="text-white/50">{prepared.rows.length} records</span>
            <span className={`flex items-center gap-1 ${prepared.aiUsed ? 'text-indigo-300' : 'text-white/40'}`}>
              <Sparkles size={12} /> {prepared.aiUsed ? 'AI-assisted matching' : 'AI unavailable, matched by column name'}
            </span>
          </div>

          <p className="text-white/50 text-xs mb-3">Check how your columns were matched. Change anything that looks wrong.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 mb-5">
            {MAPPING_FIELDS.map((field) => (
              <label key={field} className="block">
                <span className="text-white/60 text-xs block mb-1">{MAPPING_LABELS[field]}</span>
                <select value={prepared.mapping[field]} onChange={(e) => setField(field, e.target.value)} className={selectClass}>
                  <option value="" className="bg-[#111]">(not imported)</option>
                  {prepared.headers.map((h) => <option key={h} value={h} className="bg-[#111]">{h}</option>)}
                </select>
              </label>
            ))}
          </div>

          <div className="flex flex-wrap gap-2 mb-6 text-xs">
            {Object.entries(typeCounts).map(([type, count]) => (
              <span key={type} className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-white/70">{count} × {type.replace('_', ' ')}</span>
            ))}
          </div>

          {!hasSecretColumn && <p className="text-amber-300/80 text-sm mb-4">No password, key, or notes column is selected, so nothing secret will be imported.</p>}
          {status && <p className="text-white/60 text-sm mb-4">{status}</p>}

          <div className="flex gap-3 justify-end">
            <button onClick={() => setPrepared(null)} disabled={busy} className={`${buttonBase} bg-white/5 hover:bg-white/10`}>Choose another file</button>
            <button onClick={submit} disabled={busy || !vaultKey} className={`${buttonBase} bg-indigo-500 hover:bg-indigo-600`}>
              {busy ? 'Importing...' : `Encrypt & import ${prepared.rows.length}`}
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
