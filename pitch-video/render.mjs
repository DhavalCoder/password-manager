// Renders pitch.template.html to vaultguru-pitch.mp4, frame by frame.
//   node render.mjs            full 30 s video (900 frames @ 30 fps)
//   node render.mjs stills     a few still frames to check the design
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const FPS = 30;
const DURATION_MS = 30000;
const stillsOnly = process.argv[2] === 'stills';

// 1. Inline the icons.
const icons = JSON.parse(readFileSync('icons.json', 'utf8'));
const html = readFileSync('pitch.template.html', 'utf8').replace(/\{\{([a-z0-9-]+)\}\}/g, (_, name) => {
  if (!icons[name]) throw new Error(`Unknown icon ${name}`);
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`;
});
writeFileSync('pitch.html', html);

// 2. Drive Chrome.
const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--allow-file-access-from-files', '--hide-scrollbars', '--force-color-profile=srgb'],
  defaultViewport: { width: 1920, height: 1080, deviceScaleFactor: 1 },
});
const page = await browser.newPage();
page.on('console', (m) => m.type() === 'error' && console.error('page:', m.text()));
page.on('requestfailed', (r) => console.error('failed:', r.url()));
await page.goto(pathToFileURL(path.resolve('pitch.html')).href + '?render', { waitUntil: 'load' });
await page.evaluate(() => window.ready());

const out = path.resolve(stillsOnly ? 'stills' : 'frames');
mkdirSync(out, { recursive: true });
for (const f of readdirSync(out)) rmSync(path.join(out, f), { force: true });

const times = stillsOnly
  ? [1500, 3000, 5200, 9600, 13800, 17200, 21500, 25300, 29000]
  : Array.from({ length: (DURATION_MS / 1000) * FPS }, (_, i) => (i * 1000) / FPS);

for (const [i, ms] of times.entries()) {
  await page.evaluate((t) => window.seek(t), ms);
  // Let the film frame swap and styles settle before capturing.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const name = stillsOnly ? `t${String(ms).padStart(5, '0')}.png` : `${String(i + 1).padStart(4, '0')}.jpg`;
  await page.screenshot({ path: path.join(out, name), type: stillsOnly ? 'png' : 'jpeg', quality: stillsOnly ? undefined : 95 });
  if (!stillsOnly && i % 90 === 0) console.log(`frame ${i + 1}/${times.length}`);
}
await browser.close();

// 3. Encode.
if (!stillsOnly) {
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', path.join(out, '%04d.jpg'),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
    'vaultguru-pitch.mp4'], { stdio: 'inherit' });
  rmSync(out, { recursive: true, force: true });
  console.log('Wrote vaultguru-pitch.mp4');
}
