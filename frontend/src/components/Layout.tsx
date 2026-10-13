import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Shield, Key, Users, Folder, Briefcase, Activity, LogOut, Inbox } from 'lucide-react';
import { motion } from 'framer-motion';

export function Layout() {
  const { logout, user } = useAuth();
  const navigate = useNavigate();

  const navItems = [
    { path: '/', label: 'Vault', icon: Key, roles: ['company', 'client'] },
    { path: '/inbox', label: 'Inbox', icon: Inbox, roles: ['company', 'client'] },
    { path: '/vaults', label: 'Teams', icon: Users, roles: ['company', 'client'] },
    { path: '/clients', label: 'Clients', icon: Briefcase, roles: ['company'] },
    { path: '/users', label: 'Users', icon: Users, roles: ['company'] },
    { path: '/logs', label: 'Activity Logs', icon: Activity, roles: ['company'] },
  ];

  return (
    <div className="min-h-screen text-[#f4f3ef] font-sans selection:bg-white/20 flex flex-col md:flex-row relative z-0 pb-20 md:pb-0">
      
      {/* Sidebar Navigation */}
      <motion.nav 
        initial={{ x: -100, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ duration: 0.8, ease: 'easeOut' }}
        className="w-full md:w-64 m-0 md:m-4 md:rounded-3xl border-t md:border border-white/20 bg-white/10 backdrop-blur-xl md:shadow-2xl flex md:flex-col h-auto md:h-[calc(100vh-2rem)] fixed md:sticky bottom-0 md:bottom-auto md:top-4 shrink-0 z-50 overflow-x-auto md:overflow-hidden justify-between md:justify-start"
      >
        <div className="hidden md:block p-8 pb-12">
          <a href="/" className="text-2xl font-serif tracking-wide text-white no-underline flex items-center gap-3 text-glow">
            <Shield size={24} /> VaultGuru<span className="text-white/40">.</span>
          </a>
        </div>

        <div className="flex md:flex-col gap-1 md:gap-2 px-2 md:px-4 flex-1 items-center md:items-stretch py-2 md:py-0 w-full overflow-x-auto hide-scrollbar">
          {navItems.map((item) => (
            <NavLink 
              key={item.path} 
              to={item.path}
              className={({ isActive }) => 
                `flex flex-col md:flex-row items-center gap-1 md:gap-4 px-3 md:px-4 py-2 md:py-4 rounded-lg font-display uppercase tracking-widest text-[8px] md:text-[10px] transition-all duration-300 min-w-fit md:min-w-0 ${
                  isActive ? 'bg-white/10 text-white shadow-[0_0_20px_rgba(255,255,255,0.1)]' : 'text-white/40 hover:text-white hover:bg-white/5'
                }`
              }
            >
              <item.icon size={18} className="md:w-4 md:h-4" />
              <span className="whitespace-nowrap">{item.label}</span>
            </NavLink>
          ))}
        </div>

        <div className="p-4 border-t border-white/10">
          <button 
            onClick={async () => {
              await logout();
              navigate('/login');
            }}
            className="w-full flex items-center justify-center gap-3 px-4 py-4 bg-transparent border-none font-display uppercase tracking-widest text-[10px] text-white/40 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors cursor-pointer"
          >
            <LogOut size={16} /> Logout
          </button>
        </div>
      </motion.nav>

      {/* Main Content Area */}
      <main className="flex-1 overflow-x-hidden relative z-0 p-4 md:p-12 max-w-[1400px]">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="h-full pb-24 md:pb-0"
        >
          <Outlet />
        </motion.div>
      </main>
    </div>
  );
}
