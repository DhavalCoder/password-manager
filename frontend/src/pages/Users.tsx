import React, { useEffect, useState } from 'react';
import { supabase, logActivity } from '../lib/supabase';
import { motion, AnimatePresence } from 'framer-motion';
import { Users as UsersIcon, Plus, Trash2, X } from 'lucide-react';
import toast from 'react-hot-toast';

export default function Users() {
  const [users, setUsers] = useState<any[]>([]);
  const [openAdd, setOpenAdd] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [loading, setLoading] = useState(false);

  const loadData = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data, error } = await supabase
        .from('team_members')
        .select('*')
        .eq('vault_owner_id', user.id);
        
      if (error && error.code !== '42P01') throw error; // Ignore table not found if they haven't run SQL yet
      setUsers(data || []);
    } catch (err: any) {
      console.error(err);
    }
  };

  useEffect(() => { loadData(); }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not logged in");

      const { error } = await supabase
        .from('team_members')
        .insert({ vault_owner_id: user.id, member_email: newEmail.toLowerCase() });
        
      if (error) throw error;

      // Log the activity!
      await logActivity('Invited User', 'user', undefined, { email: newEmail.toLowerCase() });

      // Silently send the invite email using our secure Supabase Edge Function!
      try {
        const { error: emailError } = await supabase.functions.invoke('send-invite', {
          body: {
            to: newEmail.toLowerCase(),
            subject: "You've been invited to VaultGuru!",
            html: `
              <div style="font-family: sans-serif; max-w-[600px] margin: 0 auto; padding: 20px; background-color: #0a0a0a; color: white; border-radius: 12px; border: 1px solid #333;">
                <h1 style="color: #a855f7;">VaultGuru Invite</h1>
                <p>Hello!</p>
                <p>You have been granted secure access to a VaultGuru password vault.</p>
                <a href="https://valutguru.web.app/login" style="display: inline-block; padding: 12px 24px; background-color: #8b5cf6; color: white; text-decoration: none; border-radius: 6px; margin: 20px 0;">Sign In with Google</a>
                <p><i>Note: The vault owner will need to securely share the Master Vault Key with you in person to unlock the passwords.</i></p>
              </div>
            `
          }
        });
        if (emailError) throw emailError;
      } catch (emailErr) {
        console.warn("Edge function failed.", emailErr);
        toast.error("Automated email failed. Opening your mail app...", { icon: '⚠️' });
        const subject = encodeURIComponent("You've been invited to my VaultGuru!");
        const body = encodeURIComponent(`I just granted you access to my secure password vault.\n\n1. Go to https://valutguru.web.app\n2. Sign in with Google using this email address: ${newEmail}\n3. I will text you the Master Vault Key so you can unlock the passwords!\n\nSee you in the vault!`);
        window.location.href = `mailto:${newEmail}?subject=${subject}&body=${body}`;
      }

      toast.success(`Access granted to ${newEmail}!`);
      setOpenAdd(false);
      setNewEmail('');
      loadData();
    } catch (err: any) {
      if (err.code === '23505') toast.error("User is already in your team!");
      else toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRemove = async (email: string) => {
    try {
      const { error } = await supabase.from('team_members').delete().eq('member_email', email);
      if (error) throw error;
      await logActivity('Revoked Access', 'user', undefined, { email });
      toast.success("User removed");
      loadData();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  return (
    <div className="w-full">
      <AnimatePresence>
        {openAdd && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center z-50 p-4">
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="bg-slate-900/90 border border-white/20 p-8 rounded-3xl w-full max-w-md shadow-2xl relative">
              <button onClick={() => setOpenAdd(false)} className="absolute top-4 right-4 text-white/40 hover:text-white cursor-pointer bg-transparent border-none"><X size={20} /></button>
              <h3 className="text-2xl font-serif font-bold text-white mb-6">Invite User</h3>
              
              <form onSubmit={handleAdd} className="space-y-4">
                <div>
                  <label className="block text-white/40 text-[10px] uppercase tracking-widest mb-2 font-display">Email Address</label>
                  <input type="email" required value={newEmail} onChange={e => setNewEmail(e.target.value)} className="w-full bg-black/20 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-indigo-500 transition-colors" placeholder="colleague@example.com" />
                </div>
                
                <button type="submit" disabled={loading} className="w-full mt-4 py-3 bg-gradient-to-r from-blue-500 to-purple-500 hover:from-blue-400 hover:to-purple-400 disabled:opacity-50 rounded-xl text-white font-display text-xs uppercase tracking-widest transition-all cursor-pointer shadow-lg shadow-purple-500/20">
                  {loading ? 'Sending...' : 'Send Invite'}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <div className="mb-12 border-b border-white/10 pb-6 flex justify-between items-end flex-wrap gap-4">
        <div>
          <span className="text-white/50 tracking-[0.2em] text-[10px] uppercase font-display block">Team Management</span>
          <h2 className="text-4xl font-serif bg-gradient-to-r from-blue-400 to-purple-400 text-transparent bg-clip-text">Users</h2>
        </div>
        <button onClick={() => setOpenAdd(true)} className="bg-gradient-to-r from-blue-500 to-purple-500 hover:from-blue-400 hover:to-purple-400 border-none px-6 py-3 rounded-full text-xs font-display uppercase tracking-widest transition-all text-white flex items-center gap-2 cursor-pointer shadow-lg hover:shadow-purple-500/50">
          <Plus size={14} /> Invite User
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <div className="group flex flex-col justify-between relative p-6 border border-white/20 bg-white/10 backdrop-blur-xl hover:bg-white/20 transition-all cursor-default min-h-[160px] rounded-3xl shadow-xl">
          <div>
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-400 to-purple-500 flex items-center justify-center mb-4 text-white font-bold font-serif">Me</div>
            <h3 className="font-serif text-xl font-bold text-white tracking-tight">You (Owner)</h3>
          </div>
          <span className="text-white/40 font-display text-[10px] uppercase tracking-widest mt-4 block">Active</span>
        </div>
        
        {users.map(u => (
          <div key={u.id} className="group flex flex-col justify-between relative p-6 border border-white/20 bg-white/5 backdrop-blur-xl hover:bg-white/10 transition-all cursor-default min-h-[160px] rounded-3xl shadow-xl">
            <button onClick={() => handleRemove(u.member_email)} className="absolute top-4 right-4 text-red-500/50 hover:text-red-400 bg-red-500/10 hover:bg-red-500/20 p-2 rounded-full transition-all cursor-pointer opacity-0 group-hover:opacity-100"><Trash2 size={14} /></button>
            <div>
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-500 to-pink-500 flex items-center justify-center mb-4 text-white font-bold font-serif">{u.member_email.charAt(0).toUpperCase()}</div>
              <h3 className="font-serif text-lg font-bold text-white tracking-tight break-all">{u.member_email}</h3>
            </div>
            <span className="text-white/40 font-display text-[10px] uppercase tracking-widest mt-4 block">Invited {new Date(u.created_at).toLocaleDateString()}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
