// Some sculpted models came with parts of their skin missing. This closes the gaps and writes the models the game loads;
// the originals stay as they are:
//   node scripts/mend-models.mjs
// Thin sheets that are only seen from one side (flags, rails) need nothing here: the game draws both sides (look.ts).
import fs from 'node:fs';

const SRC = 'assets-src/tripo/', OUT = 'public/assets/';

/** A model read from its file. `face` adds a flat face, corners counter-clockwise as seen from the side it faces. */
function open(name) {
  const file = fs.readFileSync(SRC + name + '.glb'), jsonLength = file.readUInt32LE(12), json = JSON.parse(file.subarray(20, 20 + jsonLength)), bin = file.subarray(28 + jsonLength);
  const prim = json.meshes[0].primitives[0], ia = json.accessors[prim.indices], io = json.bufferViews[ia.bufferView].byteOffset ?? 0;
  const floats = (i) => { const a = json.accessors[i], at = (json.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0); return Array.from({ length: a.count * 3 }, (_, k) => bin.readFloatLE(at + k * 4)); };
  if (ia.componentType !== 5125) throw new Error('expected 32-bit indices');
  const P = floats(prim.attributes.POSITION), N = floats(prim.attributes.NORMAL), I = Array.from({ length: ia.count }, (_, k) => bin.readUInt32LE(io + k * 4)), had = I.length;
  const corner = (p, n) => { P.push(...p); N.push(...n); return P.length / 3 - 1; };
  const face = (...c) => {
    const [a, b, d] = c, e = b.map((x, k) => x - a[k]), f = d.map((x, k) => x - a[k]), m = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...m);
    const at = c.map((p) => corner(p, m.map((x) => x / l)));
    for (let k = 2; k < at.length; k++) I.push(at[0], at[k - 1], at[k]);
  };
  const save = (path) => {
    const f32 = (a) => { const b = Buffer.alloc(a.length * 4); a.forEach((x, k) => b.writeFloatLE(x, k * 4)); return b; };
    const parts = [f32(P), f32(N), Buffer.from(Uint32Array.from(I).buffer)], count = P.length / 3; let offset = 0;
    [prim.attributes.POSITION, prim.attributes.NORMAL, prim.indices].forEach((a, k) => {
      const acc = json.accessors[a]; Object.assign(json.bufferViews[acc.bufferView], { byteOffset: offset, byteLength: parts[k].length }); acc.byteOffset = 0; offset += parts[k].length;
      acc.count = k === 2 ? I.length : count;
      if (k === 0) { acc.min = [0, 1, 2].map((c) => Math.min(...P.filter((_, q) => q % 3 === c))); acc.max = [0, 1, 2].map((c) => Math.max(...P.filter((_, q) => q % 3 === c))); }
      if (k === 2) { acc.min = [0]; acc.max = [count - 1]; }
    });
    json.buffers[0].byteLength = offset;
    let text = Buffer.from(JSON.stringify(json)); text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 32)]);
    const head = Buffer.alloc(20), mid = Buffer.alloc(8);
    head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + text.length + offset, 8); head.writeUInt32LE(text.length, 12); head.write('JSON', 16);
    mid.writeUInt32LE(offset, 0); mid.write('BIN\0', 4);
    fs.writeFileSync(OUT + path, Buffer.concat([head, text, mid, ...parts]));
    console.log(`${name}: ${had / 3} faces, now ${I.length / 3}`);
  };
  return { P, N, I, at: (i) => P.slice(i * 3, i * 3 + 3), corner, face, save };
}

/** The carrier: two gaps in her flight deck (across the stern, and behind the lip of the bow), an after deck a step too
 *  low and a few pieces hanging in the air. The bow is at +z, the deck lies at y = 0.0806, she is one unit long. */
function carrier() {
  const m = open('carrier'), { P, N, at, face } = m, I = [...m.I], DECK = 0.0806;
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
  const kept = [];
  for (let t = 0; t < I.length; t += 3) {
    const tri = [I[t], I[t + 1], I[t + 2]], b = box.get(find(id[tri[0]]));
    const sunk = tri.every((i) => Math.abs(P[i * 3 + 1] - 0.0762) < 3e-4 && P[i * 3 + 2] < -0.385 && N[i * 3 + 1] > 0.9);   // the after deck, a step too low
    const bar = tri.every((i) => P[i * 3 + 1] > 0.0808 && P[i * 3 + 1] < 0.084 && Math.abs(P[i * 3 + 2] + 0.4712) < 0.0012);   // lies across the landing deck
    if (sunk || bar || STRAY.some((s) => near(b, s))) continue;
    kept.push(...tri);
  }
  // bulkheads of the hangar end just below the new deck
  for (let i = 0; i < P.length / 3; i++) { const [x, y, z] = at(i); if (y > 0.0795 && ((z < -0.366 && x > -0.089 && x < 0.0795 && y < 0.084) || (z > -0.4685 && z < -0.42 && x > -0.0905 && x < 0.0805 && y < 0.082))) P[i * 3 + 1] = 0.079; }
  m.I.length = 0; m.I.push(...kept);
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
  m.save('units/carrier/lod0.glb');
}

/** Rings of `n` corners round the line from `o` along `d`: [how far along, radius]. Both ends are closed. */
function tube(m, o, d, rings, n) {
  const side = Math.abs(d[0]) > 0.5 ? [0, 1, 0] : [1, 0, 0], v = [d[1] * side[2] - d[2] * side[1], d[2] * side[0] - d[0] * side[2], d[0] * side[1] - d[1] * side[0]];
  const dir = (k) => { const a = (k / n) * 2 * Math.PI; return side.map((x, c) => x * Math.cos(a) + v[c] * Math.sin(a)); };
  const rows = rings.map(([s, r]) => Array.from({ length: n + 1 }, (_, k) => m.corner(dir(k).map((x, c) => o[c] + d[c] * s + x * r), dir(k))));
  for (let j = 1; j < rows.length; j++) for (let k = 0; k < n; k++) m.I.push(rows[j - 1][k], rows[j - 1][k + 1], rows[j][k + 1], rows[j - 1][k], rows[j][k + 1], rows[j][k]);
  for (const end of [0, rings.length - 1]) { const [s, r] = rings[end], c = Array.from({ length: n }, (_, k) => dir(k).map((x, q) => o[q] + d[q] * s + x * r)); m.face(...(end ? c : c.reverse())); }
}

/** The missile on its launcher: most of its upper side and patches below were missing. A whole tube goes just inside
 *  what there is of its skin, along its own line. */
function missile() {
  const m = open('mrbm_launcher'), a = (25.9 * Math.PI) / 180;
  tube(m, [-0.0015, 0.4417, -0.0209], [0, Math.sin(a), Math.cos(a)], Array.from({ length: 15 }, (_, k) => [-0.43 + k * 0.045, 0.0668]), 28);
  m.save('structures/mrbm_launcher/model.glb');
}

/** The older anti-aircraft launcher: half the lid of its canisters lay inside out, and there were gaps in
 *  their flanks. */
function launcher() {
  const m = open('sam'), a = (-38.4 * Math.PI) / 180, w = (s, h, z) => [Math.cos(a) * s - Math.sin(a) * h, Math.sin(a) * s + Math.cos(a) * h, z];
  // the inside-out half goes: the new box brings its own lid
  const across = (i) => { const [x, y] = m.at(i); return -Math.sin(a) * x + Math.cos(a) * y; }, good = [];
  for (let t = 0; t < m.I.length; t += 3) {
    const tri = [m.I[t], m.I[t + 1], m.I[t + 2]], [p, q, r] = tri.map(m.at), e = q.map((x, k) => x - p[k]), f = r.map((x, k) => x - p[k]);
    const up = (e[1] * f[2] - e[2] * f[1]) * -Math.sin(a) + (e[2] * f[0] - e[0] * f[2]) * Math.cos(a);
    if (up < -1e-5 && tri.every((i) => across(i) > 0.563 && across(i) < 0.581)) continue;
    good.push(...tri);
  }
  m.I.length = 0; m.I.push(...good);
  // small squares, so that each takes its own shade and paint
  const box = (s0, s1, h0, h1, z1) => {
    const ns = 10, nz = 4, S = (i) => s0 + ((s1 - s0) * i) / ns, Z = (j) => -z1 + (2 * z1 * j) / nz;
    for (let i = 0; i < ns; i++) {
      for (let j = 0; j < nz; j++) { m.face(w(S(i), h1, Z(j + 1)), w(S(i + 1), h1, Z(j + 1)), w(S(i + 1), h1, Z(j)), w(S(i), h1, Z(j))); m.face(w(S(i), h0, Z(j)), w(S(i + 1), h0, Z(j)), w(S(i + 1), h0, Z(j + 1)), w(S(i), h0, Z(j + 1))); }
      m.face(w(S(i), h0, z1), w(S(i + 1), h0, z1), w(S(i + 1), h1, z1), w(S(i), h1, z1)); m.face(w(S(i + 1), h0, -z1), w(S(i), h0, -z1), w(S(i), h1, -z1), w(S(i + 1), h1, -z1));
    }
    m.face(w(s1, h0, z1), w(s1, h0, -z1), w(s1, h1, -z1), w(s1, h1, z1)); m.face(w(s0, h0, -z1), w(s0, h0, z1), w(s0, h1, z1), w(s0, h1, -z1));
  };
  box(-0.405, 0.172, 0.512, 0.5685, 0.1045); box(-0.405, 0.172, 0.42, 0.495, 0.1045);
  m.save('units/sam/lod0.glb');
}

/** The museum: both wings were open at the back. They get the front's own cornice, turned round, on a wall. */
function museum() {
  const m = open('museum'), all = m.I.length, twin = new Map();
  const back = (i) => { if (!twin.has(i)) { const [x, y, z] = m.at(i), n = m.N.slice(i * 3, i * 3 + 3); twin.set(i, m.corner([x, y, -0.148 - z], [n[0], n[1], -n[2]])); } return twin.get(i); };
  for (let t = 0; t < all; t += 3) {
    const tri = [m.I[t], m.I[t + 1], m.I[t + 2]];
    if (tri.every((i) => { const [x, y, z] = m.at(i); return Math.abs(x) > 0.15 && Math.abs(x) < 0.395 && y < 0.25 && y > 0.07 && z > 0.05 && z < 0.1; })) m.I.push(back(tri[0]), back(tri[2]), back(tri[1]));
  }
  for (const s of [-1, 1]) { const [a, b] = s < 0 ? [-0.387, -0.16] : [0.16, 0.387]; m.face([b, 0, -0.213], [a, 0, -0.213], [a, 0.243, -0.213], [b, 0.243, -0.213]); }
  m.save('structures/museum/model.glb');
}

/** The satellite: between its body and the big dish its instruments hung in the air, round a part that was not there. */
function satellite() {
  const m = open('satellite');
  tube(m, [0.0008, 0.135, 0], [0, 0, 1], [[0.045, 0.074], [0.07, 0.071], [0.1, 0.07], [0.13, 0.069], [0.155, 0.067], [0.17, 0.04], [0.195, 0.022]], 16);
  m.save('structures/satellite/model.glb');
}

carrier(); missile(); launcher(); museum(); satellite();
