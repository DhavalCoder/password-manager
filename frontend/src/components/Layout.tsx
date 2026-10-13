import { useEffect, useState } from 'react';
import { Outlet, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity, Briefcase, Building2, Folder, Inbox, KeyRound, Lock, LogOut, Menu, Settings, Shield, ShieldCheck, UserPlus, Users, X,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { VaultGate } from './VaultGate';
import { iconAnim } from './ui/iconAnim';

interface NavItem { path: string; label: string; icon: LucideIcon }

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  { label: 'Vault', items: [
    { path: '/', label: 'All items', icon: KeyRound },
    { path: '/inbox', label: 'Inbox', icon: Inbox },
    { path: '/security', label: 'Security scan', icon: ShieldCheck },
  ] },
  { label: 'Organize', items: [
    { path: '/clients', label: 'Clients', icon: Briefcase },
    { path: '/categories', label: 'Categories', icon: Folder },
  ] },
  { label: 'Team', items: [
    { path: '/vaults', label: 'Teams', icon: Users },
    { path: '/users', label: 'Invite people', icon: UserPlus },
    { path: '/logs', label: 'Activity', icon: Activity },
  ] },
  { label: 'Account', items: [
    { path: '/settings', label: 'Settings', icon: Settings },
    { path: '/admin', label: 'Admin console', icon: Building2 },
  ] },
];

// Mobile bottom bar: at most 5 destinations (UI UX Pro Max navigation rule).
const MOBILE_PRIMARY: NavItem[] = [
  { path: '/', label: 'Vault', icon: KeyRound },
  { path: '/clients', label: 'Clients', icon: Briefcase },
  { path: '/vaults', label: 'Teams', icon: Users },
  { path: '/inbox', label: 'Inbox', icon: Inbox },
];

function SideLink({ item }: { item: NavItem }) {
  return (
    <NavLink
      to={item.path}
      end={item.path === '/'}
      className={({ isActive }) =>
        `group flex items-center gap-3 rounded-lg px-3 h-10 text-sm font-medium no-underline transition-colors duration-150 ${
          isActive ? 'bg-secure-400/10 text-white' : 'text-slate-400 hover:bg-white/[0.05] hover:text-white'
        }`
      }
    >
      {({ isActive }) => (
        <>
          <item.icon size={17} className={isActive ? 'text-secure-300' : 'text-slate-500 group-hover:text-slate-300'} aria-hidden="true" data-anim={iconAnim(item.icon)} />
          {item.label}
        </>
      )}
    </NavLink>
  );
}

export function Layout() {
  const { logout, lock, user, isUnlocked } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);

  // Close the mobile sheet whenever the route changes.
  useEffect(() => { setMoreOpen(false); }, [location.pathname]);

  const signOut = async () => { await logout(); navigate('/login'); };

  return (
    <div className="min-h-screen bg-ink-900 text-slate-100">
      <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 h-72 bg-gradient-to-b from-trust/25 to-transparent" />

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-white/[0.06] bg-ink-950/60 backdrop-blur-xl lg:flex">
        <div className="flex h-16 items-center px-5">
          <NavLink to="/" className="group flex items-center gap-2.5 text-white no-underline font-semibold tracking-tight">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-secure-400 text-secure-950" aria-hidden="true"><Shield size={17} strokeWidth={2.5} data-anim="pop" /></span>
            VaultGuru
          </NavLink>
        </div>
        <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 pb-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="mt-5 first:mt-2">
              <p className="m-0 mb-1.5 px-3 text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">{group.label}</p>
              <div className="space-y-0.5">{group.items.map((item) => <SideLink key={item.path} item={item} />)}</div>
            </div>
          ))}
        </nav>
        <div className="border-t border-white/[0.06] p-3">
          {user?.email && <p className="m-0 truncate px-3 pb-2 text-xs text-slate-400" title={user.email}>{user.email}</p>}
          {isUnlocked && (
            <button onClick={lock} className="group flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-slate-300 hover:bg-white/[0.05] hover:text-white cursor-pointer">
              <Lock size={17} aria-hidden="true" data-anim="shake" /> Lock vault
            </button>
          )}
          <button onClick={signOut} className="group flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-slate-300 hover:bg-red-500/10 hover:text-red-300 cursor-pointer">
            <LogOut size={17} aria-hidden="true" data-anim="nudge" /> Sign out
          </button>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-white/[0.06] bg-ink-900/85 px-4 backdrop-blur-xl lg:hidden">
        <NavLink to="/" className="flex items-center gap-2 text-white no-underline font-semibold">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-secure-400 text-secure-950" aria-hidden="true"><Shield size={15} strokeWidth={2.5} /></span>
          VaultGuru
        </NavLink>
        {isUnlocked && (
          <button onClick={lock} aria-label="Lock vault" className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-300 hover:bg-white/[0.06] cursor-pointer">
            <Lock size={18} />
          </button>
        )}
      </header>

      <main className="relative px-4 pb-28 pt-6 sm:px-6 lg:ml-64 lg:px-10 lg:pb-12 lg:pt-10">
        <div className="mx-auto max-w-6xl">
          <VaultGate>
            <Outlet />
          </VaultGate>
        </div>
      </main>

      {/* Mobile bottom navigation */}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 border-t border-white/[0.06] bg-ink-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
        <div className="grid grid-cols-5">
          {MOBILE_PRIMARY.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) => `group flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium no-underline ${isActive ? 'text-secure-300' : 'text-slate-400'}`}
            >
              <item.icon size={20} aria-hidden="true" data-anim={iconAnim(item.icon)} />
              {item.label}
            </NavLink>
          ))}
          <button
            onClick={() => setMoreOpen(true)}
            aria-expanded={moreOpen}
            className="group flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium text-slate-400 cursor-pointer"
          >
            <Menu size={20} aria-hidden="true" data-anim="pop" /> More
          </button>
        </div>
      </nav>

      {/* Mobile "More" sheet */}
      {moreOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="More navigation">
          <button aria-label="Close menu" onClick={() => setMoreOpen(false)} className="absolute inset-0 bg-ink-950/70 backdrop-blur-sm cursor-pointer" />
          <div className="absolute inset-x-0 bottom-0 rounded-t-3xl border-t border-white/10 bg-ink-800 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <div className="mb-2 flex items-center justify-between px-2">
              <p className="m-0 truncate text-sm text-slate-400">{user?.email}</p>
              <button onClick={() => setMoreOpen(false)} aria-label="Close menu" className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-300 hover:bg-white/[0.06] cursor-pointer"><X size={18} /></button>
            </div>
            <div className="grid grid-cols-1 gap-0.5">
              {NAV_GROUPS.flatMap((g) => g.items).filter((i) => !MOBILE_PRIMARY.some((p) => p.path === i.path)).map((item) => <SideLink key={item.path} item={item} />)}
              <button onClick={signOut} className="group mt-2 flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium text-red-300 hover:bg-red-500/10 cursor-pointer">
                <LogOut size={17} aria-hidden="true" data-anim="nudge" /> Sign out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
