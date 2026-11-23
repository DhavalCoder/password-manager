import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { Session, User } from '@supabase/supabase-js';
import * as vault from '../lib/vault';

const AUTO_LOCK_MS = 5 * 60 * 1000;

interface AuthContextType {
  session: Session | null;
  user: User | null;
  logout: () => Promise<void>;
  isAuthenticated: boolean;
  /** Present only while the vault is unlocked. */
  vaultKey: CryptoKey | null;
  privateKey: CryptoKey | null;
  isUnlocked: boolean;
  /** null while unknown; false means the user must create a master password. */
  hasVault: boolean | null;
  unlock: (masterPassword: string) => Promise<void>;
  createVault: (masterPassword: string) => Promise<void>;
  lock: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [vaultSession, setVaultSession] = useState<vault.VaultSession | null>(null);
  const [hasVault, setHasVault] = useState<boolean | null>(null);
  const activeUserId = useRef<string | null>(null);

  const lock = useCallback(() => setVaultSession(null), []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      activeUserId.current = session?.user.id ?? null;
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUserId = session?.user.id ?? null;
      if (activeUserId.current !== nextUserId) {
        setVaultSession(null);
        setHasVault(null);
      }
      activeUserId.current = nextUserId;
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  // Find out whether this account already has a master password.
  useEffect(() => {
    if (!user || hasVault !== null) return;
    let cancelled = false;
    vault.hasVault(user.id)
      .then((exists) => { if (!cancelled) setHasVault(exists); })
      .catch((err) => console.error('Failed to check vault status', err));
    return () => { cancelled = true; };
  }, [user, hasVault]);

  // Auto-lock after inactivity. Only runs while unlocked.
  useEffect(() => {
    if (!vaultSession) return;
    let timeout: ReturnType<typeof setTimeout>;
    const resetTimer = () => {
      clearTimeout(timeout);
      timeout = setTimeout(lock, AUTO_LOCK_MS);
    };
    const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'] as const;
    events.forEach((e) => window.addEventListener(e, resetTimer, { passive: true }));
    resetTimer();
    return () => {
      clearTimeout(timeout);
      events.forEach((e) => window.removeEventListener(e, resetTimer));
    };
  }, [vaultSession, lock]);

  const unlock = useCallback(async (masterPassword: string) => {
    if (!user) throw new Error('Not signed in');
    setVaultSession(await vault.unlockVault(user, masterPassword));
  }, [user]);

  const createVault = useCallback(async (masterPassword: string) => {
    if (!user) throw new Error('Not signed in');
    const created = await vault.createVault(user, masterPassword);
    setHasVault(true);
    setVaultSession(created);
  }, [user]);

  const logout = async () => {
    setVaultSession(null);
    await supabase.auth.signOut();
  };

  if (loading) {
    return <div className="min-h-screen bg-[#050505] flex items-center justify-center text-white/50">Loading encrypted portal...</div>;
  }

  return (
    <AuthContext.Provider value={{
      session,
      user,
      logout,
      isAuthenticated: !!session,
      vaultKey: vaultSession?.vaultKey ?? null,
      privateKey: vaultSession?.privateKey ?? null,
      isUnlocked: !!vaultSession,
      hasVault,
      unlock,
      createVault,
      lock,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
