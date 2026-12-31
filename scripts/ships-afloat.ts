// Do ships ever lie over land? Every coast and every sea, with ships sent to random places, inland too.
// npx tsx scripts/ships-afloat.ts [part] [parts]
import { Cover } from '../src/shared/battlefield';
import { TILES, isSea } from '../src/shared/map';
import { addSupport, cellIdx, createWego, fieldOf, runRound, setOrders, type WBattle } from '../src/shared/wego/sim';
import { WSTAT } from '../src/shared/wego/stats';
const part = +(process.argv[2] ?? 0), parts = +(process.argv[3] ?? 1), SHIPS = ['battleship', 'cruiser', 'destroyer', 'submarine'] as const;
let q = 7 + part; const rnd = () => (q = (q * 48271) % 2147483647) / 2147483647;
let points = 0, centre = 0, hull = 0, fights = 0; const bad = new Map<string, number>();
const at = (b: WBattle, x: number, y: number, way: number, type: string) => {
  const f = fieldOf(b), S = f.n * f.cell, L = WSTAT[type as 'cruiser']!.berth! * 0.95, a = (way * Math.PI) / 180, dry = (px: number, py: number) => px >= 0 && py >= 0 && px < S && py < S && f.cover[cellIdx(f, px, py)] !== Cover.Water;
  points++; if (dry(x, y)) centre++; if (dry(x + Math.sin(a) * L, y - Math.cos(a) * L) || dry(x - Math.sin(a) * L, y + Math.cos(a) * L)) { hull++; bad.set(TILES[b.tile].name + ' ' + type, (bad.get(TILES[b.tile].name + ' ' + type) ?? 0) + 1); }
};
for (const t of TILES.filter((t, i) => i % parts === part && (isSea(t.id) || t.neighbors.some((n) => isSea(n))))) {
  const sea = isSea(t.id), from = t.neighbors[Math.floor(rnd() * t.neighbors.length)], unit = (o: string, i: number, type: string) => ({ id: o + i, owner: o, type }) as any;
  const b = createWego({ tile: t.id, from: sea && !isSea(from) ? undefined : from, seed: 1 + Math.floor(rnd() * 1e6), attacker: 'A', defender: 'D', units: sea ? [...SHIPS.map((s, i) => unit('A', i, s)), unit('A', 4, 'carrier'), ...SHIPS.map((s, i) => unit('D', i, s))] : [unit('A', 8, 'infantry'), unit('D', 8, 'infantry')] });
  if (!sea) for (const o of ['A', 'D'] as const) SHIPS.forEach((type, i) => addSupport(b, unit(o, i, type), o));
  fights++; const S = 12000;
  for (const u of b.units) if (WSTAT[u.type]!.naval) at(b, u.x, u.y, u.facing, u.type);
  for (let r = 0; r < 4 && !b.result; r++) {
    for (const o of ['A', 'D'] as const) setOrders(b, o, Object.fromEntries(b.units.filter((u) => u.side === o && WSTAT[u.type]!.naval).map((u) => [u.id, { k: 'move', to: [rnd() * S, rnd() * S], speed: 'fast' }])));
    runRound(b);
    for (const u of b.units) { const k = b.track[u.id]; if (!k || !WSTAT[u.type]!.naval) continue; for (let i = 0; i < k.length; i += 3) at(b, k[i], k[i + 1], k[i + 2], u.type); }
  }
}
console.log(`${fights} fields, ${points} places: ${centre} on land, ${hull} with an end over land (${((hull / points) * 100).toFixed(2)}%)`, [...bad].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => k + ' ' + v).join('; '));
