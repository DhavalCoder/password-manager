import React, { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { motion, AnimatePresence } from "framer-motion";
import { Users, Plus, Shield, Key, X, UserPlus } from "lucide-react";
import toast from "react-hot-toast";
import { useAuth } from "../context/AuthContext";
import { generateVaultKey, encryptWithPublicKey, decryptWithPrivateKey, importPublicKey } from "../lib/crypto";

export default function Vaults() {
  const [vaults, setVaults] = useState<any[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [newVaultName, setNewVaultName] = useState("");
  const [activeVault, setActiveVault] = useState<any>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [showInvite, setShowInvite] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const { user, privateKey } = useAuth();

  const loadVaults = async () => {
    try {
      const { data, error } = await supabase.from('shared_vaults').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      setVaults(data || []);
    } catch (e: any) {
      toast.error("Failed to load vaults");
    }
  };

  useEffect(() => { loadVaults(); }, []);

  const handleCreateVault = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVaultName.trim() || !user || !privateKey) return;

    try {
      // 1. Generate a new SharedVaultKey (AES-GCM 256)
      const sharedVaultKey = await generateVaultKey();
      
      // 2. Export and encrypt the SharedVaultKey with the creator's RSA Public Key
      const { data: profile } = await supabase.from('profiles').select('public_key').eq('id', user.id).single();
      if (!profile || !profile.public_key) throw new Error("Could not load your public key");
      
      const pubKey = await importPublicKey(profile.public_key);
      const exportedItemKey = await window.crypto.subtle.exportKey("raw", sharedVaultKey);
      const itemKeyBase64 = btoa(String.fromCharCode(...new Uint8Array(exportedItemKey)));
      const wrappedVaultKey = await encryptWithPublicKey(pubKey, itemKeyBase64);

      // 3. Create the vault and its owner membership atomically. Direct owner
      // inserts are intentionally blocked by RLS to prevent role forgery.
      const { error: createError } = await supabase.rpc('create_shared_vault', {
        p_name: newVaultName.trim(),
        p_wrapped_vault_key: wrappedVaultKey
      });
      if (createError) throw createError;

      toast.success("Shared Vault Created!");
      setShowCreate(false);
      setNewVaultName("");
      loadVaults();
    } catch (e: any) {
      toast.error(e.message || "Failed to create vault");
    }
  };

  const loadMembers = async (vaultId: string) => {
    const { data } = await supabase.from('vault_members').select('id, role, profiles!user_id(email)').eq('vault_id', vaultId);
    if (data) setMembers(data);
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeVault || !privateKey) return;

    try {
      // 1. Resolve the invited user without exposing the full profile directory.
      const { data: recipientData, error: profileErr } = await supabase
        .rpc('get_sharing_recipient', { p_email: inviteEmail })
        .maybeSingle();
      const profile = recipientData as { id: string; public_key: string } | null;
      if (profileErr || !profile?.public_key) throw new Error(`User ${inviteEmail} not found`);

      // 2. Decrypt the SharedVaultKey using our Private Key
      const { data: myMemberRecord } = await supabase.from('vault_members').select('wrapped_vault_key').eq('vault_id', activeVault.id).eq('user_id', user?.id).single();
      if (!myMemberRecord) throw new Error("Could not find your vault key");

      const itemKeyBase64 = await decryptWithPrivateKey(privateKey, myMemberRecord.wrapped_vault_key);
      
      // 3. Re-encrypt the SharedVaultKey using the recipient's Public Key
      const recipientPubKey = await importPublicKey(profile.public_key);
      const wrappedVaultKey = await encryptWithPublicKey(recipientPubKey, itemKeyBase64);

      // 4. Add them to vault_members
      const { error } = await supabase.from('vault_members').insert({
        vault_id: activeVault.id,
        user_id: profile.id,
        role: 'member',
        wrapped_vault_key: wrappedVaultKey
      });
      if (error) throw error;

      toast.success("User added to vault!");
      setShowInvite(false);
      setInviteEmail("");
      loadMembers(activeVault.id);
    } catch (e: any) {
      toast.error(e.message || "Failed to invite user");
    }
  };

  return (
    <div className="w-full">
      <div className="mb-12 border-b border-white/10 pb-6 flex justify-between items-end">
        <div className="flex items-center gap-4">
          <Users size={32} className="text-white/50" />
          <div>
            <span className="text-white/50 tracking-[0.2em] text-[10px] uppercase font-display block">Organization</span>
            <h2 className="text-4xl font-serif bg-gradient-to-r from-teal-400 to-emerald-400 text-transparent bg-clip-text">Shared Vaults</h2>
          </div>
        </div>
        <button onClick={() => setShowCreate(true)} className="px-5 py-2.5 bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-white rounded-xl font-display text-xs uppercase tracking-widest transition-all shadow-lg shadow-emerald-500/20 cursor-pointer flex items-center gap-2">
          <Plus size={16} /> New Vault
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-1 space-y-4">
          {vaults.length === 0 && <p className="text-white/40 italic font-serif">You aren't in any shared vaults yet.</p>}
          {vaults.map(v => (
            <div 
              key={v.id} 
              onClick={() => { setActiveVault(v); loadMembers(v.id); }}
              className={`p-5 rounded-2xl cursor-pointer transition-all border ${activeVault?.id === v.id ? 'bg-white/10 border-emerald-500/50 shadow-lg shadow-emerald-500/10' : 'bg-white/5 border-white/10 hover:bg-white/10'}`}
            >
              <h3 className="text-xl font-serif text-white font-bold mb-1 flex items-center gap-2"><Shield size={16} className="text-emerald-400" /> {v.name}</h3>
              <p className="text-white/40 text-[10px] uppercase tracking-widest font-display">ID: {v.id.split('-')[0]}</p>
            </div>
          ))}
        </div>

        {activeVault && (
          <div className="lg:col-span-2 bg-[#0a0a0a] border border-white/10 rounded-3xl p-8">
            <div className="flex justify-between items-start mb-8 border-b border-white/10 pb-6">
              <div>
                <h3 className="text-3xl font-serif text-white">{activeVault.name}</h3>
                <span className="text-emerald-400/80 text-xs font-mono mt-2 block flex items-center gap-2"><Key size={12} /> End-to-End Encrypted Workspace</span>
              </div>
              <button onClick={() => setShowInvite(true)} className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg font-display text-[10px] uppercase tracking-widest transition-colors cursor-pointer flex items-center gap-2">
                <UserPlus size={14} /> Invite
              </button>
            </div>

            <h4 className="text-white/50 text-[10px] uppercase tracking-[0.2em] font-display mb-4">Vault Members</h4>
            <div className="space-y-3">
              {members.map(m => (
                <div key={m.id} className="flex items-center justify-between p-4 rounded-xl bg-white/5 border border-white/5">
                  <div>
                    <p className="text-white font-mono text-sm">{m.profiles?.email}</p>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-white/30 text-[10px] uppercase tracking-widest font-display px-2 py-1 bg-white/5 rounded-md">{m.role}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <AnimatePresence>
        {showCreate && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="w-full max-w-md bg-[#0a0a0a]/90 backdrop-blur-xl border border-white/10 p-8 relative">
              <button onClick={() => setShowCreate(false)} className="absolute top-4 right-4 text-white/40 hover:text-white cursor-pointer bg-transparent border-none"><X size={20} /></button>
              <h2 className="text-2xl font-serif mb-2 flex items-center gap-3"><Shield className="text-emerald-400" /> Create Shared Vault</h2>
              <p className="text-white/40 text-xs mb-6">A new encryption key will be generated for this vault.</p>
              
              <form onSubmit={handleCreateVault} className="space-y-5">
                <div>
                  <label className="text-xs font-medium text-white/70 block mb-1.5">Vault Name</label>
                  <input required autoFocus type="text" value={newVaultName} onChange={e => setNewVaultName(e.target.value)} className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-white/40 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all text-sm backdrop-blur-sm" placeholder="e.g. Engineering Team" />
                </div>
                <button type="submit" className="w-full py-3.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 text-white font-medium text-sm transition-all shadow-lg shadow-emerald-500/25 mt-6 cursor-pointer">
                  Generate & Create
                </button>
              </form>
            </motion.div>
          </div>
        )}

        {showInvite && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="w-full max-w-md bg-[#0a0a0a]/90 backdrop-blur-xl border border-white/10 p-8 relative">
              <button onClick={() => setShowInvite(false)} className="absolute top-4 right-4 text-white/40 hover:text-white cursor-pointer bg-transparent border-none"><X size={20} /></button>
              <h2 className="text-2xl font-serif mb-2 flex items-center gap-3"><UserPlus className="text-emerald-400" /> Invite to Vault</h2>
              <p className="text-white/40 text-xs mb-6">Their browser will decrypt the Vault Key automatically.</p>
              
              <form onSubmit={handleInvite} className="space-y-5">
                <div>
                  <label className="text-xs font-medium text-white/70 block mb-1.5">User Email</label>
                  <input required autoFocus type="email" value={inviteEmail} onChange={e => setInviteEmail(e.target.value)} className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-white/40 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all text-sm backdrop-blur-sm" placeholder="colleague@example.com" />
                </div>
                <button type="submit" className="w-full py-3.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 text-white font-medium text-sm transition-all shadow-lg shadow-emerald-500/25 mt-6 cursor-pointer">
                  Encrypt & Invite
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
