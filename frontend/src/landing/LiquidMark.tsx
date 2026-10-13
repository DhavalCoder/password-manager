import { lazy, useEffect, useRef, useState } from 'react';
import { Optional } from './Optional';

const LiquidMarkCanvas = lazy(() => import('./LiquidMarkCanvas'));

function StaticShield() {
  return (
    <svg viewBox="0 0 24 24" className="absolute inset-[5%] h-[90%] w-[90%] text-glow-400/80" fill="currentColor">
      <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
    </svg>
  );
}

/**
 * The VaultGuru shield in liquid metal (Paper shaders). A static violet shield
 * renders first (and stays for reduced motion, no WebGL, or a failed load); the shader loads
 * only when the mark scrolls near the viewport.
 */
export function LiquidMark({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { io.disconnect(); setLive(true); }
    }, { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={ref} aria-hidden="true" className={`relative ${className}`}>
      {!live && <StaticShield />}
      {live && <Optional fallback={<StaticShield />}><LiquidMarkCanvas /></Optional>}
    </div>
  );
}
