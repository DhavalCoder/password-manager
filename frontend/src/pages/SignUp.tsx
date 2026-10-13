import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { motion, AnimatePresence } from 'framer-motion';
import { Eye, EyeOff } from 'lucide-react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import zxcvbn from 'zxcvbn';

const generateParticles = (count: number) => {
  return Array.from({ length: count }).map((_, i) => ({
    id: i,
    x: Math.random() * 100,
    y: Math.random() * 100,
    duration: 10 + Math.random() * 20,
    delay: Math.random() * 5,
    drift: Math.random() * 10 - 5,
    char: ["A7", "3F", "91", "C8", "B2", "E4"][Math.floor(Math.random() * 6)]
  }));
};

export default function SignUp() {
  const [name, setName] = useState('');
  const [searchParams] = useSearchParams();
  // Invite links arrive as /signup?email=...
  const [email, setEmail] = useState(() => searchParams.get('email') ?? '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [particles] = useState(() => generateParticles(15));
  
  const { isAuthenticated } = useAuth();

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  const handleGoogleSignup = async () => {
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({ provider: 'google' });
      if (error) throw error;
    } catch (err: any) {
      setError(err.message || 'Failed to sign up with Google');
      setLoading(false);
    }
  };

  const handleEmailSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    
    setLoading(true);
    try {
      // In a real app we'd also save the name to metadata or profile
      const { error } = await supabase.auth.signUp({ 
        email, 
        password,
        options: {
          data: { full_name: name }
        }
      });
      if (error) throw error;
      
      // Auto-login or wait for confirmation depending on supabase settings
      // Usually the user is logged in automatically if email config is off.
    } catch (err: any) {
      setError(err.message);
      setLoading(false);
    }
  };

  const passwordScore = password ? zxcvbn(password).score : 0;
  const strengthLabels = ['WEAK', 'WEAK', 'FAIR', 'STRONG', 'EXCELLENT'];
  const getScoreColor = (score: number) => {
    switch(score) {
      case 0: case 1: return 'bg-red-500/80';
      case 2: return 'bg-yellow-500/80';
      case 3: return 'bg-blue-500/80';
      case 4: return 'bg-green-500/80';
      default: return 'bg-white/10';
    }
  };

  return (
    <div className="min-h-screen bg-[#050506] flex text-[#F2EEE5] font-sans relative overflow-x-hidden selection:bg-white/20">
      
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[80vw] h-[80vw] max-w-[800px] max-h-[800px] bg-[#7B61FF]/5 rounded-full blur-[120px] pointer-events-none" />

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
                  left: [`${p.x}%`, `${p.x + p.drift}%`], 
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
              Create your <br />
              vault.
            </h1>
            <p className="text-[#96939A] text-lg font-light max-w-md">
              Your passwords. Encrypted from the start.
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

        <div className="w-full md:w-1/2 flex flex-col justify-center items-center md:items-end min-h-full">
          
          <div className="md:hidden w-full max-w-[420px] mb-8 flex justify-between items-center">
            <div className="text-lg font-bold tracking-widest text-[#F2EEE5] uppercase">
              VaultGuru
            </div>
            <Link to="/login" className="text-[11px] text-[#F2EEE5] hover:text-white uppercase tracking-widest transition-colors no-underline">
              Sign In &rarr;
            </Link>
          </div>

          <div className="hidden md:flex absolute top-12 right-12 items-center gap-4">
            <span className="text-[#96939A] text-[11px] tracking-wide">Already have an account?</span>
            <Link to="/login" className="px-5 py-2 rounded-full border border-white/10 text-[11px] uppercase tracking-widest text-[#F2EEE5] hover:bg-white/5 transition-colors no-underline">
              Sign In &rarr;
            </Link>
          </div>

          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="w-full max-w-[420px] bg-[#0A0A0C] border border-white/5 rounded-2xl p-8 lg:p-10 shadow-[0_20px_40px_rgba(0,0,0,0.4)]"
          >
            <div className="text-center mb-8">
              <h2 className="text-2xl font-serif text-[#F2EEE5] mb-2">Create your vault.</h2>
              <p className="text-[#96939A] text-sm font-light">Your passwords. Encrypted from the start.</p>
            </div>

            <button 
              onClick={handleGoogleSignup}
              disabled={loading}
              className="w-full py-3.5 bg-white text-black rounded-xl border-none cursor-pointer text-sm font-semibold hover:bg-gray-100 transition-transform active:scale-[0.98] flex justify-center items-center gap-3 mb-6"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24"><path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" /><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" /><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" /><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" /></svg>
              Continue with Google
            </button>

            <div className="flex items-center my-6">
              <div className="flex-1 border-t border-white/5"></div>
              <span className="px-4 text-[#96939A] text-[9px] uppercase tracking-[0.2em]">or sign up with email</span>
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

            <form onSubmit={handleEmailSignup} className="space-y-4">
              <div className="space-y-2">
                <label htmlFor="signup-name" className="text-[11px] text-[#96939A] ml-1 block">Full Name</label>
                <input
                  id="signup-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-[#111114] border border-white/10 rounded-xl px-4 py-3 text-[#F2EEE5] placeholder-white/20 focus:outline-none focus:border-[#7B61FF]/50 focus:ring-1 focus:ring-[#7B61FF]/50 transition-all text-sm"
                  placeholder="John Doe"
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="signup-email" className="text-[11px] text-[#96939A] ml-1 block">Email address</label>
                <input
                  id="signup-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-[#111114] border border-white/10 rounded-xl px-4 py-3 text-[#F2EEE5] placeholder-white/20 focus:outline-none focus:border-[#7B61FF]/50 focus:ring-1 focus:ring-[#7B61FF]/50 transition-all text-sm"
                  placeholder="you@example.com"
                />
              </div>

              <div className="space-y-2 relative">
                <label htmlFor="signup-password" className="text-[11px] text-[#96939A] ml-1 flex justify-between">
                  <span>Master password</span>
                  {password.length > 0 && (
                    <span className="text-[9px] uppercase tracking-widest">{strengthLabels[passwordScore]}</span>
                  )}
                </label>
                <input
                  id="signup-password"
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
                
                {/* Password strength indicators */}
                <div className="flex gap-1 mt-2">
                  {[1,2,3,4].map(i => (
                    <div key={i} className={`h-1 flex-1 rounded-full ${password.length > 0 && passwordScore >= (i === 1 ? 0 : i) ? getScoreColor(passwordScore) : 'bg-white/5'}`} />
                  ))}
                </div>

                {/* Master Password Warning */}
                <div className="mt-4 p-3 bg-white/5 border border-white/5 rounded-lg">
                  <p className="text-[11px] text-[#F2EEE5] font-medium mb-1">Your master password is known only to you.</p>
                  <p className="text-[10px] text-[#96939A] leading-relaxed m-0">VaultGuru cannot recover a forgotten master password. Store it safely.</p>
                </div>
              </div>

              <div className="space-y-2">
                <label htmlFor="signup-password-confirmation" className="text-[11px] text-[#96939A] ml-1 block">Confirm master password</label>
                <input
                  id="signup-password-confirmation"
                  type={showPassword ? "text" : "password"}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full bg-[#111114] border border-white/10 rounded-xl px-4 py-3 text-[#F2EEE5] placeholder-white/20 focus:outline-none focus:border-[#7B61FF]/50 focus:ring-1 focus:ring-[#7B61FF]/50 transition-all text-sm"
                  placeholder="••••••••••••••••"
                />
              </div>

              <button 
                type="submit" 
                disabled={loading}
                className="w-full mt-4 py-4 bg-[#F2EEE5] text-[#050506] rounded-xl border-none cursor-pointer text-[11px] uppercase tracking-[0.2em] font-semibold hover:bg-white hover:shadow-[0_0_20px_rgba(123,97,255,0.2)] transition-all flex justify-center items-center gap-2 active:scale-[0.98]"
              >
                {loading ? 'CREATING VAULT...' : 'CREATE VAULT \u2192'}
              </button>
            </form>
          </motion.div>
          
          <div className="md:hidden mt-12 text-center pb-8 flex flex-col items-center">
            <h2 className="text-4xl font-serif text-[#F2EEE5] mb-2 leading-tight">Create your<br/>vault.</h2>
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
