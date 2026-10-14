// Dismisses the intro loader that prerender.mjs inlines into index.html
// (see scripts/loader.mjs). Shown at most once per browser session.
//
// It stays up until the page has loaded AND the scroll film's frames have
// downloaded, with a real progress bar, but never longer than MAX_MS: on a
// bad connection the page is shown and the film keeps loading behind it.
import { onFilmProgress } from './filmProgress';

const MIN_MS = 900; // let the shield draw and the lock close
const MAX_MS = 10_000; // never hold the page longer than this
const PAGE_SHARE = 0.15; // of the bar; the film's frames are the rest

const pageLoaded = () =>
  new Promise<void>((resolve) => {
    if (document.readyState === 'complete') resolve();
    else window.addEventListener('load', () => resolve(), { once: true });
  });

export function dismissLoader() {
  const el = document.getElementById('vg-loader');
  if (!el) return;
  if (document.documentElement.classList.contains('vg-intro-seen')) { el.remove(); return; }
  try { sessionStorage.setItem('vg-intro', '1'); } catch { /* private mode */ }

  const bar = el.querySelector<HTMLElement>('.l-bar i');
  const pct = el.querySelector<HTMLElement>('.l-pct');
  el.classList.add('l-live');

  let pageDone = false;
  let film = { loaded: 0, total: 0, done: false };
  let finished = false;
  let stop = () => {};

  const render = () => {
    const filmShare = film.total ? film.loaded / film.total : film.done ? 1 : 0;
    const value = (pageDone ? PAGE_SHARE : 0.05) + (1 - PAGE_SHARE) * filmShare;
    if (bar) bar.style.transform = `scaleX(${Math.max(0.04, Math.min(1, value)).toFixed(3)})`;
    if (pct) pct.textContent = `${Math.round(Math.min(1, value) * 100)}%`;
  };

  const finish = () => {
    if (finished) return;
    finished = true;
    stop();
    if (bar) bar.style.transform = 'scaleX(1)';
    if (pct) pct.textContent = '100%';
    const wait = Math.max(0, MIN_MS - performance.now());
    setTimeout(() => {
      document.documentElement.classList.add('vg-loaded');
      setTimeout(() => el.remove(), 600);
    }, wait + 250);
  };

  const check = () => { render(); if (pageDone && film.done) finish(); };
  stop = onFilmProgress((p) => { film = p; check(); });
  Promise.all([pageLoaded(), document.fonts?.ready ?? Promise.resolve()]).then(() => { pageDone = true; check(); });
  setTimeout(finish, Math.max(0, MAX_MS - performance.now()));
  render();
}
