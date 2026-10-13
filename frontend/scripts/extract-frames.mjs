// Cuts a video into WebP frames for the scroll film (src/landing/ScrollFilm.tsx).
//
//   node scripts/extract-frames.mjs path/to/video.mp4 [--start 0.4] [--end 7.6]
//
// Writes public/film/{d,m}/0001.webp…, poster.webp and manifest.json.
// Needs ffmpeg on PATH. Desktop: 1600px wide, 15 fps. Mobile: 900px, 10 fps.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const input = args.find((a) => !a.startsWith('--') && !/^\d/.test(a));
const flag = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? Number(args[i + 1]) : undefined; };
if (!input) {
  console.error('Usage: node scripts/extract-frames.mjs <video> [--start s] [--end s]');
  process.exit(1);
}

const out = join(process.cwd(), 'public', 'film');
rmSync(out, { recursive: true, force: true });

const trim = [];
if (flag('start') !== undefined) trim.push('-ss', String(flag('start')));
if (flag('end') !== undefined) trim.push('-to', String(flag('end')));

function cut(dir, width, fps, quality) {
  mkdirSync(join(out, dir), { recursive: true });
  execFileSync('ffmpeg', [
    '-v', 'error', ...trim, '-i', input, '-an',
    '-vf', `fps=${fps},scale=${width}:-2:flags=lanczos`,
    '-c:v', 'libwebp', '-quality', String(quality), '-compression_level', '6',
    join(out, dir, '%04d.webp'),
  ], { stdio: 'inherit' });
  const files = readdirSync(join(out, dir)).filter((f) => f.endsWith('.webp'));
  const bytes = files.reduce((n, f) => n + statSync(join(out, dir, f)).size, 0);
  const height = Math.round((width * 9) / 16);
  console.log(`${dir}: ${files.length} frames, ${(bytes / 1024 / 1024).toFixed(1)} MB`);
  return { count: files.length, width, height, path: `/film/${dir}/%04d.webp` };
}

const desktop = cut('d', 1600, 15, 72);
const mobile = cut('m', 900, 10, 68);

// Poster = first frame, shown before frames stream in and for reduced motion.
execFileSync('ffmpeg', ['-v', 'error', ...trim, '-i', input, '-frames:v', '1', '-vf', 'scale=1600:-2', '-c:v', 'libwebp', '-quality', '75', join(out, 'poster.webp')]);

writeFileSync(join(out, 'manifest.json'), JSON.stringify({ desktop, mobile, poster: '/film/poster.webp' }, null, 2));
console.log('Wrote public/film/manifest.json');
