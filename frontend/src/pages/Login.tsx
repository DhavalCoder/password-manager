import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { motion, AnimatePresence } from 'framer-motion';
import { Eye, EyeOff } from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router-dom';

const generateParticles = (count: number) => {
  return Array.from({ length: count }).map((_, i) => ({
    id: i,
    x: Math.random() * 100,
    y: Math.random() * 100,
    duration: 10 + Math.random() * 20,
    delay: Math.random() * 5,
    char: ["A7", "3F", "91", "C8", "B2", "E4"][Math.floor(Math.random() * 6)]
  }));
};

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [particles] = useState(() => generateParticles(15));
  
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  const handleGoogleLogin = async () => {
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({ provider: 'google' });
      if (error) throw error;
    } catch (err: any) {
      setError(err.message || 'Failed to sign in with Google');
      setLoading(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        if (error.message.toLowerCase().includes('invalid login credentials')) {
          throw new Error("The password doesn't match this account.");
        }
        throw error;
      }
      // Redirect happens automatically due to AuthContext updating
    } catch (err: any) {
      setError(err.message);
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#050506] flex text-[#F2EEE5] font-sans relative overflow-hidden selection:bg-white/20">
      
      {/* Subtle background glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[80vw] h-[80vw] max-w-[800px] max-h-[800px] bg-[#7B61FF]/5 rounded-full blur-[120px] pointer-events-none" />

      {/* Floating Encrypted Particles (Only visible when password field is focused) */}
      <AnimatePresence>
        {isFocused && (
          <motion.div 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            exit={{ opacity: 0 }}
            transition={{ duration: 1 }}
            className="absolute inset-0 pointer-events-none z-0 overflow-hidden"
          >
            {particles.map((p) => (
              <motion.div
                key={p.id}
                className="absolute text-[#7B61FF]/30 font-mono text-[10px]"
                initial={{ left: `${p.x}%`, top: `${p.y}%`, opacity: 0, scale: 0.5 }}
                animate={{ 
                  left: [`${p.x}%`, `${p.x + (Math.random() * 10 - 5)}%`], 
                  top: [`${p.y}%`, `${p.y - 10}%`],
                  opacity: [0, 1, 0],
                  scale: [0.5, 1, 0.8]
                }}
                transition={{ duration: p.duration, delay: p.delay, repeat: Infinity, ease: "linear" }}
              >
                {p.char}
              </motion.div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="w-full max-w-[1400px] mx-auto flex flex-col md:flex-row relative z-10 p-6 md:p-12 min-h-screen items-center">
        
        {/* Left Side (Marketing/Brand) */}
        <div className="hidden md:flex flex-col justify-between w-1/2 h-[80vh] pr-12">
          <div>
            <div className="text-xl font-bold tracking-widest text-[#F2EEE5] uppercase">
              VaultGuru
            </div>
          </div>
          
          <div>
            <span className="text-[#7B61FF] text-[10px] font-semibold tracking-[0.3em] uppercase block mb-6">
              Zero-Knowledge Password Manager
            </span>
            <h1 className="text-6xl xl:text-7xl font-serif leading-[1.05] tracking-tight text-[#F2EEE5] mb-6">
              Your vault <br />
              is waiting.
            </h1>
            <p className="text-[#96939A] text-lg font-light max-w-md">
              Sign in to access your encrypted vault.
            </p>
          </div>

          <div>
            <div className="flex items-center gap-3">
              <div className="w-2 h-2 rounded-full bg-[#7B61FF]" />
              <p className="text-[#96939A] text-[11px] uppercase tracking-widest m-0">
                Your credentials are encrypted locally.
              </p>
            </div>
          </div>
        </div>

        {/* Right Side (Auth Form) */}
        <div className="w-full md:w-1/2 flex flex-col justify-center items-center md:items-end min-h-full">
          
          {/* Mobile Header (Only visible on small screens) */}
          <div className="md:hidden w-full max-w-[420px] mb-10 flex justify-between items-center">
            <div className="text-lg font-bold tracking-widest text-[#F2EEE5] uppercase">
              VaultGuru
            </div>
            <Link to="/signup" className="text-[11px] text-[#F2EEE5] hover:text-white uppercase tracking-widest transition-colors no-underline">
              Create one &rarr;
            </Link>
          </div>

          {/* Desktop Top-Right Nav */}
          <div className="hidden md:flex absolute top-12 right-12 items-center gap-4">
            <span className="text-[#96939A] text-[11px] tracking-wide">Don't have an account?</span>
            <Link to="/signup" className="px-5 py-2 rounded-full border border-white/10 text-[11px] uppercase tracking-widest text-[#F2EEE5] hover:bg-white/5 transition-colors no-underline">
              Create one &rarr;
            </Link>
          </div>

          {/* Auth Card */}
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="w-full max-w-[420px] bg-[#0A0A0C] border border-white/5 rounded-2xl p-8 lg:p-10 shadow-[0_20px_40px_rgba(0,0,0,0.4)]"
          >
            <div className="text-center mb-8">
              <h2 className="text-2xl font-serif text-[#F2EEE5] mb-2">Welcome back.</h2>
              <p className="text-[#96939A] text-sm font-light">Sign in to your vault.</p>
            </div>

            <button 
              onClick={handleGoogleLogin}
              disabled={loading}
              className="w-full py-3.5 bg-white text-black rounded-xl border-none cursor-pointer text-sm font-semibold hover:bg-gray-100 transition-transform active:scale-[0.98] flex justify-center items-center gap-3 mb-6"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24"><path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" /><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" /><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" /><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" /></svg>
              Continue with Google
            </button>

            <div className="flex items-center my-6">
              <div className="flex-1 border-t border-white/5"></div>
              <span className="px-4 text-[#96939A] text-[9px] uppercase tracking-[0.2em]">or continue with email</span>
              <div className="flex-1 border-t border-white/5"></div>
            </div>

            {error && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="mb-6 overflow-hidden">
                <div className="p-3 border border-red-500/20 text-[#F2EEE5] bg-red-500/10 text-xs rounded-lg flex items-start gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-red-500 mt-1 shrink-0" />
                  {error}
                </div>
              </motion.div>
            )}

            <form onSubmit={handleEmailLogin} className="space-y-5">
              <div className="space-y-2">
                <label htmlFor="login-email" className="text-[11px] text-[#96939A] ml-1 block">Email address</label>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-[#111114] border border-white/10 rounded-xl px-4 py-3 text-[#F2EEE5] placeholder-white/20 focus:outline-none focus:border-[#7B61FF]/50 focus:ring-1 focus:ring-[#7B61FF]/50 transition-all text-sm"
                  placeholder="you@example.com"
                />
              </div>

              <div className="space-y-2 relative">
                <label htmlFor="login-password" className="text-[11px] text-[#96939A] ml-1 block">Master password</label>
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onFocus={() => setIsFocused(true)}
                  onBlur={() => setIsFocused(false)}
                  className="w-full bg-[#111114] border border-white/10 rounded-xl px-4 py-3 text-[#F2EEE5] placeholder-white/20 focus:outline-none focus:border-[#7B61FF]/50 focus:ring-1 focus:ring-[#7B61FF]/50 transition-all text-sm pr-10"
                  placeholder="••••••••••••••••"
                />
                <button type="button" aria-label={showPassword ? "Hide master password" : "Show master password"} onClick={() => setShowPassword(!showPassword)} className="absolute right-4 top-[32px] text-white/30 hover:text-white transition-colors bg-transparent border-none cursor-pointer">
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
                <div className="flex justify-end mt-2">
                  <Link to="/forgot-password" className="text-[10px] text-[#96939A] hover:text-[#F2EEE5] underline-offset-2 hover:underline transition-colors no-underline">
                    Forgot password?
                  </Link>
                </div>
              </div>

              <button 
                type="submit" 
                disabled={loading}
                className="w-full mt-2 py-4 bg-[#F2EEE5] text-[#050506] rounded-xl border-none cursor-pointer text-[11px] uppercase tracking-[0.2em] font-semibold hover:bg-white hover:shadow-[0_0_20px_rgba(123,97,255,0.2)] transition-all flex justify-center items-center gap-2 active:scale-[0.98]"
              >
                {loading ? 'VERIFYING...' : 'UNLOCK VAULT \u2192'}
              </button>
            </form>

            <div className="mt-8 flex justify-center items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-[#7B61FF]" />
              <span className="text-[#96939A] text-[9px] uppercase tracking-widest">Your connection is secure</span>
            </div>

          </motion.div>
          
          {/* Mobile Footer text */}
          <div className="md:hidden mt-16 text-center pb-8 flex flex-col items-center">
            <h2 className="text-4xl font-serif text-[#F2EEE5] mb-2 leading-tight">Your vault<br/>is waiting.</h2>
            <div className="flex items-center justify-center gap-2 mt-4">
              <div className="w-1.5 h-1.5 rounded-full bg-[#7B61FF]" />
              <span className="text-[#96939A] text-[9px] uppercase tracking-widest">Encrypted locally</span>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
