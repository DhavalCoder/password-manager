import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Shield, Key, Users, Folder, Briefcase, Activity, LogOut, Inbox, Lock, ShieldAlert, Settings, UserPlus } from 'lucide-react';
import { motion } from 'framer-motion';
import { VaultGate } from './VaultGate';

const navItems = [
  { path: '/', label: 'Vault', icon: Key },
  { path: '/inbox', label: 'Inbox', icon: Inbox },
  { path: '/vaults', label: 'Teams', icon: Users },
  { path: '/categories', label: 'Categories', icon: Folder },
  { path: '/clients', label: 'Clients', icon: Briefcase },
  { path: '/users', label: 'Members', icon: UserPlus },
  { path: '/security', label: 'Security Scan', icon: ShieldAlert },
  { path: '/logs', label: 'Activity Logs', icon: Activity },
  { path: '/settings', label: 'Settings', icon: Settings },
];

const footerButton = 'w-full flex items-center justify-center md:justify-start gap-3 px-4 py-3 bg-transparent border-none font-display uppercase tracking-widest text-[10px] text-white/40 rounded-lg transition-colors cursor-pointer';

export function Layout() {
  const { logout, lock, user, isUnlocked } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="min-h-screen text-[#f4f3ef] font-sans selection:bg-white/20 flex flex-col md:flex-row relative z-0 pb-20 md:pb-0">
      <motion.nav
        initial={{ x: -100, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
        aria-label="Main"
        className="w-full md:w-64 m-0 md:m-4 md:rounded-3xl border-t md:border border-white/20 bg-[#0b0b10]/90 md:bg-white/10 backdrop-blur-xl md:shadow-2xl flex md:flex-col h-auto md:h-[calc(100vh-2rem)] fixed md:sticky bottom-0 md:top-4 shrink-0 z-40"
      >
        <div className="hidden md:block p-8 pb-8">
          <NavLink to="/" className="text-2xl font-serif tracking-wide text-white no-underline flex items-center gap-3">
            <Shield size={24} /> VaultGuru<span className="text-white/40">.</span>
          </NavLink>
        </div>

        <div className="flex md:flex-col gap-1 px-2 md:px-4 flex-1 items-center md:items-stretch py-2 md:py-0 w-full overflow-x-auto md:overflow-y-auto hide-scrollbar">
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) =>
                `flex flex-col md:flex-row items-center gap-1 md:gap-4 px-3 md:px-4 py-2 md:py-3 rounded-lg font-display uppercase tracking-widest text-[8px] md:text-[10px] transition-all duration-200 min-w-fit no-underline ${
                  isActive ? 'bg-white/10 text-white' : 'text-white/40 hover:text-white hover:bg-white/5'
                }`
              }
            >
              <item.icon size={18} className="md:w-4 md:h-4" />
              <span className="whitespace-nowrap">{item.label}</span>
            </NavLink>
          ))}
        </div>

        <div className="hidden md:block p-4 border-t border-white/10 space-y-1">
          {user?.email && <p className="text-white/40 text-xs truncate px-4 pb-2 m-0" title={user.email}>{user.email}</p>}
          {isUnlocked && (
            <button onClick={lock} className={`${footerButton} hover:text-white hover:bg-white/5`}>
              <Lock size={16} /> Lock Vault
            </button>
          )}
          <button
            onClick={async () => { await logout(); navigate('/login'); }}
            className={`${footerButton} hover:text-red-400 hover:bg-red-500/10`}
          >
            <LogOut size={16} /> Sign Out
          </button>
        </div>
      </motion.nav>

      {/* Mobile top bar: lock / sign out are otherwise unreachable on small screens. */}
      <div className="md:hidden flex items-center justify-between px-4 pt-4">
        <span className="font-serif text-xl text-white flex items-center gap-2"><Shield size={18} /> VaultGuru</span>
        <div className="flex gap-1">
          {isUnlocked && <button onClick={lock} aria-label="Lock vault" className="p-2 text-white/60 bg-transparent border-none cursor-pointer"><Lock size={18} /></button>}
          <button onClick={async () => { await logout(); navigate('/login'); }} aria-label="Sign out" className="p-2 text-white/60 bg-transparent border-none cursor-pointer"><LogOut size={18} /></button>
        </div>
      </div>

      <main className="flex-1 min-w-0 relative z-0 p-4 md:p-12 max-w-[1400px]">
        <VaultGate>
          <Outlet />
        </VaultGate>
      </main>
    </div>
  );
}
