import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { motion } from 'framer-motion';
import { Activity, Clock } from 'lucide-react';
import { PageHeader } from '../components/ui';

export default function Logs() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchLogs = async () => {
      try {
        const { data, error } = await supabase
          .from('audit_logs')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(50);
        
        if (error) throw error;
        setLogs(data || []);
      } catch (err: any) {
        console.error("Failed to fetch logs", err);
      } finally {
        setLoading(false);
      }
    };
    fetchLogs();
  }, []);

  return (
    <div className="w-full">
      <PageHeader eyebrow="Audit trail" title="Activity" icon={Activity} description="Your last 50 vault actions: what was added, revealed, copied, shared or exported, and when." />

      <div className="space-y-4">
        {loading ? (
          <div className="text-slate-400 italic">Loading logs...</div>
        ) : logs.length === 0 ? (
          <div className="py-12 text-center border border-dashed border-white/20 rounded-2xl bg-white/5">
            <Activity size={32} className="mx-auto text-white/20 mb-4" />
            <h3 className="text-slate-300 text-xl mb-2">No activity yet</h3>
            <p className="text-slate-400 text-sm">When you add, edit, or delete passwords, it will appear here.</p>
          </div>
        ) : (
          logs.map((log, index) => (
            <motion.div 
              key={log.id} 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
              className="group flex flex-col md:flex-row md:items-center justify-between p-5 border border-white/10 bg-white/5 backdrop-blur-xl hover:bg-white/10 transition-all rounded-2xl shadow-lg gap-4"
            >
              <div>
                <h4 className="text-white font-bold text-lg">{log.action}</h4>
                <p className="text-slate-300 text-sm font-mono mt-1">{JSON.stringify(log.details)}</p>
              </div>
              <div className="flex items-center gap-2 text-slate-400 text-sm font-semibold whitespace-nowrap">
                <Clock size={12} />
                {new Date(log.created_at).toLocaleString()}
              </div>
            </motion.div>
          ))
        )}
      </div>
    </div>
  );
}
