import { lazy, useEffect, useRef, useState } from 'react';
import { Optional } from './Optional';
import { introLoaderActive, reportFilmProgress, supportsAvif } from './filmProgress';

/**
 * Scroll-scrubbed film: a short video, pre-cut into still frames
 * (scripts/extract-frames.mjs), drawn on a canvas so that scrolling plays it
 * forwards and backwards. The section is sticky for ~3 screens; three short
 * captions tell the story on top.
 *
 * Progressive: the captions are plain prerendered HTML. On a first visit the
 * frames download behind the intro loader (which shows their progress);
 * otherwise only once the visitor interacts near the section. If
 * /film/manifest.json is missing, or the visitor prefers reduced motion, the
 * poster / gradient simply stays put.
 */

interface FrameSet { count: number; width: number; height: number; path: string; fallback?: string }
interface Manifest { desktop: FrameSet; mobile: FrameSet; poster: string }

const STEPS = [
  { kicker: 'Today', title: 'Client logins, scattered everywhere.', body: 'Spreadsheets, chat threads, sticky notes, one person’s phone.' },
  { kicker: 'On your device', title: 'Encrypted before they leave it.', body: 'AES-256 with a key only your master password unlocks.' },
  { kicker: 'With VaultGuru', title: 'One vault your whole team can use.', body: 'Organized by client. Shared with keys, never passwords.' },
];

// Liquid glass on the closing CTA is a nice-to-have: client-only, lazy.
const GlassCta = lazy(() => import('./GlassCta'));

function FilmCta() {
  return (
    <a href="/signup" className="inline-flex h-12 items-center gap-2 rounded-full border border-white/20 bg-white/10 px-6 text-[15px] font-semibold text-white no-underline backdrop-blur-md transition-colors hover:bg-white/20">
      Create free vault <span aria-hidden="true">→</span>
    </a>
  );
}

const INTERACTIONS = ['scroll', 'wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

const frameUrl = (pattern: string, i: number) => pattern.replace('%04d', String(i + 1).padStart(4, '0'));

export function ScrollFilm() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [step, setStep] = useState(0);
  const [poster, setPoster] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [glass, setGlass] = useState(false);

  useEffect(() => {
    const section = sectionRef.current;
    const canvas = canvasRef.current;
    if (!section || !canvas) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Liquid glass refracts only in Chromium; elsewhere the CSS panel is already right.
    setGlass(!reduced && window.matchMedia('(min-width: 1024px) and (hover: hover)').matches && 'chrome' in window);

    let disposed = false;
    let frames: (HTMLImageElement | null)[] = [];
    let set: FrameSet | null = null;
    let drawn = -1;
    let raf = 0;
    const ctx = canvas.getContext('2d', { alpha: false });

    const progress = () => {
      const rect = section.getBoundingClientRect();
      const travel = rect.height - window.innerHeight;
      return Math.min(1, Math.max(0, -rect.top / (travel || 1)));
    };

    // `shown` eases toward the scroll position every animation frame, so
    // wheel notches and fast flicks glide at the display's refresh rate
    // instead of jumping between frames.
    let shown = progress();
    const ready = (img: HTMLImageElement | null | undefined) => !!img?.complete && img.naturalWidth > 0;

    const paint = (force = false) => {
      setStep(shown < 0.34 ? 0 : shown < 0.67 ? 1 : 2);
      section.style.setProperty('--film-p', shown.toFixed(4));
      if (!set || !ctx) return;
      // Nearest already-loaded frame at or before the target: scrubbing never stalls.
      let i = Math.round(shown * (set.count - 1));
      while (i > 0 && !ready(frames[i])) i--;
      const img = frames[i];
      if (!img || !ready(img) || (i === drawn && !force)) return;
      drawn = i;
      // object-fit: cover
      const { width: cw, height: ch } = canvas;
      const scale = Math.max(cw / img.naturalWidth, ch / img.naturalHeight);
      const w = img.naturalWidth * scale;
      const h = img.naturalHeight * scale;
      ctx.drawImage(img, (cw - w) / 2, (ch - h) / 2, w, h);
    };

    const tick = () => {
      raf = 0;
      const target = progress();
      const gap = target - shown;
      shown = reduced || Math.abs(gap) < 0.0005 ? target : shown + gap * 0.16;
      paint();
      if (shown !== target) raf = requestAnimationFrame(tick);
    };
    const draw = (force = false) => { paint(force); };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(tick); };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
      draw(true);
    };

    // Coarse-to-fine load order (every 8th frame, then 4th, 2nd, rest) so a
    // fast scroll always has something close to show.
    const loadFrames = (s: FrameSet, pattern: string) => {
      set = s;
      frames = new Array(s.count).fill(null);
      const order: number[] = [];
      for (const stride of [8, 4, 2, 1]) for (let i = 0; i < s.count; i += stride) if (!order.includes(i)) order.push(i);
      let next = 0;
      let loaded = 0;
      reportFilmProgress({ loaded, total: s.count, done: false });
      const pump = () => {
        if (disposed || next >= order.length) return;
        const i = order[next++];
        const img = new Image();
        img.decoding = 'async';
        img.onload = img.onerror = () => {
          loaded++;
          reportFilmProgress({ loaded, total: s.count, done: loaded === s.count });
          if (i === 0) setLive(true);
          if (Math.abs(i - Math.round(shown * (s.count - 1))) <= 8) draw(true);
          pump();
        };
        img.src = frameUrl(pattern, i);
        frames[i] = img;
      };
      for (let k = 0; k < 6; k++) pump(); // parallel streams
    };

    const nothingToLoad = () => reportFilmProgress({ loaded: 0, total: 0, done: true });

    const start = async () => {
      try {
        const res = await fetch('/film/manifest.json', { cache: 'no-cache' });
        if (!res.ok || disposed) return nothingToLoad();
        const manifest = (await res.json()) as Manifest;
        setPoster(manifest.poster);
        if (reduced) return nothingToLoad();
        const s = window.matchMedia('(min-width: 768px)').matches ? manifest.desktop : manifest.mobile;
        loadFrames(s, (await supportsAvif()) || !s.fallback ? s.path : s.fallback);
      } catch {
        nothingToLoad(); // no film yet: captions + gradient only
      }
    };

    // First visit: download now, while the intro loader is up (it shows the
    // progress). Otherwise fetch frames only once the visitor is interacting
    // AND near the section, so the film never competes with the page load.
    const eager = introLoaderActive();
    let near = eager;
    let interacted = eager;
    let started = false;
    const maybeStart = () => {
      if (started || !near || !interacted) return;
      started = true;
      start();
    };
    const onInteract = () => {
      interacted = true;
      INTERACTIONS.forEach((e) => window.removeEventListener(e, onInteract));
      maybeStart();
    };
    INTERACTIONS.forEach((e) => window.addEventListener(e, onInteract, { passive: true }));
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { io.disconnect(); near = true; maybeStart(); }
    }, { rootMargin: '150% 0px' });
    io.observe(section);
    // Eager (first visit): still let the page's own files finish first.
    if (eager) {
      if (document.readyState === 'complete') maybeStart();
      else window.addEventListener('load', maybeStart, { once: true });
    }

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    window.addEventListener('scroll', schedule, { passive: true });
    draw();

    return () => {
      disposed = true;
      io.disconnect();
      ro.disconnect();
      INTERACTIONS.forEach((e) => window.removeEventListener(e, onInteract));
      window.removeEventListener('load', maybeStart);
      window.removeEventListener('scroll', schedule);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <section ref={sectionRef} aria-label="How VaultGuru protects client logins" className="vg-film relative h-[300vh]">
      <div className="sticky top-0 h-[100svh] overflow-hidden">
        {/* Background: poster (or a quiet gradient) until frames arrive. */}
        <div aria-hidden="true" className="vg-film-bg absolute inset-0" style={poster ? { backgroundImage: `url(${poster})` } : undefined} />
        <canvas ref={canvasRef} aria-hidden="true" className={`absolute inset-0 h-full w-full transition-opacity duration-700 ${live ? 'opacity-100' : 'opacity-0'}`} />
        <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_35%,rgb(2_6_23/0.75)_100%)]" />
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-ink-900 via-ink-900/60 to-transparent" />

        <div className="absolute inset-x-0 bottom-0 mx-auto max-w-6xl px-4 pb-14 sm:px-6 sm:pb-20">
          <ol className="relative m-0 grid list-none p-0">
            {STEPS.map((s, i) => (
              <li key={s.title} data-active={step === i} className="vg-film-step max-w-xl [grid-area:1/1]">
                <p className="m-0 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-glow-300">{String(i + 1).padStart(2, '0')} · {s.kicker}</p>
                <h2 className="m-0 mt-3 text-3xl font-bold leading-tight tracking-tight text-white sm:text-5xl">{s.title}</h2>
                <p className="m-0 mt-3 text-base text-slate-300 sm:text-lg">{s.body}</p>
                {i === STEPS.length - 1 && (
                  <div className="mt-7 h-12">
                    {glass ? (
                      <Optional fallback={<FilmCta />}><GlassCta /></Optional>
                    ) : <FilmCta />}
                  </div>
                )}
              </li>
            ))}
          </ol>
          <div aria-hidden="true" className="mt-8 h-px w-full max-w-xl overflow-hidden bg-white/10">
            <div className="vg-film-bar h-full origin-left bg-glow-400" />
          </div>
        </div>
      </div>
    </section>
  );
}
