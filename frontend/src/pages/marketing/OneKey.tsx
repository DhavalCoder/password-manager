import React, { useRef } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';

export const OneKey = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start end", "center center"]
  });

  const nodeY = useTransform(scrollYProgress, [0, 1], [100, 0]);
  const nodeOpacity = useTransform(scrollYProgress, [0, 0.8, 1], [0, 0, 1]);
  const lineScale = useTransform(scrollYProgress, [0, 1], [0, 1]);

  const credentials = ['Google', 'GitHub', 'AWS', 'Notion', 'Banking', 'Email'];

  return (
    <section ref={containerRef} className="py-32 relative bg-[#050506] border-t border-white/[0.02]">
      <div className="max-w-[1200px] mx-auto px-6 relative z-10 flex flex-col md:flex-row items-center justify-between gap-20">
        
        {/* Abstract Key Visual */}
        <div className="w-full md:w-1/2 h-[600px] relative flex justify-center items-center">
          
          {/* Central Line */}
          <motion.div 
            className="absolute top-0 bottom-0 w-[1px] bg-gradient-to-b from-transparent via-white/20 to-transparent origin-top"
            style={{ scaleY: lineScale }}
          />

          {/* Converging Nodes */}
          <div className="absolute inset-0 flex flex-col justify-between py-12 pointer-events-none">
            {credentials.map((cred, i) => (
              <motion.div 
                key={cred}
                className="flex items-center gap-4 absolute left-1/2 -translate-x-1/2"
                style={{ 
                  top: `${(i / (credentials.length - 1)) * 80 + 10}%`,
                  y: nodeY,
                  opacity: scrollYProgress
                }}
              >
                {/* Left side label */}
                <div className={`text-[10px] uppercase tracking-widest text-[#68676A] w-20 text-right ${i % 2 === 0 ? 'opacity-100' : 'opacity-0'}`}>
                  {cred}
                </div>
                
                {/* Node */}
                <div className="w-2 h-2 rounded-full border border-white/20 bg-[#0A0A0C] relative">
                  <motion.div 
                    className="absolute inset-0 bg-[#7B61FF] rounded-full"
                    style={{ opacity: nodeOpacity }}
                  />
                </div>

                {/* Right side label */}
                <div className={`text-[10px] uppercase tracking-widest text-[#68676A] w-20 text-left ${i % 2 !== 0 ? 'opacity-100' : 'opacity-0'}`}>
                  {cred}
                </div>
              </motion.div>
            ))}
          </div>

          {/* The Master Key (Center Ring) */}
          <motion.div 
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-32 h-32 border-[0.5px] border-[#7B61FF]/30 rounded-full flex items-center justify-center bg-[#050506]/50 backdrop-blur-md"
            style={{ opacity: nodeOpacity, scale: scrollYProgress }}
          >
            <div className="w-16 h-16 border border-white/10 rounded-full flex items-center justify-center">
              <div className="w-1 h-4 bg-[#F2EEE5] rounded-full" />
            </div>
            
            {/* Orbital ring */}
            <motion.div 
              className="absolute inset-[-10px] border border-white/5 rounded-full border-t-[#7B61FF]/50"
              animate={{ rotate: 360 }}
              transition={{ duration: 10, repeat: Infinity, ease: 'linear' }}
            />
          </motion.div>

        </div>

        {/* Text Content */}
        <div className="w-full md:w-1/2 md:pl-12">
          <h2 className="text-4xl md:text-6xl font-serif tracking-tight text-[#F2EEE5] mb-8 leading-tight">
            One key.<br />
            Everything protected.
          </h2>
          <p className="text-[#96939A] text-sm font-light leading-relaxed mb-8 max-w-md">
            Your master password is the cryptographic root. It is never transmitted, stored, or known to us. It mathematically unlocks your unique encryption tree, granting you absolute sovereignty over your credentials.
          </p>
          <div className="flex gap-6 border-t border-white/5 pt-8">
            <div>
              <div className="text-[10px] text-[#68676A] uppercase tracking-widest mb-1">Architecture</div>
              <div className="text-xs font-mono text-[#F2EEE5]">PBKDF2-HMAC-SHA256</div>
            </div>
            <div>
              <div className="text-[10px] text-[#68676A] uppercase tracking-widest mb-1">Iterations</div>
              <div className="text-xs font-mono text-[#F2EEE5]">600,000+</div>
            </div>
          </div>
        </div>

      </div>
    </section>
  );
};
