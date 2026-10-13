import { lazy, useEffect, useState } from 'react';
import { Optional } from './Optional';

const HeroGradient = lazy(() => import('./HeroGradient'));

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
 * Slow WebGL brand gradient behind the hero (ShaderGradient on
 * react-three-fiber). It is fetched only after the visitor's first
 * interaction, so it never competes with page load; the static CSS
 * background underneath is the complete design without it.
 */
export function HeroScene() {
  const [ready, setReady] = useState(false);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (!wants3D()) return;
    let cancelled = false;
    let started = false;

    const start = () => {
      INTERACTIONS.forEach((e) => window.removeEventListener(e, onFirstInteraction));
      if (!cancelled && hasWebGL2()) setReady(true);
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
    };
  }, []);

  // Fade in a beat after the canvas mounts so the first WebGL frame isn't a flash.
  useEffect(() => {
    if (!ready) return;
    const t = window.setTimeout(() => setShown(true), 400);
    return () => window.clearTimeout(t);
  }, [ready]);

  return (
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 transition-opacity duration-[1500ms] ${shown ? 'opacity-70' : 'opacity-0'}`}>
      {ready && <Optional><HeroGradient /></Optional>}
    </div>
  );
}
