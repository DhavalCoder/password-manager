import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Briefcase, Plus, X } from 'lucide-react';
import toast from 'react-hot-toast';

export default function Clients() {
  const [clients, setClients] = useState<any[]>([]);
  const [openAdd, setOpenAdd] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    toast.success(`Client ${newName} created!`);
    setClients([...clients, { id: Date.now(), name: newName, description: newDesc }]);
    setOpenAdd(false);
    setNewName('');
    setNewDesc('');
  };

  return (
    <div className="w-full">
      <AnimatePresence>
        {openAdd && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center z-50 p-4">
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="bg-slate-900/90 border border-white/20 p-8 rounded-3xl w-full max-w-md shadow-2xl relative">
              <button onClick={() => setOpenAdd(false)} className="absolute top-4 right-4 text-white/40 hover:text-white cursor-pointer bg-transparent border-none"><X size={20} /></button>
              <h3 className="text-2xl font-serif font-bold text-white mb-6">Add Client</h3>
              
              <form onSubmit={handleAdd} className="space-y-4">
                <div>
                  <label className="block text-white/40 text-[10px] uppercase tracking-widest mb-2 font-display">Client Name</label>
                  <input type="text" required value={newName} onChange={e => setNewName(e.target.value)} className="w-full bg-black/20 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-indigo-500 transition-colors" placeholder="Acme Corp" />
                </div>
                <div>
                  <label className="block text-white/40 text-[10px] uppercase tracking-widest mb-2 font-display">Description</label>
                  <input type="text" value={newDesc} onChange={e => setNewDesc(e.target.value)} className="w-full bg-black/20 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:border-indigo-500 transition-colors" placeholder="Marketing Agency" />
                </div>
                
                <button type="submit" className="w-full mt-4 py-3 bg-gradient-to-r from-blue-500 to-purple-500 hover:from-blue-400 hover:to-purple-400 rounded-xl text-white font-display text-xs uppercase tracking-widest transition-all cursor-pointer shadow-lg shadow-purple-500/20">
                  Save Client
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <div className="mb-12 border-b border-white/10 pb-6 flex justify-between items-end flex-wrap gap-4">
        <div>
          <span className="text-white/50 tracking-[0.2em] text-[10px] uppercase font-display block">Portfolio</span>
          <h2 className="text-4xl font-serif bg-gradient-to-r from-blue-400 to-purple-400 text-transparent bg-clip-text">Clients</h2>
        </div>
        <button onClick={() => setOpenAdd(true)} className="bg-gradient-to-r from-blue-500 to-purple-500 hover:from-blue-400 hover:to-purple-400 border-none px-6 py-3 rounded-full text-xs font-display uppercase tracking-widest transition-all text-white flex items-center gap-2 cursor-pointer shadow-lg hover:shadow-purple-500/50">
          <Plus size={14} /> Add Client
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {clients.map(c => (
          <div key={c.id} className="group flex flex-col justify-between relative p-6 border border-white/20 bg-white/10 backdrop-blur-xl hover:bg-white/20 transition-all cursor-default min-h-[160px] rounded-3xl shadow-xl">
            <div>
              <h3 className="font-serif text-2xl font-bold text-white tracking-tight mb-2">{c.name}</h3>
              <p className="text-white/60 text-sm">{c.description}</p>
            </div>
          </div>
        ))}
        
        {clients.length === 0 && (
          <div className="col-span-full py-12 text-center border border-dashed border-white/20 rounded-3xl bg-white/5">
            <Briefcase size={32} className="mx-auto text-white/20 mb-4" />
            <h3 className="text-white/60 font-serif text-xl mb-2">No clients added</h3>
            <p className="text-white/40 text-sm">Organize your passwords by client.</p>
          </div>
        )}
      </div>
    </div>
  );
}
