// Dismisses the intro loader that prerender.mjs inlines into index.html
// (see scripts/loader.mjs). Shown at most once per browser session.

const MIN_MS = 900; // let the shield draw and the lock close
const MAX_MS = 2500; // never hold the page longer than this

const pageLoaded = () =>
  new Promise<void>((resolve) => {
    if (document.readyState === 'complete') resolve();
    else window.addEventListener('load', () => resolve(), { once: true });
  });

export function dismissLoader() {
  const el = document.getElementById('vg-loader');
  if (!el) return;
  try { sessionStorage.setItem('vg-intro', '1'); } catch { /* private mode */ }

  const elapsed = performance.now();
  const ready = Promise.all([pageLoaded(), document.fonts?.ready ?? Promise.resolve()]);
  const cap = new Promise((r) => setTimeout(r, Math.max(0, MAX_MS - elapsed)));
  const atLeast = new Promise((r) => setTimeout(r, Math.max(0, MIN_MS - elapsed)));

  Promise.race([ready, cap])
    .then(() => atLeast)
    .then(() => {
      document.documentElement.classList.add('vg-loaded');
      setTimeout(() => el.remove(), 600);
    });
}
