import { useMemo, useRef, useState } from 'react';
import { FileSpreadsheet, Folder, RotateCcw, ShieldCheck, Sparkles, Upload } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { logActivity } from '../../lib/supabase';
import {
  MAPPING_FIELDS,
  MAPPING_LABELS,
  MappingField,
  PreparedImport,
  buildImportRecords,
  prepareImport,
  runImport,
  unmappedHeaders,
} from '../../lib/importer';
import { Modal } from '../Modal';
import { Badge, Button, Notice, Select } from '../ui';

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

  // Exactly what the import will create: types, folders and their categories.
  const preview = useMemo(() => {
    if (!prepared) return null;
    const records = buildImportRecords(prepared);
    const types: Record<string, number> = {};
    const folders = new Map<string, Map<string, number>>();
    for (const r of records) {
      types[r.type] = (types[r.type] || 0) + 1;
      const folder = r.project || 'No client';
      const cats = folders.get(folder) ?? new Map<string, number>();
      cats.set(r.category, (cats.get(r.category) ?? 0) + 1);
      folders.set(folder, cats);
    }
    return { types, folders: [...folders.entries()] };
  }, [prepared]);
  const aiSorted = prepared ? Object.keys(prepared.aiServices).length : 0;

  const extras = prepared ? unmappedHeaders(prepared.headers, prepared.mapping) : [];
  const sheetNames = prepared ? [...new Set(prepared.sheets.filter((s): s is string => !!s))] : [];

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
    <Modal title="Import items" onClose={busy ? () => undefined : onClose} size="lg">
      <input ref={fileInput} type="file" accept=".csv,.tsv,.txt,.json,.xlsx,.xls" className="hidden" onChange={(e) => chooseFile(e.target.files?.[0])} />

      {!prepared ? (
        <>
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            disabled={busy}
            className="group flex w-full flex-col items-center rounded-2xl border border-dashed border-white/15 bg-ink-950/30 px-6 py-10 text-center transition-colors duration-200 hover:border-secure-400/40 hover:bg-secure-400/[0.03] cursor-pointer disabled:cursor-wait"
          >
            <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-secure-400/10 text-secure-300">
              <FileSpreadsheet size={22} aria-hidden="true" data-anim="rise" />
            </span>
            <span className="text-base font-semibold text-white">{busy ? 'Reading file...' : 'Choose a file to import'}</span>
            <span className="mt-1.5 max-w-md text-sm text-slate-400">CSV, Excel or JSON: Chrome, Bitwarden, LastPass, 1Password, or your own sheet.</span>
            <span className="mt-5 inline-flex items-center gap-2 text-xs text-slate-400">
              <ShieldCheck size={14} className="shrink-0 text-secure-300" aria-hidden="true" />
              AI sees column names and unknown platform names only, never usernames, passwords or keys. Every value is encrypted on this device first.
            </span>
          </button>
          {status && <p className="m-0 mt-4 text-center text-sm text-slate-400" role="status">{status}</p>}
        </>
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
            <span className="flex min-w-0 max-w-full items-center gap-2 font-medium text-white"><FileSpreadsheet size={16} className="shrink-0 text-slate-400" aria-hidden="true" /><span className="truncate">{prepared.fileName}</span></span>
            <Badge>{prepared.rows.length} records</Badge>
            <Badge tone={prepared.aiUsed ? 'green' : 'neutral'} icon={Sparkles}>{prepared.aiUsed ? 'AI-assisted matching' : 'Matched by column name'}</Badge>
            {aiSorted > 0 && <Badge tone="green" icon={Sparkles}>AI sorted {aiSorted} unknown platform{aiSorted === 1 ? '' : 's'}</Badge>}
          </div>

          <p className="m-0 mb-3 text-sm text-slate-400">Check how your columns were matched. Change anything that looks wrong.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 mb-5">
            {MAPPING_FIELDS.map((field) => (
              <label key={field} className="block">
                <span className="mb-1.5 block text-sm font-medium text-slate-200">{MAPPING_LABELS[field]}</span>
                <Select value={prepared.mapping[field]} onChange={(e) => setField(field, e.target.value)} className={prepared.mapping[field] ? '' : 'text-slate-500'}>
                  <option value="" className="bg-ink-800">(not imported)</option>
                  {prepared.headers.map((h) => <option key={h} value={h} className="bg-ink-800 text-white">{h}</option>)}
                </Select>
              </label>
            ))}
          </div>

          <div className="flex flex-wrap gap-2 mb-4 text-xs">
            {Object.entries(preview?.types ?? {}).map(([type, count]) => (
              <Badge key={type} tone="blue">{count} × {type.replace('_', ' ')}</Badge>
            ))}
          </div>

          {preview && preview.folders.length > 0 && (
            <div className="mb-5 rounded-xl border border-white/[0.08] bg-ink-950/30 p-3.5">
              <p className="m-0 mb-2.5 text-sm font-medium text-white">Folders this import creates</p>
              <ul className="m-0 max-h-56 list-none space-y-2.5 overflow-y-auto p-0 text-xs">
                {preview.folders.map(([folder, cats]) => (
                  <li key={folder}>
                    <span className="flex items-center gap-1.5 text-sm text-slate-200">
                      <Folder size={14} className="shrink-0 text-secure-300" aria-hidden="true" />{folder}
                    </span>
                    <span className="mt-1 block pl-5 text-slate-400">
                      {[...cats.entries()].sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c} ${n}`).join(' · ')}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {sheetNames.length > 0 && (prepared.sheetsAsClients || sheetNames.length > 1) && (
            <label className="mb-4 flex cursor-pointer items-start gap-3 rounded-xl border border-white/[0.08] bg-ink-950/30 p-3.5 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-secure-400"
                checked={prepared.sheetsAsClients}
                disabled={!!prepared.mapping.projectColumn}
                onChange={(e) => setPrepared((p) => (p ? { ...p, sheetsAsClients: e.target.checked } : p))}
              />
              <span>
                <span className="font-medium text-white">Make each sheet a client folder</span>
                <span className="block text-xs text-slate-400">
                  {prepared.mapping.projectColumn ? 'Off: the Client / project column is used instead.' : sheetNames.join(', ')}
                </span>
              </span>
            </label>
          )}

          {extras.length > 0 && (
            <p className="m-0 mb-4 text-xs text-slate-400">
              Also kept, in each item's Notes: <span className="text-slate-200">{extras.join(', ')}</span>
            </p>
          )}

          {!hasSecretColumn && <div className="mb-4"><Notice>No password, key, or notes column is selected, so nothing secret will be imported.</Notice></div>}
          {status && <p className="m-0 mb-4 text-sm text-slate-300" role="status">{status}</p>}

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button icon={RotateCcw} onClick={() => setPrepared(null)} disabled={busy}>Choose another file</Button>
            <Button variant="primary" icon={Upload} loading={busy} disabled={!vaultKey} onClick={submit}>
              {busy ? 'Importing...' : `Encrypt and import ${prepared.rows.length}`}
            </Button>
          </div>
        </>
      )}
    </Modal>
  );
}
