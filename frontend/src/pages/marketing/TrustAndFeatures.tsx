import React from 'react';
import { motion } from 'framer-motion';

export const Features = () => {
  return (
    <section className="py-32 relative bg-[#050506] border-t border-white/[0.02]">
      <div className="max-w-[1200px] mx-auto px-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-20">
          
          {/* Feature 1 */}
          <div className="flex flex-col border-t border-white/10 pt-8">
            <h3 className="text-xl font-serif text-[#F2EEE5] mb-4">Zero Knowledge</h3>
            <p className="text-[#96939A] text-sm font-light leading-relaxed mb-12">
              Your data passes through an invisible cryptographic boundary before it ever leaves your device. We possess the ciphertext, but never the key.
            </p>
            <div className="h-32 border border-white/5 bg-[#0A0A0C] rounded-xl flex items-center justify-center overflow-hidden relative">
              <div className="absolute left-1/2 top-0 bottom-0 w-[1px] bg-red-500/20" />
              <motion.div 
                className="w-4 h-4 bg-white/20 rounded-sm"
                animate={{ x: [-100, 100], opacity: [1, 0] }}
                transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}
              />
            </div>
          </div>

          {/* Feature 2 */}
          <div className="flex flex-col border-t border-white/10 pt-8">
            <h3 className="text-xl font-serif text-[#F2EEE5] mb-4">Password Generator</h3>
            <p className="text-[#96939A] text-sm font-light leading-relaxed mb-12">
              Entropy generated purely in the browser. High-complexity sequences that collapse into a secure string, removing human predictability.
            </p>
            <div className="h-32 border border-white/5 bg-[#0A0A0C] rounded-xl flex items-center justify-center overflow-hidden relative font-mono text-[10px] text-[#A6A3A0]/50 tracking-widest break-all px-4 text-center">
              <motion.span
                animate={{ opacity: [0, 1, 0] }}
                transition={{ duration: 0.5, repeat: Infinity }}
              >
                X9#mP!k2@LqW5$vN8*bC...
              </motion.span>
            </div>
          </div>

        </div>
      </div>
    </section>
  );
};

export const Trust = () => {
  return (
    <section className="py-40 relative bg-[#050506] border-t border-white/[0.02] overflow-hidden">
      
      <div className="max-w-[1200px] mx-auto px-6 relative z-10 text-center mb-24">
        <h2 className="text-4xl md:text-6xl font-serif tracking-tight text-[#F2EEE5] mb-6">
          We don't know your password.
        </h2>
        <p className="text-[#96939A] text-sm md:text-base font-light leading-relaxed max-w-xl mx-auto">
          That's not a limitation.<br />
          <span className="italic">It's the architecture.</span>
        </p>
      </div>

      <div className="max-w-[800px] mx-auto relative h-64 flex items-center justify-between px-6">
        
        {/* Your Data */}
        <div className="flex flex-col items-center gap-4 relative z-10">
          <div className="w-24 h-24 rounded-full border border-white/10 bg-[#0A0A0C] flex flex-col items-center justify-center">
            <div className="w-2 h-2 rounded-full bg-[#7B61FF]" />
          </div>
          <span className="text-[10px] uppercase tracking-widest text-[#F2EEE5]">Your Data</span>
        </div>

        {/* Boundary */}
        <div className="absolute left-1/2 top-0 bottom-0 w-[1px] bg-gradient-to-b from-transparent via-red-500/30 to-transparent flex flex-col items-center justify-center">
          <div className="bg-[#050506] px-2 py-4">
            <span className="text-[9px] text-red-400 font-mono rotate-[-90deg] block tracking-[0.3em]">ENCRYPTED</span>
          </div>
        </div>

        {/* VaultGuru */}
        <div className="flex flex-col items-center gap-4 relative z-10">
          <div className="w-24 h-24 rounded-full border border-white/5 bg-transparent flex flex-col items-center justify-center opacity-50">
            <div className="w-2 h-2 rounded-full border border-white/20" />
          </div>
          <span className="text-[10px] uppercase tracking-widest text-[#68676A]">VaultGuru</span>
        </div>

      </div>

    </section>
  );
};
