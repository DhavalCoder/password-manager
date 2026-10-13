import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';

// Positions are fixed at module load so renders stay pure.
const HERO_PARTICLES = Array.from({ length: 40 }, () => ({ top: Math.random() * 100, left: Math.random() * 100 }));

export function Hero() {
  const containerRef = useRef<HTMLDivElement>(null);
  const invisibleRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!containerRef.current || !invisibleRef.current) return;

    // Subtle floating particles
    const particles = containerRef.current.querySelectorAll('.hero-particle');
    particles.forEach((p) => {
      gsap.to(p, {
        y: 'random(-50, 50)',
        x: 'random(-50, 50)',
        opacity: 'random(0.1, 0.6)',
        duration: 'random(3, 8)',
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
    });

    // Dissolve effect loop on the word "invisible"
    const tl = gsap.timeline({ repeat: -1, yoyo: true });
    tl.to(invisibleRef.current, {
      opacity: 0.2,
      filter: 'blur(8px)',
      duration: 3,
      ease: 'power2.inOut',
    });
    
  }, []);

  return (
    <section 
      ref={containerRef}
      className="relative min-h-[100svh] flex flex-col items-center justify-center px-6 text-center overflow-hidden bg-[#050506]"
    >
      {/* Subtle Violet Glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[60vw] h-[60vw] bg-[#7B61FF]/5 rounded-full blur-[100px] pointer-events-none" />
      
      {/* DOM Particles */}
      {HERO_PARTICLES.map((pos, i) => (
        <div 
          key={i}
          className="hero-particle absolute w-[2px] h-[2px] bg-white rounded-full opacity-0"
          style={{
            top: `${pos.top}%`,
            left: `${pos.left}%`,
            boxShadow: '0 0 10px rgba(123, 97, 255, 0.5)'
          }}
        />
      ))}

      <div className="relative z-10 max-w-5xl mx-auto flex flex-col items-center">
        <h1 className="text-[3.5rem] md:text-[6.5rem] lg:text-[7.5rem] font-serif text-[#F2EEE5] leading-[1.05] tracking-[-0.02em] mb-10 md:mb-12">
          Your passwords <br className="hidden md:block" />
          should be <span ref={invisibleRef} className="italic text-glow relative inline-block text-white/90">invisible.</span>
        </h1>
        
        <div className="flex flex-col items-center gap-5 mt-4">
          <span className="text-[9px] md:text-[11px] font-sans uppercase tracking-[0.4em] text-[#7B61FF] font-semibold">
            Zero-Knowledge Password Manager
          </span>
          <p className="text-[15px] md:text-[19px] text-[#96939A] font-sans font-light max-w-md md:max-w-xl leading-relaxed">
            You shouldn't have to trust us. <br className="md:hidden" />
            That's the point.
          </p>
        </div>

        <div className="flex flex-col md:flex-row items-center gap-6 mt-16 md:mt-20">
          <Link to="/login" className="px-9 py-4 rounded-full bg-[#F2EEE5] text-[#050506] font-medium text-[11px] uppercase tracking-[0.2em] hover:bg-white transition-colors duration-500">
            Get VaultGuru
          </Link>
          <a href="#how-it-works" className="text-[11px] uppercase tracking-[0.2em] text-[#96939A] hover:text-[#F2EEE5] transition-colors duration-500 flex items-center gap-2 group">
            See how it works <span className="text-sm font-light transition-transform duration-500 group-hover:translate-x-1 group-hover:-translate-y-1">↗</span>
          </a>
        </div>
      </div>
    </section>
  );
}
