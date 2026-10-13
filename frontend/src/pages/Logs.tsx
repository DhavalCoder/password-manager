import { useEffect, useState } from 'react';
import {
  Activity, Copy, Download, Eye, FilePlus2, History, KeyRound, LogIn, Pencil, Share2, Trash2, Upload, Users,
  type LucideIcon,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { Card, EmptyState, PageHeader, Skeleton } from '../components/ui';

interface LogRow {
  id: string;
  action: string;
  details: Record<string, unknown> | null;
  created_at: string;
}

/** Picks an icon (and its motion) from the wording of the logged action. */
const ACTION_ICONS: [RegExp, LucideIcon, string][] = [
  [/export/i, Download, 'text-amber-200 bg-amber-400/10'],
  [/import/i, Upload, 'text-trust-300 bg-trust-400/10'],
  [/delete|trash|revok|remov/i, Trash2, 'text-red-300 bg-red-400/10'],
  [/shar/i, Share2, 'text-trust-300 bg-trust-400/10'],
  [/copy|copied/i, Copy, 'text-slate-300 bg-white/[0.06]'],
  [/reveal|view/i, Eye, 'text-slate-300 bg-white/[0.06]'],
  [/restor|history/i, History, 'text-secure-300 bg-secure-400/10'],
  [/edit|updat|renam/i, Pencil, 'text-slate-300 bg-white/[0.06]'],
  [/add|creat|sav/i, FilePlus2, 'text-secure-300 bg-secure-400/10'],
  [/team|member|invit/i, Users, 'text-trust-300 bg-trust-400/10'],
  [/password|key|unlock/i, KeyRound, 'text-secure-300 bg-secure-400/10'],
  [/login|sign/i, LogIn, 'text-slate-300 bg-white/[0.06]'],
];

function iconFor(action: string): [LucideIcon, string] {
  const hit = ACTION_ICONS.find(([re]) => re.test(action));
  return hit ? [hit[1], hit[2]] : [Activity, 'text-slate-300 bg-white/[0.06]'];
}

const dayLabel = (d: Date) => {
  const today = new Date();
  const yesterday = new Date(today.getTime() - 86_400_000);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
};

/** "imported: 12 · failed: 0" instead of raw JSON. */
const describeDetails = (details: LogRow['details']) =>
  Object.entries(details ?? {})
    .filter(([, v]) => v !== null && v !== undefined && v !== '' && typeof v !== 'object')
    .map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`)
    .join(' · ');

export default function Logs() {
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    supabase
      .from('audit_logs')
      .select('id, action, details, created_at')
      .order('created_at', { ascending: false })
      .limit(50)
      .then(({ data, error }) => {
        if (error) {
          console.error('Failed to fetch logs', error);
          setFailed(true);
        } else {
          setLogs((data as LogRow[]) || []);
        }
        setLoading(false);
      });
  }, []);

  // Group consecutive entries by calendar day.
  const groups: { day: string; rows: LogRow[] }[] = [];
  for (const log of logs) {
    const day = dayLabel(new Date(log.created_at));
    if (groups[groups.length - 1]?.day !== day) groups.push({ day, rows: [] });
    groups[groups.length - 1].rows.push(log);
  }

  return (
    <div className="w-full">
      <PageHeader eyebrow="Audit trail" title="Activity" icon={Activity} description="Your last 50 vault actions: what was added, revealed, copied, shared or exported, and when." />

      {loading ? (
        <div className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)}</div>
      ) : failed ? (
        <EmptyState icon={Activity} title="Couldn't load activity" description="Check your connection and reload the page." />
      ) : logs.length === 0 ? (
        <EmptyState icon={Activity} title="No activity yet" description="When you add, edit, share or export items, it shows up here." />
      ) : (
        <div className="space-y-8">
          {groups.map((group) => (
            <section key={group.day}>
              <h2 className="m-0 mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">{group.day}</h2>
              <Card className="divide-y divide-white/[0.06] overflow-hidden">
                {group.rows.map((log) => {
                  const [Icon, tone] = iconFor(log.action);
                  const details = describeDetails(log.details);
                  return (
                    <div key={log.id} className="group flex items-center gap-4 px-4 py-3.5 transition-colors duration-150 hover:bg-white/[0.03]">
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tone}`}>
                        <Icon size={16} aria-hidden="true" data-anim="pop" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="m-0 text-sm font-medium text-white">{log.action}</p>
                        {details && <p className="m-0 mt-0.5 truncate text-xs text-slate-400">{details}</p>}
                      </div>
                      <time dateTime={log.created_at} className="shrink-0 text-xs tabular-nums text-slate-400">
                        {new Date(log.created_at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
                      </time>
                    </div>
                  );
                })}
              </Card>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
