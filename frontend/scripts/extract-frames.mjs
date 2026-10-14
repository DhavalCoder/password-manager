// Cuts a video into still frames for the scroll film (src/landing/ScrollFilm.tsx).
//
//   node scripts/extract-frames.mjs desktop.mp4 [--mobile mobile-9x16.mp4] [--start 0.4] [--end 7.6]
//
// Writes public/film/{d,m}/0001.avif|.webp…, poster.webp and manifest.json.
// Needs ffmpeg (with libaom-av1) on PATH.
//
// Size matters more than frame count here: the page eases between frames at
// the display's refresh rate, so 12 fps of source (every 2nd Veo frame) looks
// smooth. AVIF (~half the bytes of WebP at the same look) is the main format;
// WebP is the fallback for browsers without AVIF.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const valueOf = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const mobileInput = valueOf('mobile');
const input = args.find((a, i) => !a.startsWith('--') && !/^\d/.test(a) && args[i - 1] !== '--mobile');
const flag = (name) => { const v = valueOf(name); return v === undefined ? undefined : Number(v); };
if (!input) {
  console.error('Usage: node scripts/extract-frames.mjs <video> [--mobile <9:16 video>] [--start s] [--end s]');
  process.exit(1);
}

const FPS = 12;
const out = join(process.cwd(), 'public', 'film');
// Cache-buster: frames are cached for a week, so each cut gets new URLs.
const version = Date.now().toString(36);
rmSync(out, { recursive: true, force: true });

const trim = [];
if (flag('start') !== undefined) trim.push('-ss', String(flag('start')));
if (flag('end') !== undefined) trim.push('-to', String(flag('end')));

const megabytes = (dir, ext) => {
  const files = readdirSync(dir).filter((f) => f.endsWith(ext));
  return { count: files.length, mb: files.reduce((n, f) => n + statSync(join(dir, f)).size, 0) / 1024 / 1024 };
};

function cut(dir, source, width) {
  const target = join(out, dir);
  mkdirSync(target, { recursive: true });
  const vf = `fps=${FPS},scale=${width}:-2:flags=lanczos`;
  // AVIF: one still image per frame.
  execFileSync('ffmpeg', ['-v', 'error', ...trim, '-i', source, '-an', '-vf', vf,
    '-c:v', 'libaom-av1', '-still-picture', '1', '-crf', '40', '-cpu-used', '6', '-pix_fmt', 'yuv420p',
    '-f', 'image2', join(target, '%04d.avif')], { stdio: 'inherit' });
  // WebP fallback.
  execFileSync('ffmpeg', ['-v', 'error', ...trim, '-i', source, '-an', '-vf', vf,
    '-c:v', 'libwebp', '-quality', '55', '-compression_level', '6', join(target, '%04d.webp')], { stdio: 'inherit' });
  const avif = megabytes(target, '.avif');
  const webp = megabytes(target, '.webp');
  console.log(`${dir}: ${avif.count} frames · AVIF ${avif.mb.toFixed(1)} MB · WebP ${webp.mb.toFixed(1)} MB`);
  const probe = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', join(target, '0001.webp')]).toString().trim().split(',');
  return {
    count: avif.count,
    width: Number(probe[0]),
    height: Number(probe[1]),
    path: `/film/${dir}/%04d.avif?v=${version}`,
    fallback: `/film/${dir}/%04d.webp?v=${version}`,
  };
}

const desktop = cut('d', input, 1280);
const mobile = cut('m', mobileInput ?? input, 720);

// Poster = first frame, shown before frames stream in and for reduced motion.
execFileSync('ffmpeg', ['-v', 'error', ...trim, '-i', input, '-frames:v', '1', '-vf', 'scale=1280:-2', '-c:v', 'libwebp', '-quality', '70', join(out, 'poster.webp')]);

writeFileSync(join(out, 'manifest.json'), JSON.stringify({ desktop, mobile, poster: `/film/poster.webp?v=${version}` }, null, 2));
console.log('Wrote public/film/manifest.json');
