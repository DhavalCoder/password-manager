import React, { useRef, useEffect } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

export const EncryptionJourney = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const pathRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current || !pathRef.current) return;

    // GSAP animation for the horizontal flow
    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: containerRef.current,
        start: 'top center',
        end: 'bottom center',
        scrub: 1,
      }
    });

    // Animate data particles along the path
    const particles = pathRef.current.querySelectorAll('.data-particle');
    
    gsap.set(particles, { x: 0, opacity: 0 });
    
    tl.to(particles, {
      x: '100%',
      opacity: 1,
      stagger: 0.1,
      duration: 2,
      ease: 'none'
    }).to(particles, {
      opacity: 0,
      stagger: 0.1,
      duration: 0.5,
      ease: 'power2.out'
    }, "-=0.5");

    return () => {
      tl.kill();
      ScrollTrigger.getAll().forEach(t => t.kill());
    };
  }, []);

  return (
    <section ref={containerRef} className="py-32 relative bg-[#050506] overflow-hidden border-t border-white/[0.02]">
      
      {/* Background Grid & Light */}
      <div className="absolute inset-0 opacity-[0.03] pointer-events-none bg-[linear-gradient(rgba(255,255,255,0.6)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.6)_1px,transparent_1px)] bg-[size:32px_32px]" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-[#7B61FF] rounded-full blur-[200px] opacity-[0.03] pointer-events-none" />

      <div className="max-w-[1200px] mx-auto px-6 relative z-10">
        
        <div className="mb-24 md:w-1/3">
          <h2 className="text-3xl md:text-5xl font-serif tracking-tight text-[#F2EEE5] mb-6">
            The encryption journey.
          </h2>
          <p className="text-[#96939A] text-sm font-light leading-relaxed">
            Data never leaves your device in plaintext. Before transmission, it is subjected to military-grade AES-256 encryption, mathematically guaranteeing your privacy.
          </p>
        </div>

        {/* Technical Diagram */}
        <div className="relative py-20" ref={pathRef}>
          
          {/* Main Horizontal Line */}
          <div className="absolute top-1/2 left-0 w-full h-[1px] bg-white/10 -translate-y-1/2" />
          
          {/* Moving Particles (CSS animated for continuous flow) */}
          <div className="absolute top-1/2 left-0 w-full h-full -translate-y-1/2 overflow-hidden pointer-events-none">
            {[...Array(5)].map((_, i) => (
              <motion.div
                key={i}
                className="absolute top-1/2 left-0 w-1.5 h-1.5 bg-[#7B61FF] rounded-full shadow-[0_0_10px_#7B61FF]"
                initial={{ x: '-10%', y: '-50%', opacity: 0 }}
                animate={{ 
                  x: ['-10%', '110%'],
                  opacity: [0, 1, 1, 0],
                  scale: [1, 1.5, 0.5, 0]
                }}
                transition={{
                  duration: 3,
                  repeat: Infinity,
                  delay: i * 0.8,
                  ease: "linear"
                }}
              />
            ))}
          </div>

          <div className="relative flex justify-between items-center w-full">
            
            {/* Stage 1: Device */}
            <div className="flex flex-col items-center gap-4 bg-[#050506] px-4 relative z-10 group">
              <div className="w-16 h-16 border border-white/10 bg-[#0A0A0C] flex items-center justify-center rounded-xl group-hover:border-white/30 transition-colors">
                <div className="w-6 h-10 border border-white/20 rounded-md" />
              </div>
              <span className="text-[10px] uppercase tracking-widest text-[#96939A]">Your Device</span>
            </div>

            {/* Stage 2: Local Encryption */}
            <div className="flex flex-col items-center gap-4 bg-[#050506] px-4 relative z-10">
              <div className="w-16 h-16 border border-[#7B61FF]/30 bg-[#7B61FF]/5 flex items-center justify-center rounded-xl overflow-hidden relative">
                {/* Compression Visual */}
                <motion.div 
                  className="w-full h-[1px] bg-[#7B61FF] absolute"
                  animate={{ top: ['0%', '100%'] }}
                  transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }}
                />
                <span className="text-[10px] font-mono text-[#7B61FF]">E(x)</span>
              </div>
              <span className="text-[10px] uppercase tracking-widest text-[#96939A]">Local Encryption</span>
            </div>

            {/* Stage 3: AES-256 */}
            <div className="flex flex-col items-center gap-4 bg-[#050506] px-4 relative z-10">
              <div className="w-16 h-16 border border-white/10 bg-[#0A0A0C] flex flex-col items-center justify-center rounded-xl">
                <span className="text-xs font-mono text-white/50">2^256</span>
              </div>
              <span className="text-[10px] uppercase tracking-widest text-[#96939A]">AES-256</span>
            </div>

            {/* Stage 4: Encrypted Vault */}
            <div className="flex flex-col items-center gap-4 bg-[#050506] px-4 relative z-10">
              <div className="w-20 h-20 border border-white/10 bg-[#0A0A0C] flex items-center justify-center rounded-xl relative overflow-hidden">
                <div className="absolute inset-0 opacity-20 mix-blend-overlay bg-[radial-gradient(circle_at_20%_20%,rgba(255,255,255,0.45)_0_1px,transparent_1px)] bg-[size:6px_6px]" />
                <div className="grid grid-cols-3 gap-1 p-2">
                  {[...Array(9)].map((_, i) => (
                    <motion.div 
                      key={i}
                      className="w-2 h-2 bg-white/10 rounded-sm"
                      animate={{ opacity: [0.3, 1, 0.3] }}
                      transition={{ duration: 2, repeat: Infinity, delay: i * 0.2 }}
                    />
                  ))}
                </div>
              </div>
              <span className="text-[10px] uppercase tracking-widest text-[#F2EEE5]">Encrypted Vault</span>
            </div>

          </div>
        </div>

      </div>
    </section>
  );
};
