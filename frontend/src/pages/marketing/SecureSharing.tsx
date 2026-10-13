import React from 'react';
import { motion } from 'framer-motion';

export const SecureSharing = () => {
  return (
    <section className="py-32 relative bg-[#050506] border-t border-white/[0.02] overflow-hidden">
      
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-[#7B61FF] rounded-full blur-[250px] opacity-[0.02] pointer-events-none translate-x-1/2 -translate-y-1/2" />

      <div className="max-w-[1200px] mx-auto px-6 relative z-10 flex flex-col md:flex-row-reverse items-center justify-between gap-20">
        
        {/* Visualizer */}
        <div className="w-full md:w-1/2 h-[500px] relative flex justify-center items-center">
          
          <div className="w-full max-w-[400px] h-[300px] relative">
            
            {/* Person A */}
            <div className="absolute top-0 left-0 flex flex-col items-center">
              <div className="w-12 h-12 rounded-full border border-white/10 bg-[#0A0A0C] flex items-center justify-center text-xs font-mono text-[#A6A3A0]">
                A
              </div>
              <span className="text-[9px] uppercase tracking-widest text-[#68676A] mt-3">Owner</span>
            </div>

            {/* Person B */}
            <div className="absolute bottom-0 right-0 flex flex-col items-center">
              <div className="w-12 h-12 rounded-full border border-white/10 bg-[#0A0A0C] flex items-center justify-center text-xs font-mono text-[#A6A3A0]">
                B
              </div>
              <span className="text-[9px] uppercase tracking-widest text-[#68676A] mt-3">Recipient</span>
            </div>

            {/* Permission Layer */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-48 h-24 border border-[#7B61FF]/20 bg-[#7B61FF]/[0.02] backdrop-blur-sm rounded-2xl flex flex-col items-center justify-center">
              <span className="text-[10px] text-[#7B61FF] font-mono mb-2">ACCESS GRANTED</span>
              <div className="flex gap-1">
                {[...Array(8)].map((_, i) => (
                  <div key={i} className="w-1 h-1 bg-white/20 rounded-full" />
                ))}
              </div>
            </div>

            {/* Connecting Lines & Particles */}
            <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: -1 }}>
              <path 
                d="M 24 48 L 24 150 L 100 150" 
                fill="none" 
                stroke="rgba(255,255,255,0.05)" 
                strokeWidth="1"
              />
              <path 
                d="M 300 150 L 376 150 L 376 252" 
                fill="none" 
                stroke="rgba(255,255,255,0.05)" 
                strokeWidth="1"
              />
              
              {/* Animated Particle A -> Layer */}
              <motion.circle 
                r="2" 
                fill="#7B61FF"
                initial={{ cx: 24, cy: 48, opacity: 0 }}
                animate={{
                  cx: [24, 24, 100],
                  cy: [48, 150, 150],
                  opacity: [0, 1, 0]
                }}
                transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
              />

              {/* Animated Particle Layer -> B */}
              <motion.circle 
                r="2" 
                fill="#7B61FF"
                initial={{ cx: 300, cy: 150, opacity: 0 }}
                animate={{
                  cx: [300, 376, 376],
                  cy: [150, 150, 252],
                  opacity: [0, 1, 0]
                }}
                transition={{ duration: 2, repeat: Infinity, delay: 1, ease: "linear" }}
              />
            </svg>

          </div>

        </div>

        {/* Text Content */}
        <div className="w-full md:w-1/2 md:pr-12">
          <h2 className="text-4xl md:text-6xl font-serif tracking-tight text-[#F2EEE5] mb-8 leading-tight">
            Share access.<br />
            Not the secret.
          </h2>
          <p className="text-[#96939A] text-sm font-light leading-relaxed mb-8 max-w-md">
            Delegation without exposure. VaultGuru uses public-key cryptography to grant access to credentials without ever revealing the plaintext secret to the recipient.
          </p>
          <ul className="space-y-4">
            {['RSA-4096 Asymmetric Keys', 'Zero Plaintext Exposure', 'Instant Revocation'].map((item, i) => (
              <li key={i} className="flex items-center gap-3 text-xs text-[#A6A3A0] uppercase tracking-widest">
                <div className="w-1 h-1 rounded-full bg-[#7B61FF]" />
                {item}
              </li>
            ))}
          </ul>
        </div>

      </div>
    </section>
  );
};
