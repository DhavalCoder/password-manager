import React, { useRef } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';

export const ProductReveal = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start end", "center center"]
  });

  const uiOpacity = useTransform(scrollYProgress, [0, 0.6, 1], [0, 0, 1]);
  const uiY = useTransform(scrollYProgress, [0, 1], [100, 0]);
  const blur = useTransform(scrollYProgress, [0, 0.8, 1], ['20px', '10px', '0px']);

  return (
    <section ref={containerRef} className="py-32 relative bg-[#050506] border-t border-white/[0.02]">
      
      <div className="max-w-[1200px] mx-auto px-6 relative z-10 text-center mb-20">
        <h2 className="text-4xl md:text-6xl font-serif tracking-tight text-[#F2EEE5] mb-6">
          Meet your vault.
        </h2>
        <p className="text-[#96939A] text-sm font-light leading-relaxed max-w-xl mx-auto">
          The complexity is mathematical, but the experience is invisible. A premium interface designed to make zero-knowledge security effortless.
        </p>
      </div>

      <motion.div 
        className="max-w-[1000px] mx-auto px-6"
        style={{ opacity: uiOpacity, y: uiY, filter: `blur(${blur})` }}
      >
        {/* Fake App UI */}
        <div className="w-full h-[600px] bg-[#0A0A0C] border border-white/5 rounded-2xl shadow-[0_40px_100px_rgba(0,0,0,0.8)] overflow-hidden flex">
          
          {/* Sidebar */}
          <div className="w-64 border-r border-white/5 bg-[#050506] p-6 hidden md:flex flex-col">
            <div className="text-[#F2EEE5] font-serif text-xl mb-12">VaultGuru</div>
            <div className="space-y-4">
              {['Vault', 'Favorites', 'Secure Notes', 'Identities', 'Sharing', 'Settings'].map((item, i) => (
                <div key={i} className={`text-xs tracking-widest uppercase ${i === 0 ? 'text-[#F2EEE5]' : 'text-[#68676A]'}`}>
                  {item}
                </div>
              ))}
            </div>
          </div>

          {/* Main Area */}
          <div className="flex-1 p-6 md:p-12 flex flex-col bg-[#08080B] relative">
            <div className="absolute top-0 right-0 w-[400px] h-[400px] bg-[#7B61FF] rounded-full blur-[200px] opacity-[0.03] pointer-events-none" />
            
            <div className="w-full max-w-md bg-[#111116] border border-white/5 rounded-xl h-10 mb-12 flex items-center px-4">
              <span className="text-[#68676A] text-xs font-mono">Search credentials...</span>
            </div>

            <div className="flex-1 space-y-3">
              {['Google', 'GitHub', 'AWS', 'Notion', 'Banking', 'Email'].map((item, i) => (
                <div key={i} className="w-full bg-[#0D0D11] border border-white/5 rounded-xl p-4 flex items-center justify-between group hover:bg-[#111116] transition-colors">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-lg bg-[#050506] border border-white/10 flex items-center justify-center text-xs font-serif text-[#A6A3A0]">
                      {item[0]}
                    </div>
                    <div>
                      <div className="text-sm text-[#F2EEE5] mb-1">{item}</div>
                      <div className="text-[10px] text-[#68676A] font-mono">username@example.com</div>
                    </div>
                  </div>
                  <div className="text-[#68676A] text-xl tracking-widest hidden md:block">••••••••</div>
                </div>
              ))}
            </div>
          </div>

        </div>
      </motion.div>

    </section>
  );
};
