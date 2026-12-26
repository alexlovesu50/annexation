// Gives the tiles their names (scripts/tile-names.txt): real provinces, states and prefectures on land, real waters at
// sea. Refuses a land name whose place does not lie in the tile. Run after gen:map (which numbers the tiles).
import { readFileSync, writeFileSync } from 'node:fs';
import type { MapData } from '../src/shared/types';

const file = new URL('../src/shared/mapdata.json', import.meta.url);
const map: MapData = JSON.parse(readFileSync(file, 'utf8'));
const inside = (path: string, x: number, y: number) => {
  let odd = false;
  for (const part of path.split('M').filter(Boolean)) {
    const r = part.replace(/Z/g, '').split('L').map((q) => q.split(',').map(Number));
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) odd = !odd;
  }
  return odd;
};
const wrong: string[] = [];
for (const line of readFileSync(new URL('./tile-names.txt', import.meta.url), 'utf8').split(/\r?\n/)) {
  if (!line.trim() || line.startsWith('#')) continue;
  const [id, name, at] = line.split('|'), t = map.tiles[+id];
  if (at) {
    const [lon, lat] = at.split(',').map(Number), x = ((((lon + 169) % 360) + 360) % 360) * 6, y = (78 - lat) * 6;
    if (!name.startsWith(t.country + ' — ') || !inside(t.path, x, y)) wrong.push(`${line}  (tile ${t.name}; ${map.tiles.find((o) => o.kind === 'land' && inside(o.path, x, y))?.id})`);
  } else if (t.kind !== 'sea') wrong.push(line);
  t.name = name;
}
const seen = new Set<string>();
for (const t of map.tiles) { if (seen.has(t.name) || / (\d+|[IVX]{2,}|V|X)$| — (North|South|East|West|Central)\w*$/.test(t.name)) wrong.push('left as is or twice: ' + t.id + ' ' + t.name); seen.add(t.name); }
if (wrong.length) { console.error(wrong.join('\n')); process.exit(1); }
writeFileSync(file, JSON.stringify(map));
console.log(seen.size, 'names');
