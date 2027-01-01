// The hall itself, in metres: a stage one metre high at z < 0 behind a gilded frame, rising rows of seats before it, two tiers of balconies
// on either side under high windows, a coffered ceiling with its lamps. Light comes only from what is to be seen as a lamp (scene.ts).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { chance } from './rig';

export const STAGE = 1, LECTERN = -1.5, WIDE = 10.2, HIGH = 11.5, OPEN = 6.5, TOP = 8.3, BACK = -6.2, END = 23;
/** The rows: how far from the stage, and how high the floor is there. */
export const ROW = (i: number) => 3.1 + i * 1.02, FLOOR = (z: number) => Math.max(0, z - 4.2) * 0.17;
export const TIERS = [4.3, 7.1], DEEP = 2.1;
type Kind = 'wall' | 'wood' | 'gold' | 'dark' | 'lamp' | 'pane' | 'carpet';

/** Cloth in folds, hanging from `top` to `low`. */
function folds(w: number, top: number, low: number, n: number, deep: number, seed: number, tip = 0) {
  const r = chance(seed), g = new THREE.PlaneGeometry(w, top - low, n * 8, 10), p = g.attributes.position, ph = Array.from({ length: 4 }, () => r() * 6.28);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), v = (p.getY(i) + (top - low) / 2) / (top - low), q = (x / w) * n * Math.PI * 2, z = deep * (Math.sin(q + 0.7 * Math.sin(q * 0.23 + ph[0]) + ph[1]) + 0.35 * Math.sin(q * 0.5 + ph[2])) * (0.55 + 0.45 * (1 - v)); p.setXYZ(i, x, low + v * (top - low) - (1 - v) * tip * (1 - Math.abs(x / w) * 2), z); }
  g.computeVertexNormals(); return g;
}
const canvas = (w: number, h: number, f: (c: CanvasRenderingContext2D) => void) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; f(cv.getContext('2d')!); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
/** Boards: lengths of walnut with their grain. */
function boards(seed: number) {
  const r = chance(seed); const t = canvas(512, 512, (c) => {
    for (let i = 0; i < 8; i++) for (let k = -1; k < 2; k++) { const y = k * 256 + (i % 2) * 128 + r() * 40, l = 0.8 + r() * 0.35; c.fillStyle = `rgb(${[122, 84, 52].map((q) => Math.round(q * l)).join()})`; c.fillRect(i * 64, y, 63, 300); for (let j = 0; j < 26; j++) { c.fillStyle = `rgba(${r() < 0.5 ? '30,16,8' : '190,140,92'},${0.05 + r() * 0.09})`; c.fillRect(i * 64 + r() * 62, y, 0.6 + r() * 1.6, 300); } c.fillStyle = 'rgba(15,8,4,.8)'; c.fillRect(i * 64, y, 63, 1.5); }
    c.fillStyle = 'rgba(15,8,4,.7)'; for (let i = 0; i < 8; i++) c.fillRect(i * 64 + 63, 0, 1.2, 512);
  }); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** Air moves cloth: `held` says which edge is fast (the pole of a flag, the rod of a banner); the further from it, the wider two waves swing it. */
function moved<T extends THREE.Material>(m: T, time: { value: number }, held: 'pole' | 'rod', wide: number): T {
  m.onBeforeCompile = (s) => {
    s.uniforms.time = time; const k = held === 'pole' ? 'uv.x' : '(1.0 - uv.y)';
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;').replace('#include <begin_vertex>', `#include <begin_vertex>
      float loose = ${k} * ${k}, ph = modelMatrix[3].x * 1.7; transformed.z += loose * ${wide.toFixed(3)} * (sin(time * 1.5 + ph - ${k} * 4.0 + uv.y * 2.0) + 0.45 * sin(time * 2.7 + ph * 2.0 - ${k} * 9.0)); transformed.x += loose * ${(wide * 0.4).toFixed(3)} * sin(time * 1.1 + ph + uv.y * 3.0);`);
  };
  m.customProgramCacheKey = () => 'moved' + held + wide; return m;
}
/** Light and dirt as cloth has them: paler at the top, darker towards the hem and in patches. */
const wear = (seed: number) => { const r = chance(seed), t = canvas(128, 256, (c) => { const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#fff'); g.addColorStop(0.6, '#e9e6e4'); g.addColorStop(1, '#b4aca8'); c.fillStyle = g; c.fillRect(0, 0, 128, 256); for (let i = 0; i < 60; i++) { const x = r() * 128, y = r() * 256, q = 8 + r() * 34, s = c.createRadialGradient(x, y, 0, x, y, q); const d = r() < 0.6 ? '40,26,20' : '255,250,240'; s.addColorStop(0, `rgba(${d},${0.03 + r() * 0.07})`); s.addColorStop(1, `rgba(${d},0)`); c.fillStyle = s; c.fillRect(x - q, y - q, q * 2, q * 2); } }); t.colorSpace = THREE.SRGBColorSpace; return t; };
export interface Room { group: THREE.Group; /** seconds, for what the air moves */ time: { value: number }; /** the way the beams go: from a lamp on a balcony to the lectern */ lamps: THREE.Vector3[]; /** every small lamp */ bulbs: THREE.Vector3[]; dispose: () => void }

export function room(color: string, world: boolean, seed: number, light: boolean, weave: THREE.Texture): Room {
  const time = { value: 0 }, worn = wear(seed + 31), linen = weave.clone(); linen.repeat.set(46, 90); linen.needsUpdate = true;
  const group = new THREE.Group(), made: { dispose(): void }[] = [], sets = new Map<Kind, THREE.BufferGeometry[]>(), keep = <T extends { dispose(): void }>(x: T) => { made.push(x); return x; };
  const add = (k: Kind, g: THREE.BufferGeometry, x = 0, y = 0, z = 0, ry = 0) => { if (ry) g.rotateY(ry); g.translate(x, y, z); const q = g.index ? g.toNonIndexed() : g; for (const n of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(n)) q.deleteAttribute(n); let s = sets.get(k); if (!s) sets.set(k, (s = [])); s.push(q); };
  const box = (k: Kind, w: number, h: number, d: number, x: number, y: number, z: number) => add(k, new THREE.BoxGeometry(w, h, d), x, y, z);
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, cast = false) => { const o = new THREE.Mesh(keep(g), keep(m)); o.castShadow = cast; o.receiveShadow = true; group.add(o); return o; };
  const lamps = [-1, 1].map((s) => new THREE.Vector3(s * (WIDE - DEEP - 0.25), TIERS[1] - 0.55, 8.2));

  const bulbs: THREE.Vector3[] = [];
  // floor, walls, ceiling
  const floor = new THREE.PlaneGeometry(WIDE * 2, END + 1, 1, 24); floor.rotateX(-Math.PI / 2); floor.translate(0, 0, (END + 1) / 2 - 0.5); { const p = floor.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, FLOOR(p.getZ(i)) - 0.005); floor.computeVertexNormals(); } add('carpet', floor);
  for (const s of [-1, 1]) {
    box('wall', 0.4, HIGH, END, s * (WIDE + 0.2), HIGH / 2, END / 2);
    for (let i = 0; i < 7; i++) { const z = 1.6 + i * 3.3; box('wood', 0.28, HIGH, 0.55, s * (WIDE - 0.1), HIGH / 2, z); box('gold', 0.34, 0.14, 0.68, s * (WIDE - 0.1), HIGH - 0.9, z); if (i < 6) { box('pane', 0.06, 1.55, 1.25, s * (WIDE - 0.02), 9.55, z + 1.65); for (const k of [-0.68, 0, 0.68]) box('dark', 0.09, 1.7, 0.05, s * (WIDE - 0.04), 9.55, z + 1.65 + k); box('dark', 0.09, 0.05, 1.4, s * (WIDE - 0.04), 9.55, z + 1.65); } }
    for (const y of TIERS) {   // a tier: its floor, a curved front with a brass rail, lamps under it
      box('dark', DEEP, 0.22, END - 2.2, s * (WIDE - DEEP / 2), y - 0.5, (END + 2.2) / 2 - 0.4);
      const front = new THREE.CylinderGeometry(0.62, 0.62, END - 2.2, 10, 1, true, 0, Math.PI); front.rotateX(Math.PI / 2); if (s > 0) front.rotateZ(Math.PI / 2); else front.rotateZ(-Math.PI / 2); front.scale(0.32, 0.72, 1); { const p = front.attributes.position, n = front.attributes.normal; for (let i = 0; i < p.count; i++) if (p.getX(i) * s > 0) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)); } } add('wood', front, s * (WIDE - DEEP), y - 0.08, (END + 2.2) / 2 - 0.4);
      box('gold', 0.09, 0.05, END - 2.2, s * (WIDE - DEEP - 0.02), y + 0.4, (END + 2.2) / 2 - 0.4); box('gold', 0.05, 0.035, END - 2.2, s * (WIDE - DEEP - 0.2), y - 0.34, (END + 2.2) / 2 - 0.4);
      for (let i = 0; i < 13; i++) { bulbs.push(new THREE.Vector3(s * (WIDE - DEEP - 0.27), y - 0.06, 2.4 + i * 1.6)); add('lamp', new THREE.SphereGeometry(0.06, 8, 6), s * (WIDE - DEEP - 0.23), y - 0.06, 2.4 + i * 1.6); }
    }
  }
  box('wall', WIDE * 2, HIGH, 0.4, 0, HIGH / 2, END + 0.2);
  box('dark', WIDE * 2 + 0.8, 0.2, END + 8, 0, HIGH + 0.45, END / 2 - 4);
  for (let i = 0; i <= 8; i++) box('wall', 0.34, 0.5, END, -WIDE + (i * WIDE * 2) / 8, HIGH + 0.1, END / 2); for (let i = 0; i <= 8; i++) box('wall', WIDE * 2, 0.5, 0.34, 0, HIGH + 0.1, 0.4 + i * 2.8);
  for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) if ((i + k) % 2 === 0) bulbs.push(new THREE.Vector3(-WIDE + ((i + 0.5) * WIDE * 2) / 8, HIGH + 0.2, 1.8 + k * 2.8)), add('lamp', new THREE.CylinderGeometry(0.13, 0.13, 0.05, 10), -WIDE + ((i + 0.5) * WIDE * 2) / 8, HIGH + 0.3, 1.8 + k * 2.8);

  // the front wall round the opening, its gilded frame, the sides and the back of the stage
  for (const s of [-1, 1]) { box('wall', WIDE - OPEN, HIGH, 0.5, s * (OPEN + (WIDE - OPEN) / 2), HIGH / 2, -0.1); box('wall', 0.3, TOP, -BACK, s * (OPEN + 0.3), TOP / 2, BACK / 2); box('gold', 0.16, TOP - STAGE + 0.2, 0.2, s * (OPEN + 0.02), (TOP + STAGE) / 2, 0.16); box('gold', 0.07, TOP - STAGE + 0.5, 0.14, s * (OPEN + 0.3), (TOP + STAGE) / 2, 0.16); box('gold', 0.1, 4.6, 0.1, s * (OPEN + 1.95) - 0.9, 6.2, 0.18); box('gold', 0.1, 4.6, 0.1, s * (OPEN + 1.95) + 0.9, 6.2, 0.18); for (const y of [3.9, 8.5]) box('gold', 1.9, 0.1, 0.1, s * (OPEN + 1.95), y, 0.18); }
  box('wall', OPEN * 2 + 1, HIGH - TOP, 0.5, 0, TOP + (HIGH - TOP) / 2, -0.1); box('gold', OPEN * 2 + 0.2, 0.16, 0.2, 0, TOP + 0.02, 0.16); box('gold', OPEN * 2 + 0.8, 0.07, 0.14, 0, TOP + 0.28, 0.16);
  box('wood', OPEN * 2 + 3, STAGE - 0.06, 0.2, 0, (STAGE - 0.06) / 2, 0.55); box('gold', OPEN * 2 + 3, 0.035, 0.06, 0, STAGE - 0.07, 0.67); for (let i = 0; i < 15; i++) box('dark', 0.03, STAGE - 0.3, 0.03, -OPEN - 0.7 + i * ((OPEN * 2 + 1.4) / 14), STAGE / 2 - 0.05, 0.655);
  // lectern: a walnut column with brass edges, a sloping desk, papers, two microphones on their necks
  const Z = LECTERN + 0.52, taper = (w0: number, w1: number, h: number, d: number) => { const g = new RoundedBoxGeometry(1, h, d, 2, 0.02), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (p.getY(i) > 0 ? w1 : w0)); g.computeVertexNormals(); return g; };
  add('wood', taper(0.5, 0.62, 1.0, 0.42), 0, STAGE + 0.52, Z); add('wood', new RoundedBoxGeometry(0.6, 0.07, 0.52, 2, 0.02), 0, STAGE + 0.035, Z); { const g = new RoundedBoxGeometry(0.72, 0.045, 0.5, 2, 0.015); g.rotateX(-0.2); add('wood', g, 0, STAGE + 1.065, Z - 0.01); }
  for (const s of [-1, 1]) { const g = new THREE.BoxGeometry(0.014, 0.94, 0.014); g.rotateZ(s * -0.06); add('gold', g, s * 0.268, STAGE + 0.53, Z + 0.212); } box('gold', 0.58, 0.014, 0.014, 0, STAGE + 0.98, Z + 0.212);
  { const g = new THREE.TorusGeometry(0.1, 0.008, 8, 40); add('gold', g, 0, STAGE + 0.66, Z + 0.213); const d = new THREE.CircleGeometry(0.06, 5); d.rotateZ(Math.PI / 2); add('gold', d, 0, STAGE + 0.66, Z + 0.2135); }
  for (const s of [-1, 1]) { const c = new THREE.CatmullRomCurve3([[s * 0.14, 1.09, 0.06], [s * 0.15, 1.2, 0.07], [s * 0.12, 1.29, 0.03], [s * 0.07, 1.315, -0.03]].map(([x, y, z]) => new THREE.Vector3(x, STAGE + y, Z + z))); add('dark', new THREE.TubeGeometry(c, 14, 0.0042, 6)); const h = new THREE.CapsuleGeometry(0.011, 0.03, 4, 10); h.rotateX(1.2); add('dark', h, s * 0.066, STAGE + 1.318, Z - 0.04); }

  // what it is all made of
  const wood = keep(boards(5)), M: Record<Kind, THREE.MeshStandardMaterial> = {
    wall: new THREE.MeshStandardMaterial({ color: 0x6e5a50, roughness: 0.92 }), wood: new THREE.MeshStandardMaterial({ color: 0x8c5c38, roughness: 0.42, metalness: 0 }), gold: new THREE.MeshStandardMaterial({ color: 0xd8a94e, roughness: 0.25, metalness: 0.9 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x14151b, roughness: 0.7 }), lamp: new THREE.MeshStandardMaterial({ color: 0, emissive: 0xffbe78, emissiveIntensity: 2.4 }), pane: new THREE.MeshStandardMaterial({ color: 0x0b1626, emissive: 0x5f86c8, emissiveIntensity: 0.85, roughness: 0.3 }), carpet: new THREE.MeshStandardMaterial({ color: 0x3c1216, roughness: 1 }),
  };
  for (const [k, list] of sets) { const g = mergeGeometries(list)!; list.forEach((x) => x.dispose()); const o = mesh(g, M[k], k === 'wood' && !light); if (k === 'wood') { /* the grain runs by the place, whatever the piece */ const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), az = Math.abs(n.getZ(i)); uv.setXY(i, ax > 0.7 ? p.getZ(i) : p.getX(i), az > 0.5 || ax > 0.7 ? p.getY(i) * 0.4 : p.getZ(i) * 0.4); } M.wood.map = wood; M.wood.color.set(0xb08a68); } if (k === 'lamp' || k === 'pane') o.receiveShadow = false; }
  // the boards of the stage, polished
  const deck = new THREE.PlaneGeometry(OPEN * 2 + 3, -BACK + 0.8); deck.rotateX(-Math.PI / 2); deck.translate(0, STAGE, BACK / 2 + 0.3); { const p = deck.attributes.position, uv = deck.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) * 0.9, p.getZ(i) * 0.3); }
  mesh(deck, new THREE.MeshStandardMaterial({ map: wood, color: 0xd6b894, roughness: 0.24, metalness: 0.05 }));

  // behind: dark velvet in deep folds, or the panelled wall and the seal of the Assembly
  const hue = new THREE.Color(world ? '#2f62a8' : color);
  if (world) {
    const g: THREE.BufferGeometry[] = []; for (let i = 0; i < 19; i++) { const b = new THREE.BoxGeometry(0.62, TOP, 0.08 + (i % 2) * 0.05); b.translate(-OPEN + 0.35 + i * 0.7, TOP / 2, BACK + 0.3); const uv = b.attributes.uv, p = b.attributes.position; for (let k = 0; k < p.count; k++) uv.setXY(k, p.getX(k) * 0.6, p.getY(k) * 0.3); g.push(b); } mesh(mergeGeometries(g)!, new THREE.MeshStandardMaterial({ map: wood, color: 0xb89c7e, roughness: 0.5 })); { const b = mesh(new THREE.PlaneGeometry(OPEN * 2 + 0.6, TOP), new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: 0.8 })); b.position.set(0, TOP / 2, BACK + 0.28); }
    const ring: THREE.BufferGeometry[] = [], y = 5.6, R = 1.35, arc = (rx: number, ry: number) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 40 }, (_, i) => new THREE.Vector3(Math.cos((i / 40) * 6.2832) * rx, y + Math.sin((i / 40) * 6.2832) * ry, BACK + 0.5)), true), 90, 0.032, 6, true);
    ring.push(arc(R, R), arc(R * 0.42, R), arc(0.001, R)); for (const q of [-0.5, 0, 0.5]) { const w = Math.sqrt(1 - q * q) * R * 2, b = new THREE.CylinderGeometry(0.032, 0.032, w, 6); b.rotateZ(Math.PI / 2); b.translate(0, y + q * R, BACK + 0.5); ring.push(b); } mesh(mergeGeometries(ring.map((x) => x.toNonIndexed()))!, new THREE.MeshStandardMaterial({ color: 0xe0b45e, metalness: 0.9, roughness: 0.25 }));
  } else mesh(folds(OPEN * 2 + 0.6, TOP + 0.1, STAGE - 0.02, 30, 0.13, seed + 2), moved(new THREE.MeshPhysicalMaterial({ color: 0x53283a, roughness: 0.92, map: worn, sheen: 0.6, sheenColor: new THREE.Color(0x6e4660), sheenRoughness: 0.8, side: THREE.DoubleSide }), time, 'rod', 0.045)).position.z = BACK + 0.45;
  // banners in the nation's colour; and flags on poles beside the lectern
  const fabric = (k: number) => new THREE.MeshPhysicalMaterial({ color: hue.clone().multiplyScalar(k), roughness: 0.9, map: worn, bumpMap: linen, bumpScale: 0.6, sheen: 0.6, sheenColor: hue.clone().lerp(new THREE.Color(1, 1, 1), 0.25).multiplyScalar(0.5), sheenRoughness: 0.8, side: THREE.DoubleSide });
  const silk = moved(fabric(0.66), time, 'rod', 0.1), flag = moved(fabric(0.72), time, 'pole', 0.05);
  for (const [i, x] of [-5.3, -3.6, 3.6, 5.3].entries()) { const b = mesh(folds(1.25, TOP - 0.15, STAGE + 1.5, 3, 0.11, seed + 20 + i, 0.35), silk, !light); b.position.set(x, 0, BACK + 1.1); }
  const brass = keep(new THREE.MeshStandardMaterial({ color: 0xd8a94e, roughness: 0.25, metalness: 0.9 }));
  for (const s of [-1, 1]) for (const k of [0, 1]) {
    const x = s * (1.3 + k * 0.56), z = LECTERN - 1.1 - k * 0.1, g = new THREE.PlaneGeometry(0.62, 1.55, 40, 24), p = g.attributes.position;   // it hangs down along its pole, gathered
    for (let i = 0; i < p.count; i++) { const u = p.getX(i) / 0.62 + 0.5, v = 0.5 - p.getY(i) / 1.55, a = u * 9.5 + 0.8 * Math.sin(v * 3 + k + s), w = 0.07 + 0.11 * v ** 0.8 * (0.5 + u * 0.5); p.setXYZ(i, s * (0.02 + u * (0.16 + 0.24 * v) + Math.cos(a) * 0.022), -v * 1.55 - u * 0.34 * (1 - v * 0.5), Math.sin(a) * w * 0.62); } g.computeVertexNormals();
    mesh(g, flag, true).position.set(x, STAGE + 2.28, z);
    const rod = mesh(new THREE.CylinderGeometry(0.016, 0.018, 2.42, 10), brass, true); rod.position.set(x, STAGE + 1.21, z); const top = mesh(new THREE.ConeGeometry(0.032, 0.15, 10), brass); top.position.set(x, STAGE + 2.49, z); const foot = mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.06, 20), brass); foot.position.set(x, STAGE + 0.03, z);
  }
  made.push(worn, linen); return { group, time, lamps, bulbs, dispose: () => made.forEach((x) => x.dispose()) };
}
/** One seat: back and cushion in velvet, gathered in its frame. Its middle is where somebody sits; its back is behind them (−z of the sitter). */
export function seat(light: boolean) {
  const b = light ? new THREE.BoxGeometry(0.52, 0.64, 0.1) : new RoundedBoxGeometry(0.53, 0.66, 0.11, 2, 0.05), c = new THREE.BoxGeometry(0.5, 0.12, 0.46); b.rotateX(-0.12); b.translate(0, 0.66, -0.3); c.translate(0, 0.42, -0.04);
  const g = mergeGeometries([b.index ? b.toNonIndexed() : b, c.toNonIndexed()])!; b.dispose(); c.dispose(); return g;
}
