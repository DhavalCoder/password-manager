// Turns lucide-react icon definitions into plain SVG strings for the video page.
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const dir = path.resolve('../frontend/node_modules/lucide-react/dist/esm/icons');
const names = ['briefcase', 'users', 'share-2', 'clock', 'shield-check', 'shield-alert', 'rotate-ccw-clock', 'scroll-text', 'key-round', 'file-spreadsheet', 'lock', 'shield', 'arrow-right', 'message-square', 'smartphone', 'refresh-cw'];
const out = {};
for (const n of names) {
  const { __iconData } = await import(pathToFileURL(path.join(dir, `${n}.mjs`)).href);
  out[n] = __iconData.node
    .map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).filter(([k]) => k !== 'key').map(([k, v]) => `${k}="${v}"`).join(' ')}/>`)
    .join('');
}
writeFileSync('icons.json', JSON.stringify(out, null, 1));
console.log(Object.keys(out).length, 'icons');
