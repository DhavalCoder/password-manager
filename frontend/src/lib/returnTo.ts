// Where to go after signing in: a link like /inbox from a share email must
// survive the sign-in (and Google's redirect), so it's kept for this tab.
const KEY = 'vg-return-to';

/** Only same-site paths ("/inbox"), never "//evil.com" or full URLs. */
const safe = (path: string | null) => (path && /^\/(?!\/)[\w\-/?=&.%]*$/.test(path) ? path : null);

export function rememberReturnTo(path: string) {
  if (!safe(path) || path === '/' || path.startsWith('/?') || path.startsWith('/login') || path.startsWith('/signup')) return;
  try { sessionStorage.setItem(KEY, path); } catch { /* private mode */ }
}

/** The remembered path, else "/". Read-only, so it's safe during render. */
export function returnTo() {
  try { return safe(sessionStorage.getItem(KEY)) ?? '/'; } catch { return '/'; }
}

/** Forget it once the person got there. */
export function arrivedAt(path: string) {
  try { if (sessionStorage.getItem(KEY) === path) sessionStorage.removeItem(KEY); } catch { /* private mode */ }
}
