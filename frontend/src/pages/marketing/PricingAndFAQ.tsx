import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'react-router-dom';

export const Pricing = () => {
  return (
    <section className="py-32 relative bg-[#050506] border-t border-white/[0.02]">
      <div className="max-w-[1200px] mx-auto px-6">
        
        <div className="text-center mb-24">
          <h2 className="text-3xl md:text-5xl font-serif tracking-tight text-[#F2EEE5] mb-6">
            Pricing
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto">
          
          {/* Free Tier */}
          <div className="p-10 border border-white/5 bg-[#08080B] rounded-2xl flex flex-col">
            <h3 className="text-[11px] uppercase tracking-[0.2em] text-[#68676A] mb-4">Core</h3>
            <div className="text-4xl font-serif text-[#F2EEE5] mb-2">$0</div>
            <p className="text-sm text-[#96939A] mb-10">Absolute privacy, free forever.</p>
            
            <ul className="space-y-4 mb-12 flex-1">
              {['Unlimited credentials', 'End-to-end encryption', 'Multi-device sync', 'Standard support'].map((item, i) => (
                <li key={i} className="flex items-center gap-3 text-xs text-[#A6A3A0]">
                  <div className="w-1 h-1 bg-white/20 rounded-full" />
                  {item}
                </li>
              ))}
            </ul>

            <Link to="/signup" className="w-full py-4 text-center border border-white/10 text-white rounded-xl text-[11px] uppercase tracking-widest hover:bg-white/5 transition-colors">
              Begin
            </Link>
          </div>

          {/* Pro Tier */}
          <div className="p-10 border border-[#7B61FF]/20 bg-[#0A0A0C] rounded-2xl flex flex-col relative overflow-hidden">
            <div className="absolute top-0 right-0 w-[200px] h-[200px] bg-[#7B61FF] rounded-full blur-[100px] opacity-[0.05] pointer-events-none" />
            
            <h3 className="text-[11px] uppercase tracking-[0.2em] text-[#7B61FF] mb-4">Professional</h3>
            <div className="text-4xl font-serif text-[#F2EEE5] mb-2">$4<span className="text-lg text-[#68676A]">/mo</span></div>
            <p className="text-sm text-[#96939A] mb-10">Advanced cryptographic tools.</p>
            
            <ul className="space-y-4 mb-12 flex-1">
              {['Everything in Core', 'Hardware key support (YubiKey)', 'Secure credential sharing', 'Priority architecture support'].map((item, i) => (
                <li key={i} className="flex items-center gap-3 text-xs text-[#F2EEE5]">
                  <div className="w-1 h-1 bg-[#7B61FF] rounded-full" />
                  {item}
                </li>
              ))}
            </ul>

            <Link to="/signup" className="w-full py-4 text-center bg-[#F2EEE5] text-[#050506] rounded-xl text-[11px] uppercase tracking-widest hover:bg-white transition-colors font-semibold">
              Upgrade to Pro
            </Link>
          </div>

        </div>
      </div>
    </section>
  );
};

export const FAQ = () => {
  const faqs = [
    {
      q: "Can VaultGuru see my passwords?",
      a: "No. Your master password decrypts your vault locally on your device. The plaintext data is never transmitted to our servers."
    },
    {
      q: "What happens if I forget my master password?",
      a: "Because we have zero-knowledge architecture, we cannot recover or reset your master password. If you lose it and have no backups, your data is cryptographically inaccessible forever."
    },
    {
      q: "Is my data encrypted locally?",
      a: "Yes. All encryption and decryption happens on your device using AES-256 before any data is sent over the network."
    }
  ];

  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section className="py-32 relative bg-[#050506] border-t border-white/[0.02]">
      <div className="max-w-[800px] mx-auto px-6">
        <h2 className="text-2xl font-serif tracking-tight text-[#F2EEE5] mb-16 text-center">
          Questions & Architecture
        </h2>
        
        <div className="space-y-2">
          {faqs.map((faq, i) => (
            <div key={i} className="border-b border-white/5">
              <button 
                className="w-full py-6 flex justify-between items-center text-left"
                onClick={() => setOpenIndex(openIndex === i ? null : i)}
              >
                <span className="text-sm text-[#F2EEE5]">{faq.q}</span>
                <span className="text-[#68676A] font-mono text-xs">{openIndex === i ? '-' : '+'}</span>
              </button>
              <AnimatePresence>
                {openIndex === i && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden"
                  >
                    <p className="pb-6 text-[#96939A] text-sm font-light leading-relaxed">
                      {faq.a}
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export const FinalCTA = () => {
  return (
    <section className="py-40 relative bg-[#050506] overflow-hidden">
      
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-[0.02]">
        <div className="w-[800px] h-[800px] border border-[#7B61FF] rounded-full" />
        <div className="w-[600px] h-[600px] border border-[#7B61FF] rounded-full absolute" />
      </div>

      <div className="max-w-[800px] mx-auto px-6 relative z-10 text-center">
        <h2 className="text-4xl md:text-6xl font-serif tracking-tight text-[#F2EEE5] mb-12 leading-tight">
          Your passwords don't need<br />to be remembered.<br />
          <span className="text-[#A6A3A0]">They need to be protected.</span>
        </h2>
        
        <Link to="/signup" className="inline-block px-10 py-5 bg-[#F2EEE5] text-[#050506] rounded-xl text-[11px] uppercase tracking-[0.2em] font-semibold hover:bg-white hover:shadow-[0_0_30px_rgba(255,255,255,0.2)] transition-all">
          Create your vault
        </Link>
      </div>
    </section>
  );
};

export const Footer = () => {
  return (
    <footer className="border-t border-white/[0.02] bg-[#050506] py-12">
      <div className="max-w-[1200px] mx-auto px-6 flex flex-col md:flex-row justify-between items-center gap-6">
        <div className="text-[#F2EEE5] font-serif text-xl tracking-tight">
          VaultGuru
        </div>
        
        <div className="flex gap-8 text-[10px] uppercase tracking-widest text-[#68676A]">
          <Link to="/security" className="hover:text-white transition-colors">Security</Link>
          <Link to="/privacy" className="hover:text-white transition-colors">Privacy</Link>
          <Link to="/pricing" className="hover:text-white transition-colors">Pricing</Link>
          <Link to="/docs" className="hover:text-white transition-colors">Documentation</Link>
        </div>

        <div className="text-[10px] uppercase tracking-widest text-[#68676A]/50">
          Privacy by architecture.
        </div>
      </div>
    </footer>
  );
};
