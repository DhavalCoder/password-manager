// Entry router. Logged-out visitors on "/" get the small, prerendered landing
// bundle; everyone else loads the full app. Both are code-split.

const root = document.getElementById('root')!;
const isLandingPath = window.location.pathname === '/' || window.location.pathname === '/welcome';
const isOAuthCallback =
  window.location.hash.includes('access_token=') ||
  window.location.hash.includes('error=') ||
  window.location.search.includes('code=');
const hasSession = (() => {
  try {
    return Object.keys(localStorage).some((k) => k.startsWith('sb-') && k.endsWith('-auth-token'));
  } catch {
    return false;
  }
})();

// A code file that fails to download (flaky network, or a deploy replaced it)
// would otherwise leave a blank page: reload once, then show a retry screen.
const RETRY_KEY = 'vg-chunk-retry';
function loadFailed(error: unknown) {
  console.error('Failed to load app code', error);
  let retried = false;
  try { retried = sessionStorage.getItem(RETRY_KEY) === '1'; sessionStorage.setItem(RETRY_KEY, '1'); } catch { /* ignore */ }
  if (!retried) { window.location.reload(); return; }
  document.getElementById('vg-loader')?.remove();
  root.innerHTML = `
    <div style="min-height:100vh;display:grid;place-items:center;background:#0B1120;color:#E2E8F0;font-family:system-ui,sans-serif;padding:24px;text-align:center">
      <div style="max-width:380px">
        <p style="font-size:20px;font-weight:700;color:#fff;margin:0 0 8px">Connection problem</p>
        <p style="margin:0 0 20px;color:#94A3B8;line-height:1.5">Part of VaultGuru didn't finish downloading. Check your connection and try again.</p>
        <button onclick="location.reload()" style="background:#34D399;color:#03140E;border:0;border-radius:12px;padding:12px 22px;font-weight:700;font-size:15px;cursor:pointer">Try again</button>
      </div>
    </div>`;
}
window.addEventListener('vite:preloadError', (event) => { event.preventDefault(); loadFailed((event as Event & { payload?: unknown }).payload); });
const loaded = () => { try { sessionStorage.removeItem(RETRY_KEY); } catch { /* ignore */ } };

if (isLandingPath && !hasSession && !isOAuthCallback) {
  if (window.location.pathname === '/welcome') window.history.replaceState(null, '', '/');
  import('./landing/entry-client').then(({ mountLanding }) => { mountLanding(root); loaded(); }, loadFailed);
} else {
  // Ensure the app class is present so prerendered CSS hides the landing markup
  document.documentElement.classList.add('vg-app');
  // Drop any prerendered landing markup (and the intro loader) before the app takes over.
  root.replaceChildren();
  document.getElementById('vg-loader')?.remove();
  import('./app-entry').then(loaded, loadFailed);
}
