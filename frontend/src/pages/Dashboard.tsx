import { useEffect, useRef, useState } from "react";
import { supabase, logActivity } from "../lib/supabase";
import { CredentialForm } from "../components/CredentialForm";
import { ShareCredentialForm } from "../components/ShareCredentialForm";
import { motion, AnimatePresence, useMotionValue, useSpring, useTransform } from "framer-motion";
import { Folder, Plus, Edit3, Share2, Trash2, Download, Upload, History, X, Eye, EyeOff, Copy, ExternalLink, Zap, Key, FileText, Calendar, Star, Undo2, ShieldAlert, Settings as SettingsIcon, ArrowLeft } from "lucide-react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import React from "react";
import Papa from "papaparse";
import * as OTPAuth from "otpauth";
import { set, get } from "idb-keyval";
import { getSmartColumnMapping } from "../lib/groqService";
import { encryptDataV1, decryptDataV1, universalDecrypt, deriveKeyEncryptionKey, unwrapVaultKey, generateSalt, generateVaultKey, wrapVaultKey, encryptItemData, decryptItemDataV2, generateRsaKeyPair, exportPublicKey, wrapPrivateKey, unwrapPrivateKey } from "../lib/crypto";
import { useAuth } from "../context/AuthContext";

type ImportRow = Record<string, unknown>;

const IMPORT_HEADER_SIGNALS = [
  'title', 'name', 'account', 'application', 'app', 'service', 'username',
  'user', 'email', 'login', 'password', 'passcode', 'url', 'website',
  'authentication', 'phone', 'api', 'secret', 'notes', 'description',
];

const importHeaderScore = (row: unknown[]) => row.reduce<number>((score, value) => {
  const header = String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return score + (IMPORT_HEADER_SIGNALS.some((signal) => header.includes(signal)) ? 1 : 0);
}, 0);

const findColumn = (headers: string[], terms: string[]) =>
  headers.find((header) => terms.some((term) => header.toLowerCase().replace(/[^a-z0-9]/g, '').includes(term)));

const fallbackImportMapping = (headers: string[]) => ({
  titleColumn: findColumn(headers, ['title', 'name', 'label', 'asset', 'service', 'account', 'app']) || '',
  usernameColumn: findColumn(headers, ['username', 'user', 'login', 'email']) || '',
  passwordColumn: findColumn(headers, ['password', 'passwd', 'passcode', 'passphrase', 'pin']) || '',
  apiKeyColumn: findColumn(headers, ['apikey', 'api key', 'accesskey', 'access key', 'publickey', 'public key']) || '',
  secretKeyColumn: findColumn(headers, ['secretkey', 'secret key', 'clientsecret', 'client secret', 'privatekey', 'private key', 'signingkey', 'signing key', 'webhooksecret']) || '',
  phoneColumn: findColumn(headers, ['phone', 'mobile', 'telephone', 'sms', 'authphone', 'auth phone']) || '',
  urlColumn: findColumn(headers, ['url', 'website', 'site', 'host', 'endpoint']) || '',
  notesColumn: findColumn(headers, ['notes', 'note', 'comment']) || '',
  descriptionColumn: findColumn(headers, ['description', 'details', 'instructions', 'authentication method', 'auth method', 'authentication', 'auth']) || '',
  categoryColumn: findColumn(headers, ['category', 'folder', 'group']) || '',
  typeColumn: findColumn(headers, ['type', 'kind', 'recordtype']) || '',
  projectColumn: findColumn(headers, ['project', 'application', 'app', 'service']) || '',
});

const importGroupFor = (type: string, category: string, ...credentialColumns: string[]) => {
  const signal = `${type} ${category} ${credentialColumns.join(' ')}`.toLowerCase();
  if (/api|access.?key|client.?secret/.test(signal)) return { folder: 'API Keys', type: 'api_key' };
  if (/ssh|private.?key|public.?key|certificate|token|secret/.test(signal)) return { folder: 'Keys & Tokens', type: 'key' };
  if (/note|document/.test(signal)) return { folder: 'Secure Notes', type: 'secure_note' };
  return { folder: 'Passwords', type: 'password' };
};

const importRootName = (name: string) =>
  (name.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9 _-]/g, '').trim() || 'VaultGuru Import').slice(0, 80);

function TotpDisplay({ secret }: { secret: string }) {
  const [code, setCode] = useState("");
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!secret) return;
    
    let totp: OTPAuth.TOTP;
    try {
      // Handle both raw secret and otpauth:// URI
      if (secret.startsWith('otpauth://')) {
        totp = OTPAuth.URI.parse(secret) as OTPAuth.TOTP;
      } else {
        totp = new OTPAuth.TOTP({ secret: OTPAuth.Secret.fromBase32(secret.replace(/\s+/g, '')) });
      }
    } catch (e) {
      return;
    }

    const update = () => {
      setCode(totp.generate());
      const period = totp.period;
      const seconds = Math.floor(Date.now() / 1000);
      const remaining = period - (seconds % period);
      setProgress((remaining / period) * 100);
    };

    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [secret]);

  if (!code) return <span className="text-white/30 text-xs font-mono">Invalid Secret</span>;

  return (
    <div className="flex items-center gap-3">
      <span className="text-2xl font-mono tracking-[0.2em] text-indigo-400 font-bold">{code}</span>
      <div className="w-4 h-4 rounded-full relative" style={{ background: `conic-gradient(from 0deg, #818cf8 ${progress}%, transparent ${progress}%)` }}>
        <div className="absolute inset-[2px] bg-[#0a0a0a]/90 backdrop-blur-xl rounded-full" />
      </div>
    </div>
  );
}

function TiltCard({ children, layoutId }: any) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const mouseXSpring = useSpring(x, { stiffness: 300, damping: 30 });
  const mouseYSpring = useSpring(y, { stiffness: 300, damping: 30 });
  const rotateX = useTransform(mouseYSpring, [-0.5, 0.5], ["10deg", "-10deg"]);
  const rotateY = useTransform(mouseXSpring, [-0.5, 0.5], ["-10deg", "10deg"]);
  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    x.set((e.clientX - rect.left) / rect.width - 0.5);
    y.set((e.clientY - rect.top) / rect.height - 0.5);
  };
  const handleMouseLeave = () => { x.set(0); y.set(0); };
  return (
    <motion.div layoutId={layoutId} onMouseMove={handleMouseMove} onMouseLeave={handleMouseLeave}
      style={{ rotateX, rotateY, transformStyle: "preserve-3d" }}
      className="group flex flex-col justify-between relative p-5 border border-white/20 bg-white/10 backdrop-blur-xl hover:bg-white/20 transition-all cursor-default min-h-[220px] rounded-3xl shadow-xl">
      {children}
      <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/20 blur-[50px] opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
    </motion.div>
  );
}

export default function Dashboard() {
  const [credentials, setCredentials] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [categories, setCategories] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [openAdd, setOpenAdd] = useState(false);
  const [vaultKeyPrompt, setVaultKeyPrompt] = useState(false);
  const [vaultKeyInput, setVaultKeyInput] = useState("");
  const { vaultKey, setVaultKey, rawMasterPassword, setRawMasterPassword, privateKey, setPrivateKey } = useAuth();
  // Keep the key derived during this dashboard session available immediately.
  // The context update is asynchronous; without this local handoff, a user can
  // unlock successfully and still see "Master Vault Key is missing" when they
  // open the add/import flow before the provider has re-rendered.
  const [dashboardVaultKey, setDashboardVaultKey] = useState<CryptoKey | null>(null);
  const activeVaultKey = vaultKey ?? dashboardVaultKey;
  const contextVaultWasAvailable = useRef(false);

  useEffect(() => {
    if (vaultKey) {
      contextVaultWasAvailable.current = true;
      setDashboardVaultKey(vaultKey);
    } else if (contextVaultWasAvailable.current) {
      // A previously available context key was cleared by lock/logout.
      contextVaultWasAvailable.current = false;
      setDashboardVaultKey(null);
    }
  }, [vaultKey]);
  const [editingCred, setEditingCred] = useState<any>(null);
  const [shareCred, setShareCred] = useState<any>(null);
  const [sharesList, setSharesList] = useState<any[]>([]);
  const [historyCredId, setHistoryCredId] = useState<string | null>(null);
  const [historyData, setHistoryData] = useState<any[]>([]);
  const [revealedCreds, setRevealedCreds] = useState<Set<string>>(new Set());
  const [revealedHistory, setRevealedHistory] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState<"all"|"favorites"|"trash">("all");
  const [page, setPage] = useState(1);
  const ITEMS_PER_PAGE = 12;
  const [searchParams] = useSearchParams();
  const filterCategory = searchParams.get("category");
  const filterClient = searchParams.get("client");
  const navigate = useNavigate();

  const toggleReveal = (cid: string, title?: string) => {
    setRevealedCreds(prev => { 
      const n = new Set(prev); 
      if (n.has(cid)) {
        n.delete(cid);
      } else {
        n.add(cid);
        logActivity('Revealed Password', 'credential', cid, { title });
      }
      return n; 
    });
  };
  
  const toggleRevealH = (hid: string) => setRevealedHistory(prev => { const n = new Set(prev); n.has(hid) ? n.delete(hid) : n.add(hid); return n; });
  
  const copyToClipboard = (text: string, label: string = 'text') => { 
    navigator.clipboard.writeText(text); 
    toast.success("Copied to clipboard"); 
    logActivity('Copied to Clipboard', 'field', undefined, { label });
    
    // Auto-clear clipboard for security (25 seconds)
    setTimeout(() => {
      navigator.clipboard.readText().then(current => {
        if (current === text) navigator.clipboard.writeText("");
      }).catch(() => navigator.clipboard.writeText(""));
    }, 25000);
  };

  const [showNukeModal, setShowNukeModal] = useState(false);
  const [nukeInput, setNukeInput] = useState("");
  const [nukePassword, setNukePassword] = useState("");

  const loadData = async (unlockPassword?: string) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const masterPwd = unlockPassword || rawMasterPassword;
      if (!masterPwd) {
        setVaultKeyPrompt(true);
        return;
      }

      let currentVaultKey = activeVaultKey;

      if (!currentVaultKey) {
        // 1. Fetch user keys
        const { data: userKeys, error: keyError } = await supabase.from('user_keys').select('*').eq('user_id', user.id).maybeSingle();
        if (keyError && keyError.code !== 'PGRST116') throw keyError;

        if (userKeys) {
          // Unwrap existing key
          const kek = await deriveKeyEncryptionKey(masterPwd, userKeys.salt);
          currentVaultKey = await unwrapVaultKey(userKeys.wrapped_vault_key, kek);
          
          if (userKeys.wrapped_private_key) {
            const rsaKey = await unwrapPrivateKey(userKeys.wrapped_private_key, currentVaultKey);
            setPrivateKey(rsaKey);
          } else {
            // Lazy-migrate PKI
            const keyPair = await generateRsaKeyPair();
            const pubKeyB64 = await exportPublicKey(keyPair.publicKey);
            const wrappedPriv = await wrapPrivateKey(keyPair.privateKey, currentVaultKey);
            await supabase.from('user_keys').update({ wrapped_private_key: wrappedPriv }).eq('user_id', user.id);
            await supabase.from('profiles').upsert({ id: user.id, email: user.email, public_key: pubKeyB64 });
            setPrivateKey(keyPair.privateKey);
          }
        } else {
          // Bootstrap new keys
          const salt = await generateSalt();
          const kek = await deriveKeyEncryptionKey(masterPwd, salt);
          currentVaultKey = await generateVaultKey();
          const wrapped = await wrapVaultKey(currentVaultKey, kek);
          
          const keyPair = await generateRsaKeyPair();
          const pubKeyB64 = await exportPublicKey(keyPair.publicKey);
          const wrappedPriv = await wrapPrivateKey(keyPair.privateKey, currentVaultKey);

          await supabase.from('user_keys').insert({
            user_id: user.id,
            salt,
            wrapped_vault_key: wrapped,
            wrapped_private_key: wrappedPriv,
            enc_version: 2
          });
          await supabase.from('profiles').upsert({ id: user.id, email: user.email, public_key: pubKeyB64 });
          setPrivateKey(keyPair.privateKey);
        }
        setVaultKey(currentVaultKey);
        setDashboardVaultKey(currentVaultKey);
        // The vault password stays in memory only and is cleared on lock/logout.
        setRawMasterPassword(masterPwd);
      }

      // 2. Fetch Credentials (with Offline Caching)
      let data: any[] | null = null;
      try {
        const res = await supabase.from('credentials').select('*').eq('owner_id', user.id);
        if (res.error) throw res.error;
        data = res.data;
        if (data) await set(`vault_cache_${user.id}`, data);
      } catch (err: any) {
        console.warn("Network error or fetch failed. Attempting offline fallback", err);
        data = await get(`vault_cache_${user.id}`) as any[];
        if (!data) throw new Error("Offline and no cached vault data available.");
        toast("Loaded offline vault cache", { icon: "✈️" });
      }
      
      const decryptedData = await Promise.all((data || []).map(async (c) => {
        let plainTitle = c.title || 'Imported Record';
        let plainUsername = c.username || '';
        let plainPassword = '';
        let plainApiKey = '';
        let plainSecretKey = '';
        let plainPhone = '';
        let plainUrl = c.access_url || '';
        let plainNotes = '';
        let plainTotp = '';

        if (c.enc_version === 2) {
          // V2 Record: Everything is encrypted
          if (c.encrypted_title) plainTitle = await decryptItemDataV2(c.encrypted_title, currentVaultKey!);
          if (c.encrypted_username) plainUsername = await decryptItemDataV2(c.encrypted_username, currentVaultKey!);
          if (c.encrypted_password) plainPassword = await decryptItemDataV2(c.encrypted_password, currentVaultKey!);
          if (c.encrypted_api_key) plainApiKey = await decryptItemDataV2(c.encrypted_api_key, currentVaultKey!);
          if (c.encrypted_secret_key) plainSecretKey = await decryptItemDataV2(c.encrypted_secret_key, currentVaultKey!);
          if (c.encrypted_phone) plainPhone = await decryptItemDataV2(c.encrypted_phone, currentVaultKey!);
          if (c.encrypted_url) plainUrl = await decryptItemDataV2(c.encrypted_url, currentVaultKey!);
          if (c.notes) plainNotes = await decryptItemDataV2(c.notes, currentVaultKey!);
          if (c.encrypted_totp_secret) plainTotp = await decryptItemDataV2(c.encrypted_totp_secret, currentVaultKey!);
        } else {
          // V1 Record: Lazy Migration!
          const pwdResult = await universalDecrypt(c.password_hash, currentVaultKey!, masterPwd);
          plainPassword = pwdResult.plaintext;
          const notesResult = await universalDecrypt(c.notes, currentVaultKey!, masterPwd);
          plainNotes = notesResult.plaintext;

          // Perform V2 Re-encryption on the fly
          const newEncTitle = await encryptItemData(plainTitle, currentVaultKey!);
          const newEncUsername = await encryptItemData(plainUsername, currentVaultKey!);
          const newEncUrl = await encryptItemData(plainUrl, currentVaultKey!);
          const newEncPassword = await encryptItemData(plainPassword, currentVaultKey!);
          const newEncNotes = await encryptItemData(plainNotes, currentVaultKey!);
          const newEncTotp = await encryptItemData(plainTotp, currentVaultKey!);

          // Fire-and-forget update to Supabase
          supabase.from('credentials').update({
            title: null,
            username: null,
            access_url: null,
            password_hash: null,
            encrypted_title: newEncTitle,
            encrypted_username: newEncUsername,
            encrypted_url: newEncUrl,
            encrypted_password: newEncPassword,
            notes: newEncNotes,
            encrypted_totp_secret: newEncTotp,
            enc_version: 2
          }).eq('id', c.id).then(({error}) => {
            if (error) console.error("Lazy migration failed for", c.id, error);
            else console.log(`Migrated ${c.id} to V2`);
          });
        }

        return {
          ...c,
          title: plainTitle,
          username: plainUsername,
          password_hash: plainPassword, // UI expects it here
          api_key: plainApiKey,
          secret_key: plainSecretKey,
          phone: plainPhone,
          access_url: plainUrl,
          notes: plainNotes,
          totp_secret: plainTotp
        };
      }));

      setCredentials(decryptedData);
      setStats({
        total: decryptedData?.length || 0,
        notes: decryptedData?.filter(c => c.credential_type === 'note').length || 0,
        recent: decryptedData?.filter(c => new Date(c.created_at) > new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)).length || 0,
        shared: 0,
        totalPasswords: decryptedData?.length || 0,
        secureNotes: decryptedData?.filter(c => c.credential_type === 'note').length || 0,
        addedThisWeek: decryptedData?.filter(c => new Date(c.created_at) > new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)).length || 0,
        sharedWithMe: 0
      });
    } catch (err: any) {
      toast.error(err.message);
      if (err.message.includes('AES-GCM') || err.message.includes('decryption')) {
         toast.error("Decryption failed. Incorrect master password?");
      }
    }
  };

  const handleNukeVault = async () => {
    if (nukePassword !== rawMasterPassword) {
      toast.error("Incorrect master password.");
      return;
    }
    if (nukeInput !== "delete database") {
      toast.error("You must type 'delete database' to confirm.");
      return;
    }
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { error } = await supabase.from('credentials').delete().eq('owner_id', user.id);
      if (error) throw error;
      await logActivity('Nuked Vault', 'vault', undefined, { details: 'Permanently deleted all credentials in the vault' });
      toast.success("Vault permanently erased.");
      setShowNukeModal(false);
      setNukeInput("");
      setNukePassword("");
      loadData();
    } catch (err: any) {
      toast.error(err.message || "Failed to nuke vault");
    }
  };

  useEffect(() => { loadData(); }, []);

  const toggleFavorite = async (cid: string) => {
    const cred = credentials.find(c => c.id === cid);
    if (!cred) return;
    const newStatus = !cred.is_favorite;
    setCredentials(prev => prev.map(c => c.id === cid ? { ...c, is_favorite: newStatus } : c));
    await supabase.from('credentials').update({ is_favorite: newStatus }).eq('id', cid);
  };

  const handleRestore = async (cid: string) => {
    setCredentials(prev => prev.map(c => c.id === cid ? { ...c, deleted_at: null } : c));
    await supabase.from('credentials').update({ deleted_at: null }).eq('id', cid);
    toast.success("Record restored");
  };

  const handleDelete = async (cid: string) => {
    const cred = credentials.find(c => c.id === cid);
    if (!cred) return;

    if (!cred.deleted_at) {
      // Soft Delete
      const now = new Date().toISOString();
      setCredentials(prev => prev.map(c => c.id === cid ? { ...c, deleted_at: now } : c));
      await supabase.from('credentials').update({ deleted_at: now }).eq('id', cid);
      toast.success("Moved to Trash");
    } else {
      // Hard Delete
      if (!confirm("Permanently erase this record?")) return;
      try { 
        const { error } = await supabase.from('credentials').delete().eq('id', cid);
        if (error) throw error;
        logActivity('Erased Password', 'credential', cred.id, { title: cred.title });
        toast.success("Record permanently erased"); 
        loadData(); 
      }
      catch (e: any) { toast.error(e.message || "Failed to delete"); }
    }
  };

  const handleExport = () => {
    try {
      const csv = Papa.unparse(credentials.map(c => ({
        Title: c.title,
        Username: c.username || '',
        Password: c.password_hash || '',
        URL: c.access_url || '',
        Notes: c.notes || '',
        Tags: c.tags || '',
        Type: c.credential_type || 'password'
      })));
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `vault-export-${new Date().toISOString().split("T")[0]}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      logActivity('Exported Vault', 'vault', undefined, { count: credentials.length });
      toast.success(`Exported ${credentials.length} credentials`);
    } catch (e: any) { toast.error(e.message || "Export failed"); }
  };

  const parseImportFile = async (file: File): Promise<ImportRow[]> => {
    const extension = file.name.split('.').pop()?.toLowerCase();
    if (extension === 'json') {
      const parsed = JSON.parse(await file.text());
      const records = Array.isArray(parsed)
        ? parsed
        : Object.values(parsed).find((value) => Array.isArray(value)) || [parsed];
      if (!Array.isArray(records) || !records.every((record) => record && typeof record === 'object' && !Array.isArray(record))) {
        throw new Error('JSON must contain a list of credential records.');
      }
      return records as ImportRow[];
    }
    if (extension === 'xlsx' || extension === 'xls') {
      const XLSX = await import('xlsx');
      const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      return workbook.SheetNames.flatMap((sheetName) => {
        const sheet = workbook.Sheets[sheetName];
        const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' }) as unknown[][];
        const headerRowIndex = rawRows.findIndex((row) => importHeaderScore(row) >= 2);
        if (headerRowIndex < 0) return [];
        return XLSX.utils.sheet_to_json<ImportRow>(sheet, {
          range: headerRowIndex,
          defval: '',
          blankrows: false,
        });
      });
    }
    if (extension === 'csv') {
      return new Promise((resolve, reject) => Papa.parse<ImportRow>(file, {
        header: true,
        skipEmptyLines: true,
        complete: (result) => resolve(result.data),
        error: reject,
      }));
    }
    throw new Error('Choose a CSV, JSON, XLSX, or XLS file.');
  };

  const handleImport = () => {
    if (!activeVaultKey) {
      setVaultKeyPrompt(true);
      toast('Unlock your vault before importing records.', { icon: '🔐' });
      return;
    }
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".csv,.json,.xlsx,.xls";
    input.onchange = async (e: any) => {
      const file = e.target.files[0];
      if (!file) return;
      
      const loadingToast = toast.loading("Reading import file...");
      try {
            const rows = await parseImportFile(file);
            const headers = Array.from(new Set(rows.flatMap((row) => Object.keys(row))));
            if (!rows.length || !headers.length) throw new Error("No credential records found in this file.");

            toast.loading("Organizing headers securely...", { id: loadingToast });
            const localMapping = fallbackImportMapping(headers);
            let mapping: any = localMapping;
            try {
              const aiMapping = await getSmartColumnMapping(headers);
              mapping = { ...aiMapping };
              // Deterministic matches for clear labels (for example "Asset Label"
              // and "Secret Value") are more reliable than an AI guess.
              for (const [key, value] of Object.entries(localMapping)) {
                if (value) mapping[key] = value;
              }
            }
            catch { toast("AI mapping unavailable; using secure local matching.", { id: loadingToast, icon: 'ℹ️' }); }
            for (const key of Object.keys(mapping)) if (!headers.includes(mapping[key])) mapping[key] = '';
            
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error("User not authenticated");
            if (!activeVaultKey) throw new Error("Vault Key not loaded yet.");

            const { data: currentFolders, error: foldersError } = await supabase.from('folders').select('id, name, parent_id').eq('owner_id', user.id);
            if (foldersError) throw foldersError;
            const folderCache = new Map((currentFolders || []).map((folder: any) => [`${folder.parent_id || 'root'}:${folder.name}`, folder.id]));
            const ensureFolder = async (name: string, parentId: string | null) => {
              const key = `${parentId || 'root'}:${name}`;
              const existing = folderCache.get(key);
              if (existing) return existing;
              const { data, error } = await supabase.from('folders').insert({ owner_id: user.id, name, parent_id: parentId }).select('id').single();
              if (error) throw error;
              folderCache.set(key, data.id);
              return data.id as string;
            };
            const rootFolderId = await ensureFolder(importRootName(file.name), null);
            const groupFolderIds = new Map<string, string>();
            const rowGroups = rows.map((row) => ({
              group: importGroupFor(
                mapping.typeColumn ? String(row[mapping.typeColumn] || '') : '',
                mapping.categoryColumn ? String(row[mapping.categoryColumn] || '') : '',
                mapping.passwordColumn,
                mapping.apiKeyColumn,
                mapping.secretKeyColumn,
              ),
              project: mapping.projectColumn ? String(row[mapping.projectColumn] || '').trim().slice(0, 80) || 'General' : 'General',
            }));
            const projectFolderIds = new Map<string, string>();
            for (const project of new Set(rowGroups.map((item) => item.project))) {
              projectFolderIds.set(project, await ensureFolder(project, rootFolderId));
            }
            for (const item of rowGroups) {
              const key = `${item.project}:${item.group.folder}`;
              if (!groupFolderIds.has(key)) {
                groupFolderIds.set(key, await ensureFolder(item.group.folder, projectFolderIds.get(item.project)!));
              }
            }

            const newCredentials = await Promise.all(rows.map(async (row, index) => {
              const rawTitle = mapping.titleColumn && row[mapping.titleColumn]
                ? row[mapping.titleColumn]
                : (mapping.urlColumn && row[mapping.urlColumn] ? row[mapping.urlColumn] : 'Imported Record');
              const rawUsername = mapping.usernameColumn ? String(row[mapping.usernameColumn] || '') : '';
              const rawPassword = mapping.passwordColumn ? String(row[mapping.passwordColumn] || '') : '';
              const rawApiKey = mapping.apiKeyColumn ? String(row[mapping.apiKeyColumn] || '') : '';
              const rawSecretKey = mapping.secretKeyColumn ? String(row[mapping.secretKeyColumn] || '') : '';
              const rawPhone = mapping.phoneColumn ? String(row[mapping.phoneColumn] || '') : '';
              const rawUrl = mapping.urlColumn ? String(row[mapping.urlColumn] || '') : '';
              const rawNotes = [
                mapping.notesColumn ? String(row[mapping.notesColumn] || '') : '',
                mapping.descriptionColumn ? String(row[mapping.descriptionColumn] || '') : '',
                rawPhone ? `Phone authentication: ${rawPhone}` : '',
              ].filter(Boolean).join('\n');
              const category = mapping.categoryColumn ? String(row[mapping.categoryColumn] || '') : '';
              const { group, project } = rowGroups[index];
              const folderId = groupFolderIds.get(`${project}:${group.folder}`)!;
              
              return {
                owner_id: user.id,
                encrypted_title: await encryptItemData(String(rawTitle), activeVaultKey),
                encrypted_username: await encryptItemData(rawUsername, activeVaultKey),
                encrypted_password: await encryptItemData(rawPassword, activeVaultKey),
                encrypted_api_key: await encryptItemData(rawApiKey, activeVaultKey),
                encrypted_secret_key: await encryptItemData(rawSecretKey, activeVaultKey),
                encrypted_phone: await encryptItemData(rawPhone, activeVaultKey),
                encrypted_url: await encryptItemData(rawUrl, activeVaultKey),
                notes: await encryptItemData(rawNotes, activeVaultKey),
                category: category || group.folder,
                credential_type: group.type,
                folder_id: folderId,
                enc_version: 2
              };
            }));

            if (newCredentials.length === 0) {
              throw new Error("No data found to import");
            }

            toast.loading(`Importing ${newCredentials.length} records...`, { id: loadingToast });
            
            for (let index = 0; index < newCredentials.length; index += 100) {
              const { error } = await supabase.from('credentials').insert(newCredentials.slice(index, index + 100));
              if (error) throw error;
            }
            
            const successCount = newCredentials.length;
            const insertErrors: any[] = [];

            if (insertErrors.length > 0) {
              toast.error(`Imported ${successCount} credentials. ${insertErrors.length} failed.`);
              logActivity('Imported Vault', 'vault', undefined, { successCount, errors: insertErrors.length });
            } else {
              toast.success(`Imported ${successCount} records into ${importRootName(file.name)}.`, { id: loadingToast });
              logActivity('Imported Vault', 'vault', undefined, { successCount, source: file.name, folders: [...groupFolderIds.keys()] });
            }
          
          loadData();
      } catch (err: any) {
        console.error(err);
        toast.error(err.message || "Failed to process import", { id: loadingToast });
      }
    };
    input.click();
  };

  const handleMagicOpen = (cred: any) => {
    if (cred.password_hash) {
      copyToClipboard(cred.password_hash, `password for ${cred.title} (Magic Open)`);
    }
    if (cred.access_url) {
      logActivity('Launched URL', 'credential', cred.id, { url: cred.access_url });
      const url = cred.access_url.startsWith('http') ? cred.access_url : `https://${cred.access_url}`;
      window.open(url, '_blank');
    }
  };

  const openShareModal = async (cred: any) => {
    setShareCred(cred);
    try {
      const { data } = await supabase.from('credential_shares').select('id, recipient_id, profiles!recipient_id(email)').eq('credential_id', cred.id);
      if (data) {
        setSharesList(data.map((s: any) => ({
          id: s.id,
          email: s.profiles?.email || 'Unknown',
          access_level: 'view_only'
        })));
      }
    } catch (e) {
      console.error(e);
    }
  };

  const revokeShare = async (cid: string, sid: string) => {
    try {
      const { error } = await supabase.from('credential_shares').delete().eq('id', sid);
      if (error) throw error;
      setSharesList(prev => prev.filter(s => s.id !== sid));
      toast.success("Access revoked");
    } catch (e: any) {
      toast.error("Failed to revoke access: " + e.message);
    }
  };

  const openHistoryModal = async (cid: string) => {
    setHistoryCredId(cid); setRevealedHistory(new Set());
    setHistoryData([]);
  };

  const displayedCredentials = credentials.filter(c => {
    if (viewMode === "trash") {
      if (!c.deleted_at) return false;
    } else {
      if (c.deleted_at) return false;
      if (viewMode === "favorites" && !c.is_favorite) return false;
    }

    if (filterCategory) {
      const cat = categories.find(ca => ca.name.toLowerCase() === filterCategory.toLowerCase());
      if (cat && c.category_id !== cat.id) return false;
    }
    if (filterClient) {
      const cli = clients.find(cl => cl.name.toLowerCase() === filterClient.toLowerCase());
      if (cli && c.client_id !== cli.id) return false;
    }
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      if (!c.title.toLowerCase().includes(q) && !(c.username || '').toLowerCase().includes(q)) return false;
    }
    return true;
  }).sort((a, b) => {
    // Sort primarily by category
    const catA = a.category || '';
    const catB = b.category || '';
    const catCompare = catA.localeCompare(catB);
    // If categories are the same, sort by title
    if (catCompare !== 0) return catCompare;
    return (a.title || '').localeCompare(b.title || '');
  });

  useEffect(() => { setPage(1); }, [filterCategory, filterClient, searchQuery]);
  const totalPages = Math.ceil(displayedCredentials.length / ITEMS_PER_PAGE);
  const pagedCredentials = displayedCredentials.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

  const handleVaultKeySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vaultKeyInput.trim()) return;
    setVaultKeyPrompt(false);
    setRawMasterPassword(vaultKeyInput);
    await loadData(vaultKeyInput);
    setVaultKeyInput("");
  };

  return (
    <div className="w-full">
      <AnimatePresence>
        {vaultKeyPrompt && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center z-50 p-4">
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="bg-slate-900/90 border border-indigo-500/30 p-8 rounded-3xl w-full max-w-md shadow-2xl relative">
              <h3 className="text-2xl font-serif font-bold text-white mb-2 flex items-center gap-2">
                <Key className="text-indigo-400" /> Unlock Vault
              </h3>
              <p className="text-white/60 text-sm mb-6">Enter your Master Vault Key to securely decrypt your passwords. This key is never sent to the server.</p>
              <form onSubmit={handleVaultKeySubmit}>
                <div className="mb-6">
                  <input 
                    type="password" 
                    value={vaultKeyInput} 
                    onChange={e => setVaultKeyInput(e.target.value)} 
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-indigo-500 transition-colors shadow-inner"
                    placeholder="Master Vault Key"
                    autoFocus
                  />
                </div>
                <button 
                  type="submit" 
                  disabled={!vaultKeyInput}
                  className="w-full py-3 bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-400 hover:to-purple-400 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl text-white font-display text-xs uppercase tracking-widest transition-all shadow-lg cursor-pointer"
                >
                  Unlock Passwords
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <div className="mb-8 border-b border-white/10 pb-6">
        <div className="flex justify-between items-end flex-wrap gap-4">
          <div>
            <span className="text-white/50 tracking-[0.2em] text-[10px] uppercase font-display block">Secure Repository</span>
            <div className="flex items-center gap-3">
              {(filterCategory || filterClient) && <button onClick={() => navigate('/')} className="text-white/50 hover:text-white bg-transparent border-none cursor-pointer p-0" title="Back to Vault"><ArrowLeft size={18} /></button>}
              <h2 className="text-4xl font-serif bg-gradient-to-r from-blue-400 to-purple-400 text-transparent bg-clip-text">
                {filterCategory ? `Folder: ${filterCategory}` : (filterClient ? "Client Vault" : "Vault")}
              </h2>
            </div>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <button onClick={() => navigate('/settings')} className="border border-white/20 hover:border-white/60 px-4 py-2 rounded-full text-xs font-display uppercase tracking-widest transition-all flex items-center gap-2 cursor-pointer bg-transparent text-white/60 hover:text-white"><SettingsIcon size={12} /> Account Security</button>
            <button onClick={() => navigate('/security')} className="border border-indigo-500/50 hover:bg-indigo-500/20 hover:border-indigo-500 px-4 py-2 rounded-full text-xs font-display uppercase tracking-widest transition-all flex items-center gap-2 cursor-pointer bg-indigo-500/10 text-indigo-400 hover:text-indigo-300"><ShieldAlert size={12} /> Security Scan</button>
            <button onClick={() => setShowNukeModal(true)} className="border border-red-500/50 hover:bg-red-500/20 hover:border-red-500 px-4 py-2 rounded-full text-xs font-display uppercase tracking-widest transition-all flex items-center gap-2 cursor-pointer bg-red-500/10 text-red-400 hover:text-red-300"><Trash2 size={12} /> Nuke Vault</button>
            <button onClick={handleExport} className="border border-white/20 hover:border-white/60 px-4 py-2 rounded-full text-xs font-display uppercase tracking-widest transition-all flex items-center gap-2 cursor-pointer bg-transparent text-white/60 hover:text-white"><Download size={12} /> Export CSV</button>
            <button onClick={handleImport} className="border border-white/20 hover:border-white/60 px-4 py-2 rounded-full text-xs font-display uppercase tracking-widest transition-all flex items-center gap-2 cursor-pointer bg-transparent text-white/60 hover:text-white"><Upload size={12} /> Import Vault</button>
            <button onClick={() => setOpenAdd(true)} className="bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-400 hover:to-pink-400 border-none px-6 py-3 rounded-full text-xs font-display uppercase tracking-widest transition-all text-white flex items-center gap-2 cursor-pointer shadow-lg hover:shadow-pink-500/50"><Plus size={14} /> Initialize Entity</button>
          </div>
        </div>
        <div className="mt-6 flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
          <input type="text" placeholder="Search vault..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
            className="w-full max-w-md bg-transparent border-b border-white/20 px-0 py-2 text-white focus:outline-none focus:border-white transition-colors font-display text-sm tracking-widest placeholder:text-white/30" />
          <div className="flex bg-white/5 rounded-full p-1 border border-white/10 shrink-0">
            <button onClick={() => { setViewMode('all'); navigate('/'); }} className={`px-4 py-1.5 rounded-full text-xs font-display uppercase tracking-widest transition-colors border-none cursor-pointer ${viewMode === 'all' && !filterCategory ? 'bg-white/20 text-white' : 'bg-transparent text-white/50 hover:text-white/80'}`}>All</button>
            <button onClick={() => setViewMode('favorites')} className={`px-4 py-1.5 rounded-full text-xs font-display uppercase tracking-widest transition-colors border-none cursor-pointer flex items-center gap-1 ${viewMode === 'favorites' ? 'bg-white/20 text-white' : 'bg-transparent text-white/50 hover:text-white/80'}`}><Star size={10} /> Favorites</button>
            <button onClick={() => setViewMode('trash')} className={`px-4 py-1.5 rounded-full text-xs font-display uppercase tracking-widest transition-colors border-none cursor-pointer flex items-center gap-1 ${viewMode === 'trash' ? 'bg-red-500/20 text-red-400' : 'bg-transparent text-red-400/50 hover:text-red-400/80'}`}><Trash2 size={10} /> Trash</button>
          </div>
        </div>
      </div>
      
      {/* Main Content Area without Sidebar */}
      <div className="flex-1 min-w-0">
        


        {!filterCategory && viewMode === 'all' && !searchQuery ? (
          /* Render Folders Grid */
          <div className="mb-12">
            <h3 className="text-white/40 font-display text-[10px] uppercase tracking-[0.2em] mb-6 block">Projects & Folders</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-6">
              {Array.from(new Set(credentials.map(c => c.category || 'Uncategorized'))).sort().map(folder => {
                const folderCreds = credentials.filter(c => (c.category || 'Uncategorized') === folder);
                return (
                  <motion.div 
                    key={folder}
                    whileHover={{ scale: 1.02 }}
                    onClick={() => navigate(`/?category=${encodeURIComponent(folder)}`)}
                    className="p-6 border border-white/20 bg-white/5 hover:bg-white/10 backdrop-blur-xl rounded-3xl cursor-pointer transition-colors group flex flex-col justify-between min-h-[140px]"
                  >
                    <div className="flex justify-between items-start">
                      <div className="p-3 bg-indigo-500/20 rounded-2xl group-hover:bg-indigo-500/40 transition-colors">
                        <Folder size={24} className="text-indigo-400" />
                      </div>
                      <span className="text-white/40 text-xs font-mono">{folderCreds.length} items</span>
                    </div>
                    <div className="mt-4">
                      <h3 className="font-serif text-2xl font-bold text-white tracking-tight">{folder}</h3>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        ) : null}

      {stats && !filterCategory && !filterClient && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-12">
          {[
            { label: "Total Passwords", value: stats.totalPasswords, icon: Key, color: "text-blue-400" }, 
            { label: "Secure Notes", value: stats.secureNotes, icon: FileText, color: "text-purple-400" }, 
            { label: "Added this Week", value: stats.addedThisWeek, icon: Calendar, color: "text-pink-400" }, 
            { label: "Shared with Me", value: stats.sharedWithMe, icon: Share2, color: "text-cyan-400" }
          ].map(s => (
            <div key={s.label} className="border border-white/20 p-6 bg-white/10 backdrop-blur-xl rounded-3xl shadow-xl flex flex-col justify-between hover:bg-white/20 transition-all">
              <div className="flex justify-between items-start mb-4">
                <span className="text-white/60 text-[10px] uppercase tracking-[0.2em] font-display">{s.label}</span>
                <s.icon size={20} className={s.color} />
              </div>
              <span className={`text-4xl font-serif font-bold ${s.color} drop-shadow-[0_0_15px_rgba(255,255,255,0.3)]`}>{s.value ?? 0}</span>
            </div>
          ))}
        </div>
      )}

      {displayedCredentials.length === 0 && <p className="text-white/40 italic font-serif text-xl">No records found in this vault.</p>}

      <motion.div layout className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <AnimatePresence>
          {pagedCredentials.map(cred => (
            <TiltCard key={cred.id} layoutId={cred.id}>
              <div className="relative z-10 flex-1">
                <div className="flex justify-between items-start mb-6">
                  <div className="flex-1">
                    <span className="text-white/40 font-display text-[10px] uppercase tracking-[0.2em] block mb-2">
                      <span className="text-indigo-400">{cred.category || 'Uncategorized'}</span> <span className="opacity-50 mx-1">•</span> {cred.credential_type}
                    </span>
                    <h3 title={cred.title} className="font-serif text-3xl font-bold bg-gradient-to-r from-blue-400 to-purple-400 text-transparent bg-clip-text tracking-tight break-words [overflow-wrap:anywhere]">{cred.title}</h3>
                  </div>
                  <button onClick={() => toggleFavorite(cred.id)} className="text-white/30 hover:text-yellow-400 transition-colors cursor-pointer bg-transparent border-none">
                    <Star size={20} className={cred.is_favorite ? "fill-yellow-400 text-yellow-400" : ""} />
                  </button>
                </div>

                <div className="space-y-4 relative z-10 mt-6">
                  {cred.username && (
                    <div>
                      <span className="text-white/30 text-[10px] uppercase tracking-widest block mb-1">Identity</span>
                      <div className="flex items-center gap-2">
                        <span className="text-white/80 font-mono tracking-wide truncate block">{cred.username}</span>
                        <button onClick={() => copyToClipboard(cred.username, `username for ${cred.title}`)} className="text-white/30 hover:text-white cursor-pointer bg-transparent border-none transition-colors"><Copy size={12} /></button>
                      </div>
                    </div>
                  )}

                  {cred.password_hash && (
                    <div>
                      <span className="text-white/30 text-[10px] uppercase tracking-widest block mb-1">Password</span>
                      <div className="flex items-center gap-2">
                        <div onClick={() => toggleReveal(cred.id, cred.title)} className="text-white/80 font-mono tracking-widest truncate block cursor-pointer hover:text-indigo-300 transition-colors" title="Click to reveal">
                          {revealedCreds.has(cred.id) ? cred.password_hash : "••••••••••••"}
                        </div>
                        <button onClick={() => toggleReveal(cred.id, cred.title)} className="text-white/30 hover:text-white cursor-pointer bg-transparent border-none transition-colors">
                          {revealedCreds.has(cred.id) ? <EyeOff size={12} /> : <Eye size={12} />}
                        </button>
                        <button onClick={() => copyToClipboard(cred.password_hash, `password for ${cred.title}`)} className="text-white/30 hover:text-white cursor-pointer bg-transparent border-none transition-colors"><Copy size={12} /></button>
                      </div>
                    </div>
                  )}

                  {cred.api_key && (
                    <div>
                      <span className="text-white/30 text-[10px] uppercase tracking-widest block mb-1">API Key</span>
                      <div className="flex items-center gap-2">
                        <div onClick={() => toggleReveal(`${cred.id}:api`, cred.title)} className="text-white/80 font-mono tracking-widest truncate block cursor-pointer hover:text-indigo-300 transition-colors" title="Click to reveal">
                          {revealedCreds.has(`${cred.id}:api`) ? cred.api_key : "••••••••••••"}
                        </div>
                        <button onClick={() => toggleReveal(`${cred.id}:api`, cred.title)} className="text-white/30 hover:text-white cursor-pointer bg-transparent border-none transition-colors"><Eye size={12} /></button>
                        <button onClick={() => copyToClipboard(cred.api_key, `API key for ${cred.title}`)} className="text-white/30 hover:text-white cursor-pointer bg-transparent border-none transition-colors"><Copy size={12} /></button>
                      </div>
                    </div>
                  )}

                  {cred.secret_key && (
                    <div>
                      <span className="text-white/30 text-[10px] uppercase tracking-widest block mb-1">Secret Key</span>
                      <div className="flex items-center gap-2">
                        <div onClick={() => toggleReveal(`${cred.id}:secret`, cred.title)} className="text-white/80 font-mono tracking-widest truncate block cursor-pointer hover:text-indigo-300 transition-colors" title="Click to reveal">
                          {revealedCreds.has(`${cred.id}:secret`) ? cred.secret_key : "••••••••••••"}
                        </div>
                        <button onClick={() => toggleReveal(`${cred.id}:secret`, cred.title)} className="text-white/30 hover:text-white cursor-pointer bg-transparent border-none transition-colors"><Eye size={12} /></button>
                        <button onClick={() => copyToClipboard(cred.secret_key, `secret key for ${cred.title}`)} className="text-white/30 hover:text-white cursor-pointer bg-transparent border-none transition-colors"><Copy size={12} /></button>
                      </div>
                    </div>
                  )}

                  {cred.totp_secret && (
                    <div className="pt-2 pb-2 bg-indigo-500/5 px-4 rounded-xl border border-indigo-500/10">
                      <span className="text-indigo-400/50 text-[10px] uppercase tracking-widest block mb-1 font-display">Authenticator Code</span>
                      <TotpDisplay secret={cred.totp_secret} />
                    </div>
                  )}

                  {cred.access_url && (
                    <div>
                      <span className="text-white/30 text-[10px] uppercase tracking-widest block mb-1">Access URL</span>
                      <a href={cred.access_url.startsWith('http') ? cred.access_url : `https://${cred.access_url}`} target="_blank" rel="noreferrer" className="text-indigo-400/80 hover:text-indigo-300 truncate block hover:underline font-mono text-sm flex items-center gap-1">
                        {cred.access_url}
                        <ExternalLink size={10} />
                      </a>
                    </div>
                  )}

                  {cred.notes && (
                    <div>
                      <span className="text-white/30 text-[10px] uppercase tracking-widest block mb-1">Notes</span>
                      <span className="text-white/60 text-xs block whitespace-normal break-words">{cred.notes}</span>
                    </div>
                  )}
                  
                  {cred.tags && (
                    <div className="pt-2">
                      <div className="flex flex-wrap gap-2">
                        {cred.tags.split(',').map((t: string) => (
                          <span key={t} className="px-2 py-1 bg-white/5 border border-white/10 rounded-full text-[10px] font-mono text-white/50">{t.trim()}</span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Hover Action Bar */}
              <div className="mt-8 pt-4 border-t border-white/10 flex justify-end gap-3 opacity-0 group-hover:opacity-100 transition-opacity duration-300 relative z-10">
                {cred.deleted_at ? (
                  <>
                    <button onClick={() => handleRestore(cred.id)} title="Restore" className="text-white/40 hover:text-green-400 cursor-pointer transition-colors bg-transparent border-none flex items-center justify-center p-1 gap-1 text-[10px] uppercase tracking-widest font-display"><Undo2 size={14} /> Restore</button>
                    <button onClick={() => handleDelete(cred.id)} title="Delete Forever" className="text-white/40 hover:text-red-500 cursor-pointer transition-colors bg-transparent border-none flex items-center justify-center p-1"><Trash2 size={16} /></button>
                  </>
                ) : (
                  <>
                    <button onClick={() => openHistoryModal(cred.id)} title="History" className="text-white/40 hover:text-amber-400 cursor-pointer transition-colors bg-transparent border-none flex items-center justify-center p-1"><History size={16} /></button>
                    <button onClick={() => openShareModal(cred)} title="Share" className="text-white/40 hover:text-cyan-400 cursor-pointer transition-colors bg-transparent border-none flex items-center justify-center p-1"><Share2 size={16} /></button>
                    <button onClick={() => { setEditingCred(cred); setOpenAdd(true); }} title="Edit" className="text-white/40 hover:text-white cursor-pointer transition-colors bg-transparent border-none flex items-center justify-center p-1"><Edit3 size={16} /></button>
                    <button onClick={() => handleDelete(cred.id)} title="Move to Trash" className="text-white/40 hover:text-red-500 cursor-pointer transition-colors bg-transparent border-none flex items-center justify-center p-1"><Trash2 size={16} /></button>
                  </>
                )}
              </div>
            </TiltCard>
          ))}
        </AnimatePresence>
      </motion.div>

      {totalPages > 1 && (
        <div className="mt-12 pt-6 border-t border-white/10 flex items-center justify-center gap-6">
          <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="px-5 py-2 border border-white/20 rounded-full text-xs font-display uppercase tracking-widest text-white/60 hover:text-white hover:border-white/60 transition-all disabled:opacity-30 disabled:cursor-not-allowed bg-transparent cursor-pointer">Previous</button>
          <span className="text-white/40 font-display text-xs tracking-widest uppercase">Page {page} of {totalPages}</span>
          <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="px-5 py-2 border border-white/20 rounded-full text-xs font-display uppercase tracking-widest text-white/60 hover:text-white hover:border-white/60 transition-all disabled:opacity-30 disabled:cursor-not-allowed bg-transparent cursor-pointer">Next</button>
        </div>
      )}

      <AnimatePresence>
        {openAdd && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="w-full max-w-2xl bg-[#0a0a0a]/90 backdrop-blur-xl border border-white/10 p-8 relative max-h-[90vh] overflow-y-auto">
              <button onClick={() => { setOpenAdd(false); setEditingCred(null); }} className="absolute top-6 right-6 text-white/40 hover:text-white cursor-pointer bg-transparent border-none"><X size={20} /></button>
              <h2 className="font-serif text-2xl border-b border-white/10 pb-4 mb-6">{editingCred ? "Edit Record" : "Initialize Entity"}</h2>
              <CredentialForm credential={editingCred} vaultKey={activeVaultKey} onSuccess={() => { setOpenAdd(false); setEditingCred(null); loadData(); }} />
            </motion.div>
          </div>
        )}

        {showNukeModal && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center z-50 p-4">
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="bg-slate-900/90 border border-red-500/30 p-8 rounded-3xl w-full max-w-md shadow-2xl relative">
              <button onClick={() => setShowNukeModal(false)} className="absolute top-4 right-4 text-white/40 hover:text-white cursor-pointer bg-transparent border-none"><X size={20} /></button>
              <h3 className="text-2xl font-serif font-bold text-red-400 mb-2">Delete Entire Vault?</h3>
              <p className="text-white/60 text-sm mb-6">This action cannot be undone. All your passwords will be permanently deleted from the database.</p>
              
              <div className="mb-6">
                <label className="block text-white/40 text-[10px] uppercase tracking-widest mb-2 font-display">Confirm Master Password</label>
                <input 
                  type="password" 
                  value={nukePassword} 
                  onChange={e => setNukePassword(e.target.value)} 
                  className="w-full bg-black/20 border border-red-500/30 rounded-xl px-4 py-3 text-white outline-none focus:border-red-500 transition-colors"
                  placeholder="Master password"
                />
              </div>

              <div className="mb-6">
                <label className="block text-white/40 text-[10px] uppercase tracking-widest mb-2 font-display">Type "delete database" to confirm</label>
                <input 
                  type="text" 
                  value={nukeInput} 
                  onChange={e => setNukeInput(e.target.value)} 
                  className="w-full bg-black/20 border border-red-500/30 rounded-xl px-4 py-3 text-white outline-none focus:border-red-500 transition-colors"
                  placeholder="delete database"
                />
              </div>
              
              <div className="flex gap-3">
                <button onClick={() => setShowNukeModal(false)} className="flex-1 px-4 py-3 bg-white/5 hover:bg-white/10 rounded-xl text-white font-display text-xs uppercase tracking-widest transition-colors cursor-pointer">Cancel</button>
                <button 
                  onClick={handleNukeVault} 
                  disabled={nukeInput !== "delete database" || !nukePassword}
                  className="flex-1 px-4 py-3 bg-red-500 hover:bg-red-600 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl text-white font-display text-xs uppercase tracking-widest transition-colors shadow-lg shadow-red-500/20 cursor-pointer"
                >
                  Nuke Vault
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {shareCred && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="w-full max-w-2xl bg-[#0a0a0a]/90 backdrop-blur-xl border border-white/10 p-8 relative max-h-[90vh] overflow-y-auto">
              <button onClick={() => { setShareCred(null); setSharesList([]); }} className="absolute top-6 right-6 text-white/40 hover:text-white cursor-pointer bg-transparent border-none"><X size={20} /></button>
              <h2 className="font-serif text-2xl border-b border-white/10 pb-4 mb-6">Distribute Access</h2>
              {sharesList.length > 0 && (
                <div className="mb-6">
                  <span className="text-white/40 text-[10px] uppercase tracking-widest font-display block mb-3">Active Shares</span>
                  <div className="space-y-2">
                    {sharesList.map((s: any) => (
                      <div key={s.id} className="flex items-center justify-between p-3 border border-white/10 bg-white/5">
                        <div>
                          <span className="text-white/80 text-sm font-mono">{s.email}</span>
                          <span className="ml-3 text-white/40 text-[10px] uppercase tracking-widest font-display">{s.access_level}</span>
                          {s.expires_at && <span className="ml-3 text-amber-400/60 text-[10px] font-display">Expires {new Date(s.expires_at).toLocaleDateString()}</span>}
                        </div>
                        <button onClick={() => revokeShare(shareCred.id, s.id)} className="text-white/30 hover:text-red-400 transition-colors bg-transparent border-none cursor-pointer"><Trash2 size={14} /></button>
                      </div>
                    ))}
                  </div>
                  <div className="my-6 border-t border-white/10" />
                </div>
              )}
              <span className="text-white/40 text-[10px] uppercase tracking-widest font-display block mb-4">Grant New Access</span>
              <ShareCredentialForm credential={shareCred} onSuccess={() => { openShareModal(shareCred); toast.success("Access granted"); }} />
            </motion.div>
          </div>
        )}

        {historyCredId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="w-full max-w-2xl bg-[#0a0a0a]/90 backdrop-blur-xl border border-white/10 p-8 relative max-h-[90vh] overflow-y-auto">
              <button onClick={() => { setHistoryCredId(null); setHistoryData([]); }} className="absolute top-6 right-6 text-white/40 hover:text-white cursor-pointer bg-transparent border-none"><X size={20} /></button>
              <h2 className="font-serif text-2xl border-b border-white/10 pb-4 mb-6">Version History</h2>
              {historyData.length === 0 ? (
                <p className="text-white/40 italic font-serif">No version history yet. History is captured on every edit.</p>
              ) : (
                <div className="space-y-4">
                  {historyData.map((h: any, i: number) => (
                    <div key={h.id} className="border border-white/10 p-4 bg-white/5">
                      <div className="flex justify-between items-center mb-3">
                        <span className="text-white/40 font-display text-[10px] uppercase tracking-widest">Version {historyData.length - i}</span>
                        <div className="text-right">
                          <span className="text-white/60 text-xs font-display block">{new Date(h.changed_at).toLocaleString()}</span>
                          {h.changed_by && <span className="text-white/30 text-[10px] font-mono">{h.changed_by}</span>}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        {h.data && Object.entries(h.data).map(([key, val]: [string, any]) => {
                          const isSensitive = ["password", "api_key", "secret_key"].includes(key);
                          const hKey = `${h.id}-${key}`;
                          return (
                            <div key={key}>
                              <span className="text-white/30 text-[10px] uppercase tracking-widest block mb-1">{key}</span>
                              {isSensitive ? (
                                <div className="flex items-center gap-2">
                                  <span onClick={() => toggleRevealH(hKey)} className="text-white/70 font-mono text-sm cursor-pointer hover:text-indigo-300 transition-colors">{revealedHistory.has(hKey) ? String(val) : "••••••••"}</span>
                                  <button onClick={() => toggleRevealH(hKey)} className="text-white/30 hover:text-white bg-transparent border-none cursor-pointer">{revealedHistory.has(hKey) ? <EyeOff size={12} /> : <Eye size={12} />}</button>
                                  <button onClick={() => copyToClipboard(String(val))} className="text-white/30 hover:text-white bg-transparent border-none cursor-pointer"><Copy size={12} /></button>
                                </div>
                              ) : (
                                <span className="text-white/70 text-sm break-words">{String(val)}</span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      </div> {/* close flex-1 */}
      {(filterCategory || filterClient) && (
        <div className="mt-8">
          <button onClick={() => navigate("/")} className="text-white/40 hover:text-white font-display text-xs uppercase tracking-widest transition-colors bg-transparent border-none cursor-pointer">? Back to Full Vault</button>
        </div>
      )}
    </div>
  );
}
