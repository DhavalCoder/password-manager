import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';

export default function ForgotPassword() {
  const [error, setError] = useState('');
  
  const handleReset = (e: React.FormEvent) => {
    e.preventDefault();
    setError('For your security, a master password cannot be reset. It encrypts your vault locally, so a reset would make existing data permanently unreadable.');
  };

  return (
    <div className="min-h-screen bg-[#050506] flex text-[#F2EEE5] font-sans relative overflow-x-hidden selection:bg-white/20">
      
      {/* Subtle background glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[80vw] h-[80vw] max-w-[800px] max-h-[800px] bg-[#7B61FF]/5 rounded-full blur-[120px] pointer-events-none" />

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
              Reset your <br />
              access.
            </h1>
            <p className="text-[#96939A] text-lg font-light max-w-md">
              A lost master password cannot be recovered without losing access to encrypted data.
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
          
          {/* Mobile Header */}
          <div className="md:hidden w-full max-w-[420px] mb-8 flex justify-between items-center">
            <div className="text-lg font-bold tracking-widest text-[#F2EEE5] uppercase">
              VaultGuru
            </div>
            <Link to="/login" className="text-[11px] text-[#F2EEE5] hover:text-white uppercase tracking-widest transition-colors no-underline">
              Back to Sign In &rarr;
            </Link>
          </div>

          {/* Desktop Top-Right Nav */}
          <div className="hidden md:flex absolute top-12 right-12 items-center gap-4">
            <span className="text-[#96939A] text-[11px] tracking-wide">Remembered your password?</span>
            <Link to="/login" className="px-5 py-2 rounded-full border border-white/10 text-[11px] uppercase tracking-widest text-[#F2EEE5] hover:bg-white/5 transition-colors no-underline">
              Sign In &rarr;
            </Link>
          </div>

          {/* Auth Card */}
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="w-full max-w-[420px] bg-[#0A0A0C] border border-white/5 rounded-2xl p-8 lg:p-10 shadow-[0_20px_40px_rgba(0,0,0,0.4)]"
          >
            <>
                <div className="text-center mb-8">
                  <h2 className="text-2xl font-serif text-[#F2EEE5] mb-2">Master-password recovery</h2>
                  <p className="text-[#96939A] text-sm font-light">VaultGuru cannot reset a password that protects your encryption keys.</p>
                </div>

                {error && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="mb-6 overflow-hidden">
                    <div className="p-3 border border-red-500/20 text-[#F2EEE5] bg-red-500/10 text-xs rounded-lg flex items-start gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-red-500 mt-1 shrink-0" />
                      {error}
                    </div>
                  </motion.div>
                )}

                <form onSubmit={handleReset} className="space-y-6">
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm leading-relaxed text-[#96939A]">
                    If you still know your master password, return to sign in. If it is lost, your encrypted vault cannot be recovered; create a new vault only after confirming that data loss is acceptable.
                  </div>

                  <button 
                    type="submit" 
                    className="w-full py-4 bg-[#F2EEE5] text-[#050506] rounded-xl border-none cursor-pointer text-[11px] uppercase tracking-[0.2em] font-semibold hover:bg-white hover:shadow-[0_0_20px_rgba(123,97,255,0.2)] transition-all flex justify-center items-center gap-2 active:scale-[0.98]"
                  >
                    SHOW RECOVERY GUIDANCE
                  </button>
                </form>

                <div className="mt-8 flex justify-center items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-[#7B61FF]" />
                  <span className="text-[#96939A] text-[9px] uppercase tracking-widest">Your connection is secure</span>
                </div>
            </>

          </motion.div>
          
          {/* Mobile Footer text */}
          <div className="md:hidden mt-16 text-center pb-8 flex flex-col items-center">
            <h2 className="text-4xl font-serif text-[#F2EEE5] mb-2 leading-tight">Reset your<br/>access.</h2>
          </div>

        </div>
      </div>
    </div>
  );
}
