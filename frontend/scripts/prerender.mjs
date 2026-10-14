// Post-build: writes the server-rendered landing page into dist/index.html,
// plus SEO tags, structured data and the landing CSS (no flash of unstyled
// content). Crawlers and slow devices get real content without running JS.
import { readFile, writeFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { loaderGate, loaderMarkup, loaderStyle } from './loader.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

const ssrFile = (await readdir(path.join(root, 'dist-ssr'))).find((f) => /^entry-server\.(m?js)$/.test(f));
if (!ssrFile) throw new Error('dist-ssr/entry-server.js not found; run the SSR build first.');
const { render, FAQ, SITE } = await import(pathToFileURL(path.join(root, 'dist-ssr', ssrFile)).href);

const manifest = JSON.parse(await readFile(path.join(dist, '.vite', 'manifest.json'), 'utf8'));
const landing = manifest['src/landing/entry-client.tsx'];
if (!landing) throw new Error('Landing entry missing from Vite manifest.');

// CSS and JS for the landing chunk and everything it statically imports.
// Every JS file gets a modulepreload so the browser fetches them all at once
// instead of discovering them one round-trip at a time (on a slow link each
// round-trip costs seconds).
const css = new Set();
const js = new Set();
const collect = (key, seen = new Set()) => {
  if (seen.has(key)) return;
  seen.add(key);
  const chunk = manifest[key];
  chunk?.css?.forEach((c) => css.add(c));
  if (chunk?.file && key !== 'src/landing/entry-client.tsx') js.add(chunk.file);
  chunk?.imports?.forEach((k) => collect(k, seen));
};
collect('src/landing/entry-client.tsx');

// Preload the Latin subset of the body font (used above the fold).
const fontFile = (await readdir(path.join(dist, 'assets'))).find((f) => /plus-jakarta-sans-latin-wght-normal.*\.woff2$/.test(f));

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const jsonLd = (obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;

const head = [
  `<title>${esc(SITE.title)}</title>`,
  `<meta name="description" content="${esc(SITE.description)}" />`,
  `<link rel="canonical" href="${SITE.url}/" />`,
  `<meta name="theme-color" content="#0B1120" />`,
  `<meta property="og:type" content="website" />`,
  `<meta property="og:site_name" content="${SITE.name}" />`,
  `<meta property="og:title" content="${esc(SITE.title)}" />`,
  `<meta property="og:description" content="${esc(SITE.description)}" />`,
  `<meta property="og:url" content="${SITE.url}/" />`,
  `<meta property="og:image" content="${SITE.url}/og-image.png" />`,
  `<meta property="og:image:width" content="1200" />`,
  `<meta property="og:image:height" content="630" />`,
  `<meta name="twitter:card" content="summary_large_image" />`,
  `<meta name="twitter:title" content="${esc(SITE.title)}" />`,
  `<meta name="twitter:description" content="${esc(SITE.description)}" />`,
  `<meta name="twitter:image" content="${SITE.url}/og-image.png" />`,
  fontFile ? `<link rel="preload" href="/assets/${fontFile}" as="font" type="font/woff2" crossorigin />` : '',
  ...[...css].map((href) => `<link rel="stylesheet" href="/${href}" />`),
  `<link rel="modulepreload" href="/${landing.file}" />`,
  ...[...js].map((file) => `<link rel="modulepreload" href="/${file}" />`),
  // Signed-in users and app routes must not see a flash of the landing page.
  `<style>.vg-app #root>[data-prerendered]{display:none}</style>`,
  `<script>try{if(location.pathname!=="/"||Object.keys(localStorage).some(function(k){return k.indexOf("sb-")===0&&/-auth-token$/.test(k)}))document.documentElement.classList.add("vg-app")}catch(e){}</script>`,
  // Intro loader (scripts/loader.mjs): inline so it paints with the first frame.
  loaderStyle,
  loaderGate,
  jsonLd({
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: SITE.name,
    url: `${SITE.url}/`,
    description: SITE.description,
    applicationCategory: 'SecurityApplication',
    operatingSystem: 'Web browser',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD', description: 'Free during early access' },
  }),
  jsonLd({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  }),
].filter(Boolean).join('\n    ');

const indexPath = path.join(dist, 'index.html');
let html = await readFile(indexPath, 'utf8');
html = html.replace(/<title>[\s\S]*?<\/title>/, '');
html = html.replace('</head>', `    ${head}\n  </head>`);
// Wrap so the "vg-app" rule can hide it; hydration targets the inner tree.
html = html.replace(/<body>/, `<body>
    ${loaderMarkup}`);
html = html.replace('<div id="root"></div>', `<div id="root"><div data-prerendered style="display:contents">${render()}</div></div>`);
await writeFile(indexPath, html);
console.log(`Prerendered landing page into dist/index.html (${css.size} stylesheet(s), font preload: ${fontFile ? 'yes' : 'no'}).`);
