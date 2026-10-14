// Download progress of the scroll film's frames, shared between ScrollFilm
// (which reports it) and the intro loader (which shows it).

export interface FilmProgress {
  loaded: number;
  total: number;
  done: boolean;
}

let latest: FilmProgress | null = null;
const listeners = new Set<(p: FilmProgress) => void>();

export function reportFilmProgress(p: FilmProgress) {
  latest = p;
  listeners.forEach((l) => l(p));
}

/** Calls `listener` now (if anything was reported yet) and on every update. */
export function onFilmProgress(listener: (p: FilmProgress) => void) {
  listeners.add(listener);
  if (latest) listener(latest);
  return () => { listeners.delete(listener); };
}

/** True while the first-visit intro loader is on screen. */
export const introLoaderActive = () =>
  !!document.getElementById('vg-loader') && !document.documentElement.classList.contains('vg-intro-seen');

/** Whether this browser decodes AVIF (checked once with a 2x2 image). */
let avif: Promise<boolean> | null = null;
export function supportsAvif() {
  avif ??= new Promise<boolean>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img.width > 0);
    img.onerror = () => resolve(false);
    img.src = 'data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAAD5bWV0YQAAAAAAAAAvaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAFBpY3R1cmVIYW5kbGVyAAAAAA5waXRtAAAAAAABAAAAHmlsb2MAAAAARAAAAQABAAAAAQAAASEAAAAUAAAAKGlpbmYAAAAAAAEAAAAaaW5mZQIAAAAAAQAAYXYwMUNvbG9yAAAAAGppcHJwAAAAS2lwY28AAAAUaXNwZQAAAAAAAAACAAAAAgAAABBwaXhpAAAAAAMICAgAAAAMYXYxQ4EADAAAAAATY29scm5jbHgAAgACAAIAAAAAF2lwbWEAAAAAAAAAAQABBAECgwQAAAAcbWRhdAoFGAA2wCAyCx/wAABYAAAAAK8w';
  });
  return avif;
}
