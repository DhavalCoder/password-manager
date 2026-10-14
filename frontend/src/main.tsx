// Entry router. Logged-out visitors on "/" get the small, prerendered landing
// bundle; everyone else loads the full app. Both are code-split.

const root = document.getElementById('root')!;
const isLandingPath = window.location.pathname === '/' || window.location.pathname === '/welcome';
const hasSession = (() => {
  try {
    return Object.keys(localStorage).some((k) => k.startsWith('sb-') && k.endsWith('-auth-token'));
  } catch {
    return false;
  }
})();

if (isLandingPath && !hasSession) {
  if (window.location.pathname === '/welcome') window.history.replaceState(null, '', '/');
  import('./landing/entry-client').then(({ mountLanding }) => mountLanding(root));
} else {
  // Drop any prerendered landing markup (and the intro loader) before the app takes over.
  root.replaceChildren();
  document.getElementById('vg-loader')?.remove();
  import('./app-entry');
}
