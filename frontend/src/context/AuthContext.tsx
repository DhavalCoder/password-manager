import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { Session, User } from '@supabase/supabase-js';

interface AuthContextType {
  session: Session | null;
  user: User | null;
  logout: () => Promise<void>;
  isAuthenticated: boolean;
  vaultKey: CryptoKey | null;
  setVaultKey: (k: CryptoKey | null) => void;
  rawMasterPassword: string | null;
  setRawMasterPassword: (p: string | null) => void;
  privateKey: CryptoKey | null;
  setPrivateKey: (k: CryptoKey | null) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [vaultKey, setVaultKey] = useState<CryptoKey | null>(null);
  const [rawMasterPassword, setRawMasterPassword] = useState<string | null>(null);
  const [privateKey, setPrivateKey] = useState<CryptoKey | null>(null);
  const activeUserId = useRef<string | null>(null);

  const clearVaultState = () => {
    setVaultKey(null);
    setRawMasterPassword(null);
    setPrivateKey(null);
  };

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
        clearVaultState();
      }
      activeUserId.current = nextUserId;
      setSession(session);
      setUser(session?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  // Auto-lock inactivity timer (5 minutes)
  useEffect(() => {
    let timeout: NodeJS.Timeout;
    const lockVault = () => {
      clearVaultState();
      console.log("Vault auto-locked due to inactivity.");
    };

    const resetTimer = () => {
      clearTimeout(timeout);
      timeout = setTimeout(lockVault, 5 * 60 * 1000); // 5 minutes
    };

    window.addEventListener('mousemove', resetTimer);
    window.addEventListener('keydown', resetTimer);
    window.addEventListener('click', resetTimer);
    resetTimer();

    return () => {
      clearTimeout(timeout);
      window.removeEventListener('mousemove', resetTimer);
      window.removeEventListener('keydown', resetTimer);
      window.removeEventListener('click', resetTimer);
    };
  }, []);

  const logout = async () => {
    clearVaultState();
    await supabase.auth.signOut();
  };

  if (loading) {
    return <div className="min-h-screen bg-[#050505] flex items-center justify-center text-white/50">Loading encrypted portal...</div>;
  }

  return (
    <AuthContext.Provider value={{ session, user, logout, isAuthenticated: !!session, vaultKey, setVaultKey, rawMasterPassword, setRawMasterPassword, privateKey, setPrivateKey }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
