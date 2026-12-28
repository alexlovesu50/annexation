// The carrier came with two gaps in her flight deck (across the stern, and behind the lip of the bow), an after deck a
// step too low and a few pieces hanging in the air. This closes the deck and writes the model the game loads:
//   node scripts/mend-carrier.mjs
// In the file the bow is at +z, the deck lies at y = 0.0806 and the ship is one unit long.
import fs from 'node:fs';

const from = 'assets-src/tripo/carrier.glb', to = 'public/assets/units/carrier/lod0.glb', DECK = 0.0806;
const file = fs.readFileSync(from), jsonLength = file.readUInt32LE(12), json = JSON.parse(file.subarray(20, 20 + jsonLength)), bin = file.subarray(28 + jsonLength);
const prim = json.meshes[0].primitives[0];
const floats = (i) => { const a = json.accessors[i], v = json.bufferViews[a.bufferView], at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0); return Array.from({ length: a.count * 3 }, (_, k) => bin.readFloatLE(at + k * 4)); };
const P = floats(prim.attributes.POSITION), N = floats(prim.attributes.NORMAL);
const ia = json.accessors[prim.indices], io = json.bufferViews[ia.bufferView].byteOffset ?? 0;
if (ia.componentType !== 5125) throw new Error('expected 32-bit indices');
const I = Array.from({ length: ia.count }, (_, k) => bin.readUInt32LE(io + k * 4)), at = (i) => P.slice(i * 3, i * 3 + 3);

// pieces of the model: corners at one place belong together
const place = new Map(), id = [], root = [];
for (let i = 0; i < P.length / 3; i++) { const k = at(i).map((x) => Math.round(x * 1e4)).join(); if (!place.has(k)) { place.set(k, root.length); root.push(root.length); } id.push(place.get(k)); }
const find = (x) => { while (root[x] !== x) x = root[x] = root[root[x]]; return x; };
for (let t = 0; t < I.length; t += 3) { root[find(id[I[t]])] = find(id[I[t + 1]]); root[find(id[I[t]])] = find(id[I[t + 2]]); }
const box = new Map();
for (let i = 0; i < id.length; i++) { const r = find(id[i]), b = box.get(r) ?? box.set(r, [9, 9, 9, -9, -9, -9]).get(r); at(i).forEach((x, c) => { b[c] = Math.min(b[c], x); b[c + 3] = Math.max(b[c + 3], x); }); }
const near = (b, want) => b.every((x, c) => Math.abs(x - want[c]) < 0.0015);
const STRAY = [
  [0.096, 0.084, 0.425, 0.121, 0.09, 0.434],        // a rod over the water off the bow
  [-0.046, 0.099, 0.427, -0.033, 0.105, 0.436],     // a box above the forward deck
];
let gone = 0;
const kept = [];
for (let t = 0; t < I.length; t += 3) {
  const tri = [I[t], I[t + 1], I[t + 2]], b = box.get(find(id[tri[0]]));
  const sunk = tri.every((i) => Math.abs(P[i * 3 + 1] - 0.0762) < 3e-4 && P[i * 3 + 2] < -0.385 && N[i * 3 + 1] > 0.9);   // the after deck, a step too low
  const bar = tri.every((i) => P[i * 3 + 1] > 0.0808 && P[i * 3 + 1] < 0.084 && Math.abs(P[i * 3 + 2] + 0.4712) < 0.0012);   // lies across the landing deck
  if (sunk || bar || STRAY.some((s) => near(b, s))) { gone++; continue; }
  kept.push(...tri);
}
// bulkheads of the hangar end just below the new deck
for (let i = 0; i < P.length / 3; i++) { const [x, y, z] = at(i); if (y > 0.0795 && ((z < -0.366 && x > -0.089 && x < 0.0795 && y < 0.084) || (z > -0.4685 && z < -0.42 && x > -0.0905 && x < 0.0805 && y < 0.082))) P[i * 3 + 1] = 0.079; }

/** A flat face, corners counter-clockwise as seen from the side it faces. */
const face = (...c) => {
  const n = P.length / 3, [a, b, d] = c, e = b.map((x, k) => x - a[k]), f = d.map((x, k) => x - a[k]), m = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...m);
  for (const p of c) { P.push(...p); N.push(...m.map((x) => x / l)); }
  for (let k = 2; k < c.length; k++) kept.push(n, n + k - 1, n + k);
};
const up = (x0, x1, z0, z1, y = DECK) => face([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]);
const L = -0.0899, R = 0.0801, SILL = 0.0762, FLOOR = 0.0576;
up(L, R, -0.4155, -0.3642); up(-0.1065, L, -0.4155, -0.3642); up(L, R, -0.4731, -0.4155); up(L, R, -0.5, -0.4731);
face([-0.1065, 0.064, -0.4155], [-0.1065, 0.064, -0.3642], [-0.1065, DECK, -0.3642], [-0.1065, DECK, -0.4155]);
face([L, FLOOR, -0.4155], [-0.1065, FLOOR, -0.4155], [-0.1065, DECK, -0.4155], [L, DECK, -0.4155]);
face([L, FLOOR, -0.4731], [L, FLOOR, -0.4155], [L, DECK, -0.4155], [L, DECK, -0.4731]);
face([R, FLOOR, -0.4731], [L, FLOOR, -0.4731], [L, SILL, -0.4731], [R, SILL, -0.4731]);
// the overhang at the stern: sides, edge and underside
face([L, SILL, -0.5], [L, SILL, -0.4731], [L, DECK, -0.4731], [L, DECK, -0.5]);
face([R, SILL, -0.4731], [R, SILL, -0.5], [R, DECK, -0.5], [R, DECK, -0.4731]);
face([R, SILL, -0.5], [L, SILL, -0.5], [L, DECK, -0.5], [R, DECK, -0.5]);
face([L, SILL, -0.5], [R, SILL, -0.5], [R, SILL, -0.4731], [L, SILL, -0.4731]);
// the bow, from the end of the deck down to its lip
face([-0.0498, 0.0777, 0.4795], [0.0415, 0.0777, 0.4795], [0.0484, DECK, 0.4355], [-0.0572, DECK, 0.4355]);

const f32 = (a) => { const b = Buffer.alloc(a.length * 4); a.forEach((x, k) => b.writeFloatLE(x, k * 4)); return b; };
const parts = [f32(P), f32(N), Buffer.from(Uint32Array.from(kept).buffer)], count = P.length / 3;
let offset = 0;
[prim.attributes.POSITION, prim.attributes.NORMAL, prim.indices].forEach((a, k) => {
  const acc = json.accessors[a]; Object.assign(json.bufferViews[acc.bufferView], { byteOffset: offset, byteLength: parts[k].length }); acc.byteOffset = 0; offset += parts[k].length;
  acc.count = k === 2 ? kept.length : count;
  if (k === 0) { acc.min = [0, 1, 2].map((c) => Math.min(...P.filter((_, q) => q % 3 === c))); acc.max = [0, 1, 2].map((c) => Math.max(...P.filter((_, q) => q % 3 === c))); }
  if (k === 2) { acc.min = [0]; acc.max = [count - 1]; }
});
json.buffers[0].byteLength = offset;
let text = Buffer.from(JSON.stringify(json)); text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 32)]);
const head = Buffer.alloc(20), mid = Buffer.alloc(8);
head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + text.length + offset, 8); head.writeUInt32LE(text.length, 12); head.write('JSON', 16);
mid.writeUInt32LE(offset, 0); mid.write('BIN\0', 4);
fs.writeFileSync(to, Buffer.concat([head, text, mid, ...parts]));
console.log(`${gone} faces taken away, ${(kept.length - (I.length - gone * 3)) / 3} added → ${to}`);
