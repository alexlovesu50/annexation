// Procedural low-poly facilities shown on the globe: oil pumpjacks that nod, mine headframes with turning
// wheels, farmland with a windmill, airbases, radars, enrichment plants and bunkers. Built facing +X,
// standing on y=0, about 1 unit across. Moving parts are returned so the scene can animate them.
import * as THREE from 'three';
import { KEPT } from '../revive';

export interface Animated {
  rock: { obj: THREE.Object3D; amp: number; speed: number; ph: number }[];   // rotate.z = sin(t·speed+ph)·amp
  spin: { obj: THREE.Object3D; axis: 'x' | 'y' | 'z'; speed: number }[];
  smoke: THREE.Object3D[];                                                   // emit a puff from here now and then
}
export const emptyAnim = (): Animated => ({ rock: [], spin: [], smoke: [] });

const box = new THREE.BoxGeometry(1, 1, 1);
const cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 14);
const sph = new THREE.SphereGeometry(0.5, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2); // dome
const cone4 = new THREE.ConeGeometry(0.5, 1, 4);
const torus = new THREE.TorusGeometry(0.5, 0.08, 6, 18);
const ring = new THREE.TorusGeometry(0.5, 0.012, 4, 40);
const tower = new THREE.LatheGeometry([0.5, 0.42, 0.33, 0.3, 0.32, 0.38].map((r, i) => new THREE.Vector2(r, i / 5)), 18);

const mat = (color: number, rough = 0.7, metal = 0.2, emissive = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, emissive });
const M = {
  dark: mat(0x2b2f36, 0.6, 0.4), steel: mat(0x8d97a8, 0.4, 0.7), rust: mat(0x8a4b2a, 0.8, 0.3), yellow: mat(0xe0a526, 0.5, 0.4),
  concrete: mat(0xa3a39b, 0.9, 0.05), asphalt: mat(0x30343a, 0.95, 0), white: mat(0xf1f1ea, 0.6, 0), red: mat(0x9e2f25, 0.8, 0),
  roof: mat(0x4a3b33, 0.9, 0), wood: mat(0x9b7a52, 0.9, 0), ore: mat(0x6b5b53, 1, 0), soil: mat(0x5d4128, 1, 0),
  wheat: mat(0xd8b44a, 1, 0), green: mat(0x5f9a2f, 1, 0), green2: mat(0x7fb239, 1, 0), glass: mat(0x9fd8ff, 0.1, 0.3, 0x113344),
};
const owned = new Map<string, THREE.MeshStandardMaterial>();
const ownerMat = (c: string) => { let m = owned.get(c); if (!m) { m = mat(new THREE.Color(c).getHex(), 0.55, 0.3, 0); owned.set(c, m); } return m; };

function p(g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, s: [number, number, number], at: [number, number, number], rot: [number, number, number] = [0, 0, 0]) {
  const mesh = new THREE.Mesh(geo, m);
  mesh.scale.set(...s); mesh.position.set(...at); mesh.rotation.set(...rot);
  g.add(mesh);
  return mesh;
}

/** Nodding-donkey pumpjack: the walking beam rocks while the crank turns. */
export function pumpjack(accent: string, a: Animated, ph = Math.random() * 6) {
  const g = new THREE.Group();
  p(g, box, M.concrete, [1.1, 0.05, 0.36], [0, 0.025, 0]);
  // samson post (A-frame)
  for (const s of [-1, 1]) p(g, box, M.steel, [0.035, 0.62, 0.035], [0.02, 0.33, s * 0.09], [s * 0.22, 0, 0]);
  p(g, box, M.steel, [0.035, 0.6, 0.035], [-0.1, 0.32, 0], [0, 0, -0.25]);
  // walking beam on its pivot, horse head at the well end, tail bearing at the other
  const beam = new THREE.Group(); beam.position.set(0.02, 0.63, 0); g.add(beam);
  p(beam, box, ownerMat(accent), [0.95, 0.07, 0.07], [0, 0, 0]);
  p(beam, box, M.yellow, [0.09, 0.26, 0.1], [0.48, -0.06, 0], [0, 0, 0.15]);
  p(beam, box, M.dark, [0.05, 0.3, 0.03], [-0.42, -0.15, 0.06]);
  p(beam, box, M.dark, [0.05, 0.3, 0.03], [-0.42, -0.15, -0.06]);
  // polished rod + wellhead
  p(g, cyl, M.steel, [0.015, 0.46, 0.015], [0.52, 0.27, 0]);
  p(g, cyl, M.dark, [0.08, 0.09, 0.08], [0.52, 0.07, 0]);
  p(g, box, M.rust, [0.05, 0.05, 0.05], [0.58, 0.07, 0]);
  // gearbox, motor and turning crank with counterweights
  p(g, box, M.dark, [0.16, 0.14, 0.18], [-0.38, 0.12, 0]);
  p(g, box, M.steel, [0.12, 0.09, 0.1], [-0.52, 0.08, 0]);
  const crank = new THREE.Group(); crank.position.set(-0.38, 0.2, 0); g.add(crank);
  for (const s of [-1, 1]) {
    p(crank, box, M.dark, [0.3, 0.05, 0.02], [0, 0, s * 0.11]);
    p(crank, box, M.rust, [0.1, 0.14, 0.03], [-0.12, 0, s * 0.11]);
  }
  a.rock.push({ obj: beam, amp: 0.28, speed: 2.2, ph });
  a.spin.push({ obj: crank, axis: 'z', speed: -2.2 });
  return g;
}

/** Mine: steel headframe with a turning sheave wheel, winding house and an ore heap. */
export function mine(accent: string, a: Animated) {
  const g = new THREE.Group();
  p(g, box, M.soil, [0.75, 0.02, 0.6], [0, 0.01, 0]);
  for (const [x, z] of [[-0.12, -0.12], [0.12, -0.12], [-0.12, 0.12], [0.12, 0.12]]) p(g, box, M.rust, [0.035, 0.85, 0.035], [x * 0.8, 0.42, z * 0.8], [z * 0.15, 0, -x * 0.15]);
  for (const y of [0.25, 0.5]) p(g, box, M.rust, [0.26, 0.025, 0.26], [0, y, 0]);
  p(g, box, M.dark, [0.28, 0.05, 0.28], [0, 0.83, 0]);
  const wheel = new THREE.Group(); wheel.position.set(0, 0.95, 0); g.add(wheel);
  p(wheel, torus, M.steel, [0.22, 0.22, 0.22], [0, 0, 0]);
  p(wheel, box, M.steel, [0.2, 0.015, 0.015], [0, 0, 0]);
  p(wheel, box, M.steel, [0.015, 0.2, 0.015], [0, 0, 0]);
  p(g, box, ownerMat(accent), [0.3, 0.2, 0.26], [-0.36, 0.1, 0.12]);
  p(g, cone4, M.roof, [0.42, 0.12, 0.36], [-0.36, 0.26, 0.12], [0, Math.PI / 4, 0]);
  p(g, cone4, M.ore, [0.4, 0.22, 0.4], [0.33, 0.11, 0.2]);
  p(g, box, M.dark, [0.12, 0.06, 0.08], [0.3, 0.05, -0.22]);
  a.spin.push({ obj: wheel, axis: 'z', speed: 1.6 });
  return g;
}

/** Farmland: striped fields of wheat and green crops, a red barn and a turning windmill. */
export function farm(accent: string, a: Animated) {
  const g = new THREE.Group();
  const fields: [number, number, THREE.Material][] = [[-0.3, -0.25, M.wheat], [0.15, -0.25, M.green], [-0.3, 0.2, M.green2], [0.15, 0.2, M.wheat]];
  for (const [x, z, m] of fields) {
    p(g, box, M.soil, [0.42, 0.02, 0.4], [x, 0.01, z]);
    for (let i = 0; i < 5; i++) p(g, box, m, [0.4, 0.035, 0.05], [x, 0.03, z - 0.16 + i * 0.08]);
  }
  p(g, box, M.red, [0.18, 0.14, 0.14], [0.46, 0.07, -0.05]);
  p(g, cone4, M.roof, [0.2, 0.09, 0.2], [0.46, 0.18, -0.05], [0, Math.PI / 4, 0]);
  p(g, cyl, ownerMat(accent), [0.06, 0.2, 0.06], [0.46, 0.1, 0.12]);
  // windmill
  p(g, cyl, M.white, [0.05, 0.55, 0.05], [0.42, 0.28, 0.32]);
  const rotor = new THREE.Group(); rotor.position.set(0.45, 0.55, 0.32); g.add(rotor);
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.Group(); blade.rotation.x = (i * Math.PI * 2) / 3; rotor.add(blade);
    p(blade, box, M.white, [0.015, 0.26, 0.035], [0, 0.13, 0]);
  }
  a.spin.push({ obj: rotor, axis: 'x', speed: 2.5 });
  return g;
}

/** Airbase: runway with markings, hangar in the owner's colour and a control tower. */
export function airbase(accent: string) {
  const g = new THREE.Group();
  p(g, box, M.asphalt, [1.3, 0.02, 0.22], [0, 0.01, 0]);
  for (let i = -5; i <= 5; i++) p(g, box, M.white, [0.06, 0.025, 0.015], [i * 0.11, 0.012, 0]);
  p(g, box, M.asphalt, [0.5, 0.02, 0.18], [0.1, 0.01, 0.25]);
  const hangar = p(g, cyl, ownerMat(accent), [0.24, 0.3, 0.24], [-0.15, 0.0, 0.3], [0, 0, Math.PI / 2]);
  hangar.scale.set(0.24, 0.3, 0.24);
  p(g, box, M.dark, [0.02, 0.1, 0.18], [0.0, 0.05, 0.3]);
  p(g, box, M.concrete, [0.07, 0.3, 0.07], [0.35, 0.15, 0.32]);
  p(g, box, M.glass, [0.12, 0.07, 0.12], [0.35, 0.33, 0.32]);
  return g;
}

/** Radar station: the dish turns while it emits. */
export function radar(accent: string, emitting: boolean, a: Animated) {
  const g = new THREE.Group();
  p(g, box, M.concrete, [0.3, 0.08, 0.3], [0, 0.04, 0]);
  p(g, cyl, M.steel, [0.05, 0.35, 0.05], [0, 0.25, 0]);
  const head = new THREE.Group(); head.position.set(0, 0.45, 0); g.add(head);
  p(head, box, ownerMat(accent), [0.06, 0.06, 0.06], [0, 0, 0]);
  p(head, sph, M.white, [0.42, 0.12, 0.42], [0.06, 0.05, 0], [0, 0, -Math.PI / 2]);
  if (emitting) a.spin.push({ obj: head, axis: 'y', speed: 1.8 });
  return g;
}

/** Uranium enrichment: cooling tower that steams and a centrifuge hall. */
export function enrichment(accent: string, a: Animated) {
  const g = new THREE.Group();
  p(g, tower, M.concrete, [0.36, 0.55, 0.36], [-0.12, 0, 0]);
  p(g, box, ownerMat(accent), [0.42, 0.14, 0.26], [0.3, 0.07, 0.05]);
  p(g, box, M.yellow, [0.06, 0.06, 0.006], [0.3, 0.08, 0.183]);
  const vent = new THREE.Object3D(); vent.position.set(-0.12, 0.6, 0); g.add(vent);
  a.smoke.push(vent);
  return g;
}

/** Concrete bunker dome. */
export function bunker() {
  const g = new THREE.Group();
  p(g, sph, M.concrete, [0.36, 0.2, 0.36], [0, 0, 0]);
  p(g, box, M.dark, [0.12, 0.025, 0.02], [0.1, 0.07, 0.16]);
  return g;
}

// ---------- cities and power plants ----------
/** Window-grid texture for tower walls: lit windows glow at night (emissive map). */
let windowTex: THREE.CanvasTexture | null = null;
function windows() {
  if (windowTex) return windowTex;
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128;
  const c = cv.getContext('2d', KEPT)!;
  c.fillStyle = '#000'; c.fillRect(0, 0, 64, 128);
  for (let y = 4; y < 124; y += 9) for (let x = 4; x < 60; x += 10) {
    const r = Math.sin(x * 12.9 + y * 78.2) * 43758.5;
    const lit = r - Math.floor(r);
    c.fillStyle = lit > 0.45 ? `rgba(255,${200 + Math.floor(lit * 40)},140,${0.55 + lit * 0.45})` : 'rgba(40,60,90,.6)';
    c.fillRect(x, y, 6, 5);
  }
  windowTex = new THREE.CanvasTexture(cv);
  windowTex.colorSpace = THREE.SRGBColorSpace;
  windowTex.wrapS = windowTex.wrapT = THREE.RepeatWrapping;
  return windowTex;
}
const towerMats: THREE.MeshStandardMaterial[] = [];
function towerMat(i: number) {
  if (!towerMats.length) for (const col of [0xb8c2d0, 0x8f9db3, 0xd6d0c4, 0x6f7f99]) {
    towerMats.push(new THREE.MeshStandardMaterial({ color: col, roughness: 0.55, metalness: 0.35, emissive: 0xffffff, emissiveIntensity: 0.9, emissiveMap: windows() }));
  }
  return towerMats[i % towerMats.length];
}
const rand = (seed: number) => { const r = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return r - Math.floor(r); };

/** A skyline that grows with the number of cities: more towers, and taller ones in the middle.
 *  The capital gets a domed seat of government in the nation's colour. */
export function city(n: number, color: string, capital: boolean, seed: number) {
  const g = new THREE.Group();
  const own = ownerMat(color);
  const count = Math.min(20, 4 + Math.round(n * 1.9));
  const spread = 0.24 + Math.min(0.26, n * 0.03);
  p(g, ring, own, [spread * 2.6, spread * 2.6, spread * 2.6], [0, 0.01, 0], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < count; i++) {
    // golden-angle spiral: dense centre, sparser edge
    const r = spread * Math.sqrt((i + 0.5) / count), a = i * 2.39996 + seed;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const centre = 1 - r / spread;
    const h = 0.12 + (0.18 + n * 0.035) * (0.35 + centre) * (0.6 + rand(seed + i) * 0.8);
    const w = 0.1 + rand(seed + i * 3) * 0.07;
    const tw = p(g, box, towerMat(i + seed), [w, h, w], [x, h / 2 + 0.02, z]);
    tw.rotation.y = rand(seed + i * 7) * 0.6;
    // roofs in the nation's colour on the taller towers
    if (h > 0.3) p(g, box, own, [w * 0.7, 0.025, w * 0.7], [x, h + 0.032, z]);
  }
  if (capital) {
    p(g, box, M.white, [0.2, 0.09, 0.14], [spread + 0.05, 0.065, 0]);
    p(g, sph, own, [0.13, 0.13, 0.13], [spread + 0.05, 0.11, 0]);
    p(g, cyl, M.steel, [0.01, 0.12, 0.01], [spread + 0.05, 0.22, 0]);
  }
  return g;
}

/** Oil-fired thermal power station: turbine hall and two smoking stacks. */
export function thermalPlant(accent: string, a: Animated) {
  const g = new THREE.Group();
  p(g, box, M.concrete, [0.62, 0.05, 0.46], [0, 0.025, 0]);
  p(g, box, M.dark, [0.4, 0.2, 0.26], [-0.04, 0.15, 0]);
  p(g, box, ownerMat(accent), [0.42, 0.03, 0.28], [-0.04, 0.265, 0]);
  p(g, cyl, M.steel, [0.12, 0.12, 0.12], [0.2, 0.11, 0.13]);   // fuel tank
  for (const z of [-0.08, 0.08]) {
    p(g, cyl, M.concrete, [0.07, 0.62, 0.07], [0.2, 0.31, z]);
    p(g, cyl, M.red, [0.074, 0.05, 0.074], [0.2, 0.57, z]);
    const vent = new THREE.Object3D(); vent.position.set(0.2, 0.64, z); g.add(vent); a.smoke.push(vent);
  }
  return g;
}

/** Nuclear power station: two hyperboloid cooling towers venting steam and a domed reactor. */
export function nuclearPlant(accent: string, a: Animated) {
  const g = new THREE.Group();
  p(g, box, M.concrete, [0.7, 0.04, 0.52], [0, 0.02, 0]);
  for (const z of [-0.15, 0.15]) {
    p(g, tower, M.white, [0.26, 0.48, 0.26], [-0.14, 0.04, z]);
    const vent = new THREE.Object3D(); vent.position.set(-0.14, 0.56, z); g.add(vent); a.smoke.push(vent);
  }
  p(g, cyl, M.white, [0.18, 0.14, 0.18], [0.2, 0.11, 0]);
  p(g, sph, ownerMat(accent), [0.18, 0.16, 0.18], [0.2, 0.18, 0]);
  p(g, box, M.yellow, [0.1, 0.06, 0.12], [0.2, 0.07, 0.15]);
  return g;
}

/** Solar field and a wind turbine (used until the detailed renewables model has loaded). */
export function renewablePlant(accent: string, a: Animated) {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++)
    p(g, box, M.glass, [0.16, 0.012, 0.1], [-0.2 + i * 0.18, 0.05, -0.08 + j * 0.14], [0, 0, 0.35]);
  p(g, cyl, M.white, [0.025, 0.6, 0.025], [0.28, 0.3, 0]);
  const hub = new THREE.Group(); hub.position.set(0.3, 0.6, 0); g.add(hub);
  for (let k = 0; k < 3; k++) p(hub, box, M.white, [0.012, 0.3, 0.035], [0, 0.15, 0], [k * 2.094, 0, 0]);
  hub.children.forEach((b, k) => { b.position.set(0, Math.cos(k * 2.094) * 0.15, Math.sin(k * 2.094) * 0.15); b.rotation.set(k * 2.094, 0, 0); });
  p(g, box, ownerMat(accent), [0.05, 0.03, 0.04], [0.29, 0.6, 0]);
  a.spin.push({ obj: hub, axis: 'x', speed: 2.4 });
  return g;
}

const nose = new THREE.ConeGeometry(0.5, 1, 14);
/** Space launch pad: a concrete pad over a flame trench, a lattice service tower and a rocket on the stand
 *  with bands in the owner's colour. Taller than the other facilities so it stands out on the globe. */
export function launchPad(accent: string, a: Animated) {
  const g = new THREE.Group();
  p(g, cyl, M.concrete, [0.62, 0.05, 0.62], [0, 0.025, 0]);
  p(g, box, M.dark, [0.36, 0.052, 0.1], [0.16, 0.027, 0]);                       // flame trench
  // service tower: four legs with cross-bars and arms reaching the rocket
  const tx = -0.17;
  for (const [dx, dz] of [[-0.05, -0.05], [0.05, -0.05], [-0.05, 0.05], [0.05, 0.05]]) p(g, box, M.red, [0.018, 0.95, 0.018], [tx + dx, 0.5, dz]);
  for (let i = 1; i <= 6; i++) p(g, box, M.red, [0.12, 0.012, 0.12], [tx, i * 0.15, 0]);
  for (const y of [0.45, 0.72]) p(g, box, M.steel, [0.13, 0.015, 0.03], [tx + 0.11, y, 0]);
  // rocket: white body, owner-coloured bands, nose cone
  const r = new THREE.Group(); r.position.set(0.06, 0.05, 0); g.add(r);
  p(r, cyl, M.white, [0.1, 0.72, 0.1], [0, 0.4, 0]);
  for (const y of [0.18, 0.56]) p(r, cyl, ownerMat(accent), [0.104, 0.05, 0.104], [0, y, 0]);
  p(r, nose, M.white, [0.1, 0.18, 0.1], [0, 0.85, 0]);
  for (let i = 0; i < 4; i++) { const f = p(r, box, ownerMat(accent), [0.012, 0.1, 0.06], [0, 0.08, 0]); f.position.x = Math.cos(i * Math.PI / 2) * 0.06; f.position.z = Math.sin(i * Math.PI / 2) * 0.06; f.rotation.y = -i * Math.PI / 2; }
  const vent = new THREE.Object3D(); vent.position.set(0.2, 0.06, 0); g.add(vent);
  a.smoke.push(vent);   // venting propellant now and then
  return g;
}
