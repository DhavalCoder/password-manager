import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { decryptItemDataV2, universalDecrypt } from '../lib/crypto';
import zxcvbn from 'zxcvbn';
import { ShieldAlert, ShieldCheck, AlertTriangle, Key, ExternalLink, ArrowLeft, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';

export default function Security() {
  const { vaultKey, rawMasterPassword } = useAuth();
  const [analyzed, setAnalyzed] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState(0);

  const checkPwned = async (password: string) => {
    if (!password) return 0;
    try {
      const buffer = new TextEncoder().encode(password);
      const hashBuffer = await window.crypto.subtle.digest('SHA-1', buffer);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
      
      const prefix = hashHex.slice(0, 5);
      const suffix = hashHex.slice(5);
      
      const res = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`);
      const text = await res.text();
      
      const lines = text.split('\n');
      for (const line of lines) {
        const [lineSuffix, count] = line.split(':');
        if (lineSuffix === suffix) {
          return parseInt(count.trim(), 10);
        }
      }
      return 0;
    } catch (e) {
      console.error("HIBP Error", e);
      return 0;
    }
  };

  const loadAndAnalyze = async () => {
    try {
      setLoading(true);
      setProgress(0);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data, error } = await supabase.from('credentials').select('*').eq('owner_id', user.id).is('deleted_at', null);
      if (error) throw error;
      
      const results = [];
      const passCounts = new Map<string, number>();

      for (let i = 0; i < (data || []).length; i++) {
        const c = data[i];
        let plainPassword = '';
        let plainTitle = 'Unknown';
        
        if (c.enc_version === 2 && vaultKey) {
          if (c.encrypted_title) plainTitle = await decryptItemDataV2(c.encrypted_title, vaultKey);
          if (c.encrypted_password) plainPassword = await decryptItemDataV2(c.encrypted_password, vaultKey);
        } else if (vaultKey && rawMasterPassword) {
          if (c.title) plainTitle = c.title; // fallback
          if (c.password_hash) {
            const pwdResult = await universalDecrypt(c.password_hash, vaultKey, rawMasterPassword);
            plainPassword = pwdResult.plaintext;
          }
        }
        
        if (plainPassword) {
          passCounts.set(plainPassword, (passCounts.get(plainPassword) || 0) + 1);
        }
        
        results.push({
          id: c.id,
          title: plainTitle,
          password: plainPassword,
          pwnedCount: 0,
          strength: plainPassword ? zxcvbn(plainPassword).score : 0,
          isReused: false
        });
        setProgress(Math.round(((i + 1) / (data || []).length) * 50)); // First 50% is decryption
      }

      // Check HIBP and Reused
      for (let i = 0; i < results.length; i++) {
        const r = results[i];
        if (r.password) {
          r.isReused = (passCounts.get(r.password) || 0) > 1;
          r.pwnedCount = await checkPwned(r.password);
        }
        setProgress(50 + Math.round(((i + 1) / results.length) * 50));
      }

      setAnalyzed(results);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (vaultKey) loadAndAnalyze();
  }, [vaultKey]);

  if (!vaultKey) {
    return (
      <div className="min-h-screen flex items-center justify-center p-8 bg-[#030303] text-white">
        <div className="text-center max-w-md">
          <ShieldAlert size={48} className="text-red-500 mx-auto mb-4" />
          <h2 className="text-2xl font-serif mb-2">Vault Locked</h2>
          <p className="text-white/60 mb-6">You must unlock your vault on the Dashboard before running a security scan.</p>
          <Link to="/" className="inline-flex items-center gap-2 px-6 py-3 bg-white/10 hover:bg-white/20 rounded-xl transition-colors font-display uppercase tracking-widest text-xs">
            <ArrowLeft size={16} /> Back to Vault
          </Link>
        </div>
      </div>
    );
  }

  const pwned = analyzed.filter(a => a.pwnedCount > 0);
  const weak = analyzed.filter(a => a.strength < 3 && a.pwnedCount === 0);
  const reused = analyzed.filter(a => a.isReused);

  return (
    <div className="min-h-screen bg-[#030303] text-white p-6 md:p-12 font-sans selection:bg-indigo-500/30">
      <div className="max-w-5xl mx-auto">
        <div className="flex justify-between items-center mb-12">
          <div>
            <Link to="/" className="inline-flex items-center gap-2 text-white/40 hover:text-white mb-4 transition-colors font-display uppercase tracking-widest text-[10px]">
              <ArrowLeft size={12} /> Back to Vault
            </Link>
            <h1 className="text-4xl font-serif font-bold tracking-tight">Security Dashboard</h1>
            <p className="text-white/50 mt-2 max-w-xl">We analyze your passwords locally in your browser. Breach checks use strict k-anonymity (sending only a 5-character hash prefix) to ensure your passwords never leave your device.</p>
          </div>
          <button onClick={loadAndAnalyze} disabled={loading} className="px-6 py-3 bg-indigo-500 hover:bg-indigo-600 disabled:opacity-50 rounded-xl font-display uppercase tracking-widest text-xs flex items-center gap-2 transition-all shadow-lg shadow-indigo-500/20 cursor-pointer">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            {loading ? 'Scanning...' : 'Rescan'}
          </button>
        </div>

        {loading ? (
          <div className="text-center py-20">
            <div className="w-64 h-2 bg-white/10 rounded-full mx-auto mb-4 overflow-hidden">
              <div className="h-full bg-indigo-500 transition-all duration-300" style={{ width: `${progress}%` }} />
            </div>
            <p className="text-white/60 font-display uppercase tracking-widest text-xs">Analyzing Vault ({progress}%)</p>
          </div>
        ) : (
          <div className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-red-500/10 border border-red-500/30 p-6 rounded-3xl">
                <ShieldAlert className="text-red-400 mb-4" size={32} />
                <h3 className="text-4xl font-bold font-serif mb-1 text-red-400">{pwned.length}</h3>
                <p className="text-red-400/60 font-display uppercase tracking-widest text-[10px]">Compromised Passwords</p>
              </div>
              <div className="bg-orange-500/10 border border-orange-500/30 p-6 rounded-3xl">
                <AlertTriangle className="text-orange-400 mb-4" size={32} />
                <h3 className="text-4xl font-bold font-serif mb-1 text-orange-400">{weak.length}</h3>
                <p className="text-orange-400/60 font-display uppercase tracking-widest text-[10px]">Weak Passwords</p>
              </div>
              <div className="bg-yellow-500/10 border border-yellow-500/30 p-6 rounded-3xl">
                <Key className="text-yellow-400 mb-4" size={32} />
                <h3 className="text-4xl font-bold font-serif mb-1 text-yellow-400">{reused.length}</h3>
                <p className="text-yellow-400/60 font-display uppercase tracking-widest text-[10px]">Reused Passwords</p>
              </div>
            </div>

            {pwned.length === 0 && weak.length === 0 && reused.length === 0 && (
              <div className="text-center py-16 bg-green-500/5 border border-green-500/20 rounded-3xl">
                <ShieldCheck size={48} className="text-green-500 mx-auto mb-4" />
                <h3 className="text-2xl font-serif text-green-400 mb-2">Your vault is in great shape!</h3>
                <p className="text-green-400/60">No weak, reused, or compromised passwords found.</p>
              </div>
            )}

            {pwned.length > 0 && (
              <div>
                <h3 className="text-red-400 font-display uppercase tracking-widest text-sm mb-4 flex items-center gap-2"><ShieldAlert size={16} /> Pwned Passwords (Change Immediately)</h3>
                <div className="bg-white/5 border border-white/10 rounded-2xl overflow-hidden">
                  {pwned.map((a, i) => (
                    <div key={i} className="p-4 border-b border-white/10 last:border-0 flex justify-between items-center">
                      <span className="font-bold">{a.title}</span>
                      <span className="text-red-400 text-xs font-mono bg-red-400/10 px-3 py-1 rounded-full">Exposed {a.pwnedCount.toLocaleString()} times</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {weak.length > 0 && (
              <div>
                <h3 className="text-orange-400 font-display uppercase tracking-widest text-sm mb-4 flex items-center gap-2"><AlertTriangle size={16} /> Weak Passwords</h3>
                <div className="bg-white/5 border border-white/10 rounded-2xl overflow-hidden">
                  {weak.map((a, i) => (
                    <div key={i} className="p-4 border-b border-white/10 last:border-0 flex justify-between items-center">
                      <span className="font-bold">{a.title}</span>
                      <span className="text-orange-400 text-xs font-mono bg-orange-400/10 px-3 py-1 rounded-full">Score: {a.strength}/4</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            
            {reused.length > 0 && (
              <div>
                <h3 className="text-yellow-400 font-display uppercase tracking-widest text-sm mb-4 flex items-center gap-2"><Key size={16} /> Reused Passwords</h3>
                <div className="bg-white/5 border border-white/10 rounded-2xl overflow-hidden">
                  {reused.map((a, i) => (
                    <div key={i} className="p-4 border-b border-white/10 last:border-0">
                      <span className="font-bold">{a.title}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
