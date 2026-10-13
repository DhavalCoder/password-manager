import type { LucideIcon } from 'lucide-react';

// --- Animated icons -------------------------------------------------------
// Each icon gets a motion that matches its meaning (index.css, "Animated icons").
// It plays when the surrounding .group is hovered or focused.

export type IconAnim = 'wiggle' | 'bounce' | 'pop' | 'spin' | 'shake' | 'nudge' | 'tilt' | 'rise' | 'draw';

const ICON_ANIMS: Record<string, IconAnim> = {
  Plus: 'spin', Settings: 'spin', RefreshCw: 'spin', RotateCcw: 'spin', History: 'wiggle',
  Trash: 'shake', Trash2: 'shake', Lock: 'shake', LockKeyhole: 'shake', X: 'spin',
  Key: 'wiggle', KeyRound: 'wiggle', Pencil: 'wiggle', PenLine: 'wiggle', Mail: 'wiggle', Bell: 'wiggle',
  Download: 'bounce', Inbox: 'bounce', Upload: 'rise', Send: 'nudge', LogOut: 'nudge', ArrowRight: 'nudge',
  ExternalLink: 'nudge', Share: 'rise', Share2: 'pop', Briefcase: 'tilt', Folder: 'tilt', FolderOpen: 'tilt',
  Activity: 'draw', ShieldCheck: 'pop', ShieldAlert: 'shake', Shield: 'pop',
};

/** The animation for a Lucide icon (by its display name); defaults to a small pop. */
export function iconAnim(Icon: LucideIcon): IconAnim {
  return ICON_ANIMS[Icon.displayName ?? ''] ?? 'pop';
}
