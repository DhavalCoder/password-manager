import React from 'react';
import { motion } from 'framer-motion';

export const Mathematics = () => {
  // Generate random hash-like strings for the background
  const generateHash = () => Array.from({ length: 16 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  const hashes = Array.from({ length: 20 }, generateHash);

  return (
    <section className="py-40 relative bg-[#050506] border-t border-white/[0.02] overflow-hidden flex items-center justify-center min-h-screen">
      
      {/* Abstract Background Mathematics */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden flex items-center justify-center opacity-10">
        <div className="w-[150vw] h-[150vh] flex flex-wrap gap-8 justify-center items-center font-mono text-[8px] text-[#A6A3A0]/30 select-none transform rotate-[-5deg]">
          {hashes.map((hash, i) => (
            <motion.div 
              key={i} 
              className="px-4 whitespace-nowrap"
              animate={{ opacity: [0.1, 0.5, 0.1] }}
              transition={{ duration: 4 + (i % 5), repeat: Infinity, delay: i * 0.1 }}
            >
              {i % 3 === 0 ? `AES-256-GCM : ${hash}` : i % 4 === 0 ? `ƒ(x) = H(${hash})` : hash}
            </motion.div>
          ))}
        </div>
      </div>

      <div className="max-w-[800px] mx-auto px-6 relative z-10 text-center">
        
        <h2 className="text-4xl md:text-6xl lg:text-7xl font-serif tracking-tight text-[#F2EEE5] mb-8 leading-tight">
          Security isn't a promise.<br />
          <span className="italic text-[#A6A3A0]">It's mathematics.</span>
        </h2>
        
        <p className="text-[#96939A] text-sm md:text-base font-light leading-relaxed mb-16 max-w-2xl mx-auto">
          We don't ask you to trust our intentions. We ask you to trust the laws of cryptography. Our architecture is designed so that a breach of our servers yields nothing but mathematical noise.
        </p>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-8 max-w-4xl mx-auto">
          {[
            { label: 'Algorithm', value: 'AES-256' },
            { label: 'Architecture', value: 'Zero-Knowledge' },
            { label: 'Encryption', value: 'Local Only' },
            { label: 'Protection', value: 'End-to-End' },
          ].map((stat, i) => (
            <div key={i} className="flex flex-col items-center gap-2 p-6 border border-white/5 bg-[#0A0A0C]/50 rounded-2xl backdrop-blur-sm">
              <div className="text-[10px] uppercase tracking-widest text-[#68676A]">{stat.label}</div>
              <div className="text-xs font-mono text-[#F2EEE5]">{stat.value}</div>
            </div>
          ))}
        </div>

      </div>
    </section>
  );
};
