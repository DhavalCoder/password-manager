// Welcome-page intro loader, inlined into dist/index.html by prerender.mjs so
// it paints with the very first frame (no JS needed to show it).
//
// - Landing only: hidden for app routes / signed-in visitors (.vg-app) and
//   after the first view in a browser session (.vg-intro-seen).
// - src/landing/loader.ts dismisses it once the page AND the scroll film's
//   frames have downloaded, showing real progress (min ~0.9s, max 10s).
// - If JavaScript never runs, CSS fades it out by itself after 10.5s.
// - The page is fully rendered underneath, so crawlers and screen readers get
//   the real content; the loader is aria-hidden decoration.

// Lucide "shield" outline + a padlock, on a 64x64 grid.
const SHIELD = 'M52 34c0 13-9.1 19.5-19.9 23.3a2.6 2.6 0 0 1-1.8 0C19.1 53.5 12 47 12 34V15.6a2.6 2.6 0 0 1 2.6-2.6c5.2 0 11.7-3.1 16.2-7.1a3 3 0 0 1 3.9 0c4.6 4 11 7.1 16.2 7.1a2.6 2.6 0 0 1 2.6 2.6z';

export const loaderStyle = `<style id="vg-loader-style">
#vg-loader{position:fixed;inset:0;z-index:100;display:grid;place-items:center;background:radial-gradient(60% 50% at 50% 42%,#1b1640 0%,#0B1120 70%);color:#C4B5FD;font-family:'Plus Jakarta Sans Variable',system-ui,sans-serif;transition:opacity .45s ease,visibility 0s .45s;animation:vg-l-auto .45s ease 10.5s forwards}
.vg-app #vg-loader,.vg-intro-seen #vg-loader{display:none}
.vg-loaded #vg-loader{opacity:0;visibility:hidden;pointer-events:none}
#vg-loader .l-box{display:grid;justify-items:center;gap:18px}
#vg-loader svg{width:112px;height:112px;overflow:visible}
#vg-loader .l-ring{fill:none;stroke:rgb(196 181 253/.14);stroke-width:1.2}
#vg-loader .l-scan{fill:none;stroke:#A78BFA;stroke-width:1.6;stroke-linecap:round;stroke-dasharray:28 170;transform-origin:32px 32px;animation:vg-l-spin 1.4s linear infinite}
#vg-loader .l-shield{fill:rgb(124 92 255/.08);stroke:#A78BFA;stroke-width:2;stroke-linejoin:round;stroke-dasharray:150;stroke-dashoffset:150;animation:vg-l-draw .8s cubic-bezier(.65,0,.35,1) .05s forwards}
#vg-loader .l-body{fill:#A78BFA;opacity:0;animation:vg-l-fade .3s ease .55s forwards}
#vg-loader .l-hole{fill:#0B1120}
#vg-loader .l-shackle{fill:none;stroke:#C4B5FD;stroke-width:2.6;stroke-linecap:round;opacity:0;transform:translateY(-5px);animation:vg-l-fade .25s ease .6s forwards,vg-l-lock .28s cubic-bezier(.5,0,.75,0) .95s forwards}
#vg-loader .l-glow{fill:none;stroke:#A78BFA;stroke-width:2;opacity:0;transform-origin:32px 33px;animation:vg-l-pulse .7s ease-out 1.2s}
#vg-loader .l-name{font-size:15px;font-weight:600;letter-spacing:.02em;color:#fff}
#vg-loader .l-cap{font:500 10.5px/1 'JetBrains Mono Variable',ui-monospace,monospace;letter-spacing:.18em;text-transform:uppercase;color:#8b85b8}
#vg-loader .l-bar{width:132px;height:2px;border-radius:2px;background:rgb(196 181 253/.12);overflow:hidden}
#vg-loader .l-pct{font:500 11px/1 'JetBrains Mono Variable',ui-monospace,monospace;letter-spacing:.14em;color:#8b85b8;min-height:11px;font-variant-numeric:tabular-nums}
#vg-loader.l-live .l-bar i{animation:none;transition:transform .35s ease}
#vg-loader .l-bar i{display:block;height:100%;width:100%;background:#A78BFA;transform-origin:left;transform:scaleX(.04);animation:vg-l-bar 1.8s cubic-bezier(.2,.7,.2,1) forwards}
.vg-loaded #vg-loader .l-bar i{transform:scaleX(1);animation:none;transition:transform .25s ease}
@keyframes vg-l-spin{to{transform:rotate(360deg)}}
@keyframes vg-l-draw{to{stroke-dashoffset:0}}
@keyframes vg-l-fade{to{opacity:1}}
@keyframes vg-l-lock{to{transform:translateY(0)}}
@keyframes vg-l-pulse{0%{opacity:.7;transform:scale(1)}100%{opacity:0;transform:scale(1.6)}}
@keyframes vg-l-bar{to{transform:scaleX(.88)}}
@keyframes vg-l-auto{to{opacity:0;visibility:hidden;pointer-events:none}}
@media (prefers-reduced-motion:reduce){#vg-loader *{animation:none!important}#vg-loader .l-shield{stroke-dashoffset:0}#vg-loader .l-body,#vg-loader .l-shackle{opacity:1;transform:none}#vg-loader .l-scan{display:none}#vg-loader .l-bar i{transform:scaleX(.6)}}
</style>`;

// Runs before first paint: skip the intro on repeat views in this session.
export const loaderGate = `<script>try{if(sessionStorage.getItem("vg-intro"))document.documentElement.classList.add("vg-intro-seen")}catch(e){}</script>`;

export const loaderMarkup = `<div id="vg-loader" aria-hidden="true"><div class="l-box">
<svg viewBox="0 0 64 64">
<circle class="l-ring" cx="32" cy="32" r="30"/>
<circle class="l-scan" cx="32" cy="32" r="30"/>
<path class="l-shield" d="${SHIELD}"/>
<rect class="l-body" x="24.5" y="30" width="15" height="12" rx="2.5"/>
<circle class="l-hole" cx="32" cy="35.4" r="1.6"/><rect class="l-hole" x="31.2" y="35.6" width="1.6" height="3.4" rx=".8"/>
<path class="l-shackle" d="M27.5 30v-3.6a4.5 4.5 0 0 1 9 0V30"/>
<rect class="l-glow" x="24.5" y="30" width="15" height="12" rx="2.5"/>
</svg>
<span class="l-name">VaultGuru</span>
<span class="l-cap">Zero-knowledge · AES-256</span>
<span class="l-bar"><i></i></span>
<span class="l-pct"></span>
</div></div>`;
