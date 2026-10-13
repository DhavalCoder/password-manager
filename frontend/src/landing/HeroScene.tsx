import { useEffect, useRef, useState } from 'react';

/** Cheap checks: should this visitor get 3D at all? (No WebGL probing here.) */
function wants3D() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  if (!window.matchMedia('(min-width: 1024px)').matches) return false; // phones/tablets: skip
  const nav = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string }; deviceMemory?: number };
  if (nav.connection?.saveData || /2g/.test(nav.connection?.effectiveType ?? '')) return false;
  return (nav.hardwareConcurrency ?? 8) >= 4 && (nav.deviceMemory ?? 8) >= 4;
}

function hasWebGL2() {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

const INTERACTIONS = ['pointermove', 'pointerdown', 'scroll', 'keydown', 'touchstart'] as const;

/**
 * Decorative 3D "vault core" behind the hero demo. three.js is fetched only
 * after the visitor's first interaction, so it never competes with page load
 * (LCP / blocking time); the static design is complete without it.
 */
export function HeroScene() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!wants3D()) return;
    let cleanup: (() => void) | undefined;
    let cancelled = false;
    let started = false;

    const start = () => {
      INTERACTIONS.forEach((e) => window.removeEventListener(e, onFirstInteraction));
      if (cancelled || !hasWebGL2()) return;
      import('./vaultCore').then(({ mountVaultCore }) => {
        if (cancelled || !canvasRef.current) return;
        cleanup = mountVaultCore(canvasRef.current);
        setReady(true);
      });
    };
    function onFirstInteraction() {
      if (started) return;
      started = true;
      if (window.requestIdleCallback) window.requestIdleCallback(start, { timeout: 500 });
      else window.setTimeout(start, 50);
    }
    INTERACTIONS.forEach((e) => window.addEventListener(e, onFirstInteraction, { once: true, passive: true }));

    return () => {
      cancelled = true;
      INTERACTIONS.forEach((e) => window.removeEventListener(e, onFirstInteraction));
      cleanup?.();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      // Anchored right so it never runs under the hero copy.
      className={`pointer-events-none absolute -top-[22%] -right-[18%] h-[144%] w-[118%] transition-opacity duration-1000 ${ready ? 'opacity-100' : 'opacity-0'}`}
    />
  );
}
