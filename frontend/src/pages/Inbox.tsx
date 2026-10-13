import React, { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { motion, AnimatePresence, useMotionValue, useSpring, useTransform } from "framer-motion";
import { Zap, Copy, Eye, EyeOff, ExternalLink, Inbox as InboxIcon, Key, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import { useAuth } from "../context/AuthContext";
import { decryptWithPrivateKey, decryptItemDataV2 } from "../lib/crypto";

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
      className="group flex flex-col justify-between relative p-6 border border-white/20 bg-white/10 backdrop-blur-xl hover:bg-white/20 transition-all cursor-default min-h-[300px] rounded-3xl shadow-xl">
      {children}
      <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/20 blur-[50px] opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
    </motion.div>
  );
}

export default function Inbox() {
  const [shares, setShares] = useState<any[]>([]);
  const [revealedCreds, setRevealedCreds] = useState<Set<string>>(new Set());
  const { privateKey } = useAuth();

  const toggleReveal = (cid: string) => setRevealedCreds(prev => { const n = new Set(prev); n.has(cid) ? n.delete(cid) : n.add(cid); return n; });
  const copyToClipboard = (text: string) => { navigator.clipboard.writeText(text); toast.success("Copied to clipboard"); };

  const loadShares = async () => {
    if (!privateKey) return;
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      
      const { data, error } = await supabase.from('credential_shares').select('id, sender_id, encrypted_item_data, wrapped_item_key, created_at, profiles!sender_id(email)').eq('recipient_id', user.id);
      if (error) throw error;
      
      const decryptedShares = await Promise.all(data.map(async (share: any) => {
        try {
          // 1. Decrypt the Item Key using our RSA Private Key
          const itemKeyBase64 = await decryptWithPrivateKey(privateKey, share.wrapped_item_key);
          const rawItemKey = new Uint8Array(atob(itemKeyBase64).split('').map(c => c.charCodeAt(0)));
          const itemKey = await window.crypto.subtle.importKey("raw", rawItemKey, "AES-GCM", false, ["decrypt"]);
          
          // 2. Decrypt the payload using the Item Key
          const rawData = await decryptItemDataV2(share.encrypted_item_data, itemKey);
          const parsed = JSON.parse(rawData);
          
          return {
            id: share.id,
            senderEmail: share.profiles?.email || 'Unknown',
            createdAt: share.created_at,
            data: parsed
          };
        } catch (decErr) {
          console.error("Failed to decrypt share", share.id, decErr);
          return null;
        }
      }));
      
      setShares(decryptedShares.filter(Boolean));
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "Failed to load inbox");
    }
  };

  useEffect(() => { loadShares(); }, [privateKey]);

  const handleMagicOpen = (cred: any) => {
    if (cred.data?.password) {
      copyToClipboard(cred.data.password);
    }
    if (cred.data?.url) {
      const url = cred.data.url.startsWith('http') ? cred.data.url : `https://${cred.data.url}`;
      window.open(url, '_blank');
    }
  };

  const handleDismiss = async (shareId: string) => {
    if (!confirm("Remove this share from your inbox?")) return;
    try {
      const { error } = await supabase.from('credential_shares').delete().eq('id', shareId);
      if (error) throw error;
      toast.success("Share removed");
      loadShares();
    } catch (e: any) {
      toast.error(e.message || "Failed to remove share");
    }
  };

  if (!privateKey) {
    return (
      <div className="w-full flex items-center justify-center p-12 text-white/50">
        Waiting for Vault decryption...
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="mb-12 border-b border-white/10 pb-6 flex justify-between items-end">
        <div className="flex items-center gap-4">
          <InboxIcon size={32} className="text-white/50" />
          <div>
            <span className="text-white/50 tracking-[0.2em] text-[10px] uppercase font-display block">Shared with You</span>
            <h2 className="text-4xl font-serif bg-gradient-to-r from-blue-400 to-purple-400 text-transparent bg-clip-text">Inbox</h2>
          </div>
        </div>
      </div>

      {shares.length === 0 && <p className="text-white/40 italic font-serif text-xl">No credentials have been shared with you.</p>}

      <motion.div layout className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <AnimatePresence>
          {shares.map(share => (
            <TiltCard key={share.id} layoutId={share.id}>
              <div className="relative z-10 flex-1">
                <div className="flex justify-between items-start mb-6">
                  <div className="flex-1">
                    <span className="text-white/40 font-display text-[10px] uppercase tracking-[0.2em] block mb-2">From: {share.senderEmail}</span>
                    <h3 className="font-serif text-3xl font-bold bg-gradient-to-r from-cyan-400 to-blue-400 text-transparent bg-clip-text tracking-tight">{share.data?.title || 'Shared Item'}</h3>
                  </div>
                  <button 
                    onClick={() => handleMagicOpen(share)}
                    className="ml-4 bg-gradient-to-r from-blue-500 to-indigo-500 hover:from-blue-400 hover:to-indigo-400 text-white px-4 py-2 rounded-full flex items-center gap-2 text-xs font-bold uppercase tracking-wider transition-all shadow-lg hover:shadow-indigo-500/50 cursor-pointer"
                    title="Copy Password & Open URL"
                  >
                    <Zap size={14} />
                    Magic Open
                  </button>
                </div>

                <div className="space-y-4 relative z-10 mt-6">
                  {share.data?.username && (
                    <div>
                      <span className="text-white/30 text-[10px] uppercase tracking-widest block mb-1">Identity</span>
                      <div className="flex items-center gap-2">
                        <span className="text-white/80 font-mono tracking-wide truncate block">{share.data.username}</span>
                        <button onClick={() => copyToClipboard(share.data.username)} className="text-white/30 hover:text-white cursor-pointer bg-transparent border-none transition-colors"><Copy size={12} /></button>
                      </div>
                    </div>
                  )}

                  {share.data?.password && (
                    <div>
                      <span className="text-white/30 text-[10px] uppercase tracking-widest block mb-1">Password</span>
                      <div className="flex items-center gap-2">
                        <div onClick={() => toggleReveal(share.id)} className="text-white/80 font-mono tracking-widest truncate block cursor-pointer hover:text-indigo-300 transition-colors" title="Click to reveal">
                          {revealedCreds.has(share.id) ? share.data.password : "••••••••"}
                        </div>
                        <button onClick={() => toggleReveal(share.id)} className="text-white/30 hover:text-white cursor-pointer bg-transparent border-none transition-colors">
                          {revealedCreds.has(share.id) ? <EyeOff size={12} /> : <Eye size={12} />}
                        </button>
                        <button onClick={() => copyToClipboard(share.data.password)} className="text-white/30 hover:text-white cursor-pointer bg-transparent border-none transition-colors"><Copy size={12} /></button>
                      </div>
                    </div>
                  )}

                  {share.data?.url && (
                    <div>
                      <span className="text-white/30 text-[10px] uppercase tracking-widest block mb-1">Access URL</span>
                      <a href={share.data.url.startsWith('http') ? share.data.url : `https://${share.data.url}`} target="_blank" rel="noreferrer" className="text-indigo-400/80 hover:text-indigo-300 truncate block hover:underline font-mono text-sm flex items-center gap-1">
                        {share.data.url}
                        <ExternalLink size={10} />
                      </a>
                    </div>
                  )}

                  {share.data?.notes && (
                    <div>
                      <span className="text-white/30 text-[10px] uppercase tracking-widest block mb-1">Notes</span>
                      <span className="text-white/60 text-xs block whitespace-normal break-words">{share.data.notes}</span>
                    </div>
                  )}
                </div>
              </div>
              
              <div className="mt-8 pt-4 border-t border-white/10 flex justify-end gap-3 opacity-0 group-hover:opacity-100 transition-opacity duration-300 relative z-10">
                <button onClick={() => handleDismiss(share.id)} title="Dismiss Share" className="text-white/40 hover:text-red-500 cursor-pointer transition-colors bg-transparent border-none flex items-center justify-center p-1"><Trash2 size={16} /></button>
              </div>
            </TiltCard>
          ))}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
