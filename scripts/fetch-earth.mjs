// Downloads public-domain NASA earth imagery (via Wikimedia Commons) into public/assets/earth/.
// Usage: node scripts/fetch-earth.mjs
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve('public/assets/earth');
const UA = 'annexation-asset-fetch/1.0';
const FILES = [
  {
    out: 'color.jpg',
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/8f/Whole_world_-_land_and_oceans_12000.jpg/3840px-Whole_world_-_land_and_oceans_12000.jpg',
    credit: 'NASA Visible Earth, "Blue Marble: Land Surface, Ocean Color and Sea Ice" — public domain. https://commons.wikimedia.org/wiki/File:Whole_world_-_land_and_oceans_12000.jpg',
  },
  {
    out: 'night.jpg',
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/ba/The_earth_at_night.jpg/3840px-The_earth_at_night.jpg',
    credit: 'NASA Earth Observatory / NOAA NGDC, "The Earth at Night" — public domain. https://commons.wikimedia.org/wiki/File:The_earth_at_night.jpg',
  },
];

fs.mkdirSync(OUT, { recursive: true });
for (const f of FILES) {
  const r = await fetch(f.url, { headers: { 'User-Agent': UA } });
  if (!r.ok) throw new Error(`${f.out}: HTTP ${r.status}`);
  const type = r.headers.get('content-type') ?? '';
  if (!type.startsWith('image/')) throw new Error(`${f.out}: unexpected ${type}`);
  const buf = Buffer.from(await r.arrayBuffer());
  fs.writeFileSync(path.join(OUT, f.out), buf);
  console.log(`${f.out}: ${(buf.length / 1e6).toFixed(2)} MB`);
}
const credits = path.resolve('public/assets/CREDITS.md');
let text = fs.existsSync(credits) ? fs.readFileSync(credits, 'utf8') : '# Asset credits\n\nSource, author, licence and URL for every third-party asset.\n';
for (const f of FILES) if (!text.includes(f.url.split('/').pop())) text += `\n- \`earth/${f.out}\` — ${f.credit} (file: ${f.url.split('/').pop()})`;
fs.writeFileSync(credits, text.trimEnd() + '\n');
console.log('credits updated');
