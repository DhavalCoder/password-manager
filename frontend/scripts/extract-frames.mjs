// Cuts a video into WebP frames for the scroll film (src/landing/ScrollFilm.tsx).
//
//   node scripts/extract-frames.mjs desktop.mp4 [--mobile mobile-9x16.mp4] [--start 0.4] [--end 7.6]
//
// Writes public/film/{d,m}/0001.webp…, poster.webp and manifest.json.
// Needs ffmpeg on PATH. Every source frame is kept (Veo exports 24 fps); the
// page eases between them at the display's refresh rate. Desktop: 1280px wide.
// Mobile: the 9:16 video if given (720px wide), else the desktop video (720px).
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const valueOf = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const mobileInput = valueOf('mobile');
const input = args.find((a, i) => !a.startsWith('--') && !/^\d/.test(a) && args[i - 1] !== '--mobile');
const flag = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? Number(args[i + 1]) : undefined; };
if (!input) {
  console.error('Usage: node scripts/extract-frames.mjs <video> [--mobile <9:16 video>] [--start s] [--end s]');
  process.exit(1);
}

const out = join(process.cwd(), 'public', 'film');
// Cache-buster: frames are cached for a week, so each cut gets new URLs.
const version = Date.now().toString(36);
rmSync(out, { recursive: true, force: true });

const trim = [];
if (flag('start') !== undefined) trim.push('-ss', String(flag('start')));
if (flag('end') !== undefined) trim.push('-to', String(flag('end')));

function cut(dir, source, width, quality) {
  mkdirSync(join(out, dir), { recursive: true });
  execFileSync('ffmpeg', [
    '-v', 'error', ...trim, '-i', source, '-an',
    '-vf', `scale=${width}:-2:flags=lanczos`, '-fps_mode', 'passthrough',
    '-c:v', 'libwebp', '-quality', String(quality), '-compression_level', '6',
    join(out, dir, '%04d.webp'),
  ], { stdio: 'inherit' });
  const files = readdirSync(join(out, dir)).filter((f) => f.endsWith('.webp'));
  const bytes = files.reduce((n, f) => n + statSync(join(out, dir, f)).size, 0);
  console.log(`${dir}: ${files.length} frames, ${(bytes / 1024 / 1024).toFixed(1)} MB`);
  const probe = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', join(out, dir, '0001.webp')]).toString().trim().split(',');
  return { count: files.length, width: Number(probe[0]), height: Number(probe[1]), path: `/film/${dir}/%04d.webp?v=${version}` };
}

const desktop = cut('d', input, 1280, 55);
const mobile = cut('m', mobileInput ?? input, 720, 55);

// Poster = first frame, shown before frames stream in and for reduced motion.
execFileSync('ffmpeg', ['-v', 'error', ...trim, '-i', input, '-frames:v', '1', '-vf', 'scale=1280:-2', '-c:v', 'libwebp', '-quality', '70', join(out, 'poster.webp')]);

writeFileSync(join(out, 'manifest.json'), JSON.stringify({ desktop, mobile, poster: `/film/poster.webp?v=${version}` }, null, 2));
console.log('Wrote public/film/manifest.json');
