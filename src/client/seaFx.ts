// The weapons of ships as they are seen: missiles out of their cells and low over the water, interceptors going up to
// meet them, torpedoes on their way, depth charges, rockets and mines. Everything moves with the clock of the round, so
// that it speeds up and stops along with the ships.
import * as THREE from 'three';
import type { WEvent } from '../shared/wego/sim';
import type { fieldFx } from './fieldFx';
import { missile, type Shape } from './globe/missiles';
import { PALE, SPRAY, type Vapour } from './globe/vapour';

type V = THREE.Vector3;
interface Fly { o: THREE.Object3D; flame: THREE.Sprite; t0: number; t1: number; at: (k: number, out: V) => V; last: number; smoky: number; end?: (at: V) => void; ends?: number; was: V; begun: boolean; begin?: () => void }
interface Swim { key: string; t0: number; t1: number; a: V; b: () => V | null }
export interface SeaStage {
  fxG: THREE.Group; fx: ReturnType<typeof fieldFx>; vapour: Vapour;
  /** Where a unit is now; `along` the hull in lengths of the ship, `up` in world units. */
  deck: (id: string | undefined, along?: number, up?: number) => V | null;
  colour: (id?: string) => string; type: (id?: string) => string | undefined;
  /** The surface there: water or ground. */
  floor: (x: number, z: number) => number;
  events: () => WEvent[];
  /** Something small runs just under the water and leaves its track. */
  track: (key: string, x: number, z: number) => void;
  spot: (x: number, y: number) => V;
}
const UP = new THREE.Vector3(0, 1, 0), AHEAD = new THREE.Vector3(1, 0, 0);
const CELLS: Record<string, number[]> = { cruiser: [0.236, -0.268], destroyer: [0.25, -0.305], battleship: [0.06, -0.12], submarine: [0.18, 0.24], carrier: [-0.42, 0.44], transport: [-0.3] };

let round: { ball: THREE.BufferGeometry; can: THREE.BufferGeometry; iron: THREE.MeshStandardMaterial } | null = null;
const shapes = () => round ??= { ball: horned(), can: new THREE.CylinderGeometry(0.011, 0.011, 0.03, 10), iron: new THREE.MeshStandardMaterial({ color: 0x24282b, roughness: 0.55, metalness: 0.7 }) };
/** A moored mine: an iron ball with its horns, in one piece. */
function horned() {
  const ball = new THREE.IcosahedronGeometry(0.03, 2).toNonIndexed(), parts = [ball], q = new THREE.Quaternion();
  for (const d of [[0, 1, 0], [1, 0.45, 0], [-1, 0.45, 0], [0, 0.45, 1], [0, 0.45, -1], [0.7, -0.3, 0.7], [-0.7, -0.3, -0.7]]) {
    const v = new THREE.Vector3(...(d as [number, number, number])).normalize(), h = new THREE.CylinderGeometry(0.0035, 0.0045, 0.016, 6).toNonIndexed();
    parts.push(h.applyQuaternion(q.setFromUnitVectors(UP, v)).translate(v.x * 0.034, v.y * 0.034, v.z * 0.034) as THREE.BufferGeometry & typeof ball);
  }
  const g = new THREE.BufferGeometry();
  for (const n of ['position', 'normal'] as const) g.setAttribute(n, new THREE.Float32BufferAttribute(parts.flatMap((p) => [...(p.getAttribute(n).array as Float32Array)]), 3));
  parts.forEach((p) => p.dispose());
  return g;
}

export function seaFx(s: SeaStage) {
  let flies: Fly[] = [], swims: Swim[] = [], later: { t: number; run: () => void }[] = [];
  const { fxG, fx, vapour } = s, tmp = new THREE.Vector3(), dir = new THREE.Vector3();
  const drop = (f: Fly) => { fxG.remove(f.o); f.flame.material.dispose(); };
  const send = (shape: Shape, col: string, size: number, f: Omit<Fly, 'o' | 'flame' | 'last' | 'was' | 'begun'>) => {
    const o = new THREE.Group(), flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: fx.glow, color: 0xffb060, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    flame.position.x = -0.6; flame.scale.setScalar(0.7); o.add(missile(shape, col), flame); o.scale.setScalar(size); o.visible = false; fxG.add(o);
    const made: Fly = { ...f, o, flame, last: 0, was: f.at(0, new THREE.Vector3()), begun: false }; flies.push(made); return made;
  };
  const splash = (p: V, size: number, fine = 1) => vapour.fountain(p, UP, size, fine);
  const flat = (p: V) => new THREE.Vector3(p.x, s.floor(p.x, p.z), p.z);
  /** Up out of its cell, over, and low along the surface to where the target is by then. */
  const way = (from: V, to: () => V, side: number, low: number, climb: number) => {
    const last = to().clone(), b = new THREE.Vector3();
    return (k: number, out: V) => {
      const now = to(); last.copy(now); dir.subVectors(last, from).setY(0); const l = Math.max(0.001, dir.length()); dir.divideScalar(l);
      const over = Math.min(0.45, l * 0.25), p = 0.3;
      if (k < p) { const u = k / p, v = 1 - u; b.copy(from).addScaledVector(dir, over).setY(from.y + climb * 0.45); return out.copy(from).multiplyScalar(v * v).addScaledVector(tmp.copy(from).addScaledVector(UP, climb), 2 * u * v).addScaledVector(b, u * u); }
      const u = (k - p) / (1 - p), x = from.x + dir.x * (over + (l - over) * u) - dir.z * side * Math.sin(Math.PI * u), z = from.z + dir.z * (over + (l - over) * u) + dir.x * side * Math.sin(Math.PI * u);
      const down = Math.min(1, u * 3.2), h = s.floor(x, z) + low;
      return out.set(x, h + (from.y + climb * 0.45 - h) * (1 - down) * (1 - down) * (u > 0.97 ? 0 : 1) + (u > 0.9 ? (last.y - h) * (u - 0.9) * 10 : 0), z);
    };
  };

  const launch = (e: WEvent) => {
    const n = e.n ?? 1, kind = s.type(e.a) ?? 'cruiser', cells = CELLS[kind] ?? [0], col = s.colour(e.a), cruise = e.w === 'cruise', from0 = s.deck(e.a, 0, 0.05); if (!from0) return;
    const goal = s.spot(e.x!, e.y!), to = () => s.deck(e.b, 0, 0.04) ?? goal, stops = s.events().filter((x) => x.k === 'stop' && x.i === e.i), pack: Fly[] = [];
    for (let i = 0; i < n; i++) {
      const from = s.deck(e.a, cells[i % cells.length] + (i >> 1) * 0.02, kind === 'submarine' ? 0 : 0.045)!, delay = i * (n > 3 ? 0.14 : 0.3);
      pack.push(send(cruise ? 'cruise' : 'skimmer', col, cruise ? 0.16 : 0.13, {
        t0: e.s + delay, t1: e.until! + Math.min(0.5, i * 0.12), smoky: 0.34, at: way(from, to, (i - (n - 1) / 2) * 0.16, cruise ? 0.12 : 0.045, kind === 'submarine' ? 0.5 : 0.62),
        begin: () => { if (kind === 'submarine') splash(flat(from), 0.13); else { fx.puff(from, 0xffc890, 0.22, 0.4, 1.2); vapour.muzzle(from, UP, UP, 0.16); for (let q = 0; q < 3; q++) vapour.smoke(from, UP, 0.16, PALE, 2.2, 0.55); } },
      }));
    }
    // what will be stopped, and by whom
    let k = 0;
    stops.forEach((x, j) => {
      const m = pack[Math.min(k, pack.length - 1)], meet = Math.min(x.s + 0.15 + (j % 4) * 0.18, e.until! - 0.15), good = !!x.n; if (!m) return;
      const at = () => m.at(Math.min(0.99, (meet - m.t0) / (m.t1 - m.t0)), new THREE.Vector3());
      if (good) { k++; m.ends = meet; m.end = (p) => { vapour.burst(p, UP, 0.13, 0.6); fx.puff(p, 0xff9a4c, 0.3, 0.45, 1); }; }
      if (x.w === 'ciws' || x.w === 'aaa') { for (let q = 0; q < 5; q++) later.push({ t: meet - 0.75 + q * 0.15, run: () => { const a = s.deck(x.a, q % 2 ? 0.12 : -0.12, 0.09), b = at(); if (a) fx.tracer(a, b.add(tmp.set((Math.random() - 0.5) * 0.06, (Math.random() - 0.5) * 0.05, (Math.random() - 0.5) * 0.06)), 0xffe08a); } }); return; }
      const cell = CELLS[s.type(x.a) ?? ''] ?? [0], a = s.deck(x.a, cell[j % cell.length], 0.05); if (!a) return;
      const b = at(), gap = a.distanceTo(b), off = good ? new THREE.Vector3() : new THREE.Vector3((j % 2 ? 1 : -1) * 0.12, 0.08, 0.1);
      const top = a.clone().lerp(b, 0.35).setY(Math.max(a.y, b.y) + 0.3 + gap * 0.12);
      send('guard', s.colour(x.a), 0.12, { t0: Math.max(e.s + 0.6, meet - 2 - Math.min(1.5, gap * 0.15)), t1: meet, smoky: 1, at: (q, out) => { const v = 1 - q; return out.copy(a).multiplyScalar(v * v).addScaledVector(top, 2 * q * v).addScaledVector(tmp.copy(b).add(off), q * q); },
        begin: () => { fx.puff(a, 0xffd9a0, 0.18, 0.35, 1); vapour.smoke(a, UP, 0.14, PALE, 1.8, 0.5); }, end: (p) => { if (!good) vapour.burst(p, UP, 0.07, 0.35); } });
    });
  };
  /** A torpedo, depth charges, or a rocket that carries a torpedo to the submarine. True if the shot was one of them. */
  const shot = (e: WEvent) => {
    if (e.w !== 'torp' && e.w !== 'dc' && e.w !== 'asroc') return false;
    const a = s.deck(e.a, e.w === 'torp' ? 0.4 : 0, 0.05), b0 = s.deck(e.b, 0, 0); if (!a || !b0) return true;
    const until = e.until ?? e.s + 2, to = () => s.deck(e.b, 0, 0) ?? b0;
    if (e.w === 'torp') { splash(flat(a), 0.05, 0.5); swims.push({ key: `t${e.a}${e.s}`, t0: e.s, t1: until, a: flat(a), b: to }); return true; }
    if (e.w === 'asroc') {
      send('guard', s.colour(e.a), 0.13, { t0: e.s, t1: until - 0.8, smoky: 0.5, at: (k, out) => { const b = to(); return out.lerpVectors(a, tmp.copy(b), k).addScaledVector(UP, Math.sin(Math.PI * k) * (0.35 + a.distanceTo(b) * 0.12)); },
        begin: () => { fx.puff(a, 0xffc890, 0.2, 0.35, 1); vapour.muzzle(a, UP, UP, 0.12); }, end: (p) => splash(flat(p), 0.06, 0.6) });
      later.push({ t: until, run: () => splash(flat(to()), 0.17) }); return true;
    }
    const g = shapes();
    for (let i = 0; i < 4; i++) {
      const o = new THREE.Mesh(g.can, g.iron), off = new THREE.Vector3(Math.cos(i * 1.7) * 0.1, 0, Math.sin(i * 1.7) * 0.1), t0 = e.s + i * 0.1; o.visible = false; fxG.add(o);
      later.push({ t: t0, run: () => { const b = to().clone().add(off), from = s.deck(e.a, -0.35, 0.05) ?? a; o.visible = true; fx.puff(from, 0xffd9a0, 0.09, 0.2, 1); fx.add({ o, ttl: 0.4, life: 0.4, tick: (k) => { const u = 1 - k; o.position.lerpVectors(from, b, u).addScaledVector(UP, Math.sin(Math.PI * u) * 0.28); o.rotation.set(u * 9, 0, u * 6); }, end: () => splash(flat(b), 0.035, 0.4) }); } });
      later.push({ t: until - 0.1 + i * 0.2, run: () => splash(flat(to()).add(off), 0.13, 0.8) });
    }
    return true;
  };
  const lay = (e: WEvent) => {
    const a = s.deck(e.a, -0.45, 0.03), b = s.spot(e.x!, e.y!); if (!a) return; const g = shapes();
    for (let i = 0; i < 5; i++) {
      const o = new THREE.Mesh(g.ball, g.iron), to = b.clone().add(new THREE.Vector3(Math.cos(i * 2.4) * 0.12 * Math.sqrt(i), 0, Math.sin(i * 2.4) * 0.12 * Math.sqrt(i))); o.visible = false; fxG.add(o);
      later.push({ t: e.s + i * 0.3, run: () => { o.visible = true; fx.add({ o, ttl: 0.7, life: 0.7, tick: (k) => { const u = 1 - k; o.position.lerpVectors(a, to, u).addScaledVector(UP, Math.sin(Math.PI * u) * 0.2); }, end: () => splash(flat(to), 0.05, 0.5) }); } });
    }
  };
  return {
    launch, shot, lay, splash,
    mine: () => { const g = shapes(), m = new THREE.Mesh(g.ball, g.iron); m.castShadow = true; return m; },
    /** Moves everything to step `t` of the round. */
    update(t: number) {
      if (later.length) { const due = later.filter((x) => x.t <= t); if (due.length) { later = later.filter((x) => x.t > t); due.forEach((x) => x.run()); } }
      flies = flies.filter((f) => {
        if (t < f.t0) return true;
        if (!f.begun) { f.begun = true; f.o.visible = true; f.begin?.(); }
        const last = f.ends ?? f.t1, k = Math.min(1, (Math.min(t, last) - f.t0) / (f.t1 - f.t0)), p = f.at(k, new THREE.Vector3());
        dir.subVectors(p, f.was); if (dir.lengthSq() > 1e-9) f.o.quaternion.setFromUnitVectors(AHEAD, dir.normalize());
        f.o.position.copy(p); f.flame.scale.setScalar(0.4 + Math.random() * 0.25);
        // a thick trail on the way up, a thin haze behind it once it cruises
        for (; k - f.last > 0.03; f.last += 0.03) { const boost = f.last < f.smoky; vapour.smoke(f.at(f.last, new THREE.Vector3()), UP, boost ? 0.078 : 0.042, PALE, boost ? 1.6 : 0.6, boost ? 0.55 : 0.25); }
        f.was.copy(p);
        if (t < last) return true;
        f.end?.(p); drop(f); return false;
      });
      swims = swims.filter((q) => { const b = q.b(); if (!b) return false; const k = Math.min(1, (t - q.t0) / (q.t1 - q.t0)); tmp.lerpVectors(q.a, b, k); s.track(q.key, tmp.x, tmp.z); if (Math.random() < 0.25) vapour.smoke(flat(tmp), UP, 0.03, SPRAY, 0.6, 0.35); return k < 1; });
    },
    clear() { flies.forEach(drop); flies = []; swims = []; later = []; },
  };
}
