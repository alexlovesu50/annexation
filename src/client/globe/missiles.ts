// Missiles in the air: the same service paint, bare steel, hot nozzles and identification lamps as everything else.
// Each lies along +X, one unit long, and is a closed body of revolution with solid fins.
import * as THREE from 'three';
import { tint } from './assets';
import { DARK, OLIVE, Parts, SAND, STEEL, TEAM, type Coat } from './gear';
import { LAMP } from './lamps';

/** Short, theatre and intercontinental range, one against satellites, the interceptor of the air defence, and what ships
 *  fire at ships and at the shore; and the bomb of the bombers. */
export type Shape = 'SRBM' | 'MRBM' | 'ICBM' | 'ASAT' | 'guard' | 'skimmer' | 'cruise' | 'bomb';
const SILVER: Coat = [0xc3c8cb, 0.4, 0.55, 'airframe'], WHITE: Coat = [0xd9dbd6, 0.5, 0.2, 'airframe'], FIRE: Coat = [0x4a3a30, LAMP.fire, 1.6, 'paint'], MARK: Coat = [0x333333, LAMP.team, 1.5, 'paint'];
const TURN = -Math.PI / 2, ROUND = 20;

function build(shape: Shape) {
  const k = new Parts();
  /** A ring of skin between points [x, radius], rear to front. */
  const skin = (coat: Coat | null, ...line: [number, number][]) => { k.add(coat, new THREE.LatheGeometry(line.map(([x, r]) => new THREE.Vector2(r, x)), ROUND), [0, 0, 0], [0, 0, TURN]); };
  const tube = (coat: Coat | null, a: number, b: number, r: number, r2 = r) => skin(coat, [a, r], [b, r2]);
  const lid = (coat: Coat, x: number, r: number) => k.add(coat, new THREE.CylinderGeometry(r, r, 0.004, ROUND), [x, 0, 0], [0, 0, TURN]);
  const collar = (coat: Coat | null, x: number, w: number, r: number) => k.add(coat, new THREE.CylinderGeometry(r, r, w, ROUND), [x, 0, 0], [0, 0, TURN]);
  /** A nose from radius `r` at `a` to its tip at `b`, the last bit bare. */
  const nose = (coat: Coat, a: number, b: number, r: number, tip: Coat) => {
    const at = (t: number): [number, number] => [a + (b - a) * t, Math.max(0, r * Math.pow(1 - t * t, 0.72))], cut = 0.8, run = (p: number, q: number, n: number) => Array.from({ length: n + 1 }, (_, i) => at(p + ((q - p) * i) / n));
    skin(coat, ...run(0, cut, 9)); skin(tip, ...run(cut, 1, 5));
  };
  /** Swept fins as solid plates: root from `a` to `b`, standing out from `r` to `out`. */
  const fins = (coat: Coat | null, a: number, b: number, r: number, out: number, sweep: number, tip: number, turn = 0) => {
    const s = new THREE.Shape([new THREE.Vector2(a, r * 0.9), new THREE.Vector2(b, r * 0.9), new THREE.Vector2(a - sweep + tip, out), new THREE.Vector2(a - sweep, out)]);
    for (let i = 0; i < 4; i++) k.add(coat, new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: false }).translate(0, 0, -0.004).applyMatrix4(new THREE.Matrix4().makeRotationX(turn + (i * Math.PI) / 2)));
  };
  /** The covered cable along the body. */
  const duct = (a: number, b: number, r: number) => { for (const s of [-1, 1]) k.box(STEEL, b - a, 0.012, 0.016, (a + b) / 2, s * r, 0); };
  const nozzle = (x: number, r: number) => { lid(DARK, x, r); skin(STEEL, [x - 0.05, r * 0.72], [x, r * 0.42]); lid(FIRE, x - 0.047, r * 0.64); };
  const marks = (x: number, w: number, r: number) => { collar(TEAM, x, w, r * 1.03); for (const s of [-1, 1]) collar(MARK, x + s * (w / 2 + 0.012), 0.013, r * 1.05); };

  if (shape === 'bomb') {
    const r = 0.115;
    lid(DARK, -0.42, 0.05); skin(OLIVE, [-0.42, 0.05], [-0.2, 0.095], [-0.02, r], [0.2, r]); collar(SAND, 0.17, 0.03, r * 1.02); collar(DARK, -0.1, 0.012, r * 1.02);
    nose(OLIVE, 0.2, 0.5, r, DARK); fins(OLIVE, -0.5, -0.28, 0.05, 0.17, 0, 0.13, Math.PI / 4); collar(OLIVE, -0.44, 0.05, 0.052);
    return k.mesh();
  }
  if (shape === 'guard') {
    const r = 0.046;
    nozzle(-0.45, r); tube(WHITE, -0.45, 0.24, r); collar(DARK, -0.2, 0.012, r * 1.05); collar(DARK, 0.24, 0.012, r * 1.05); marks(0.1, 0.06, r);
    nose(SAND, 0.24, 0.5, r, DARK); fins(STEEL, -0.44, -0.33, r, 0.135, 0.03, 0.07); fins(STEEL, -0.18, 0.02, r, 0.075, -0.05, 0.12, Math.PI / 4);
    return k.mesh();
  }
  if (shape === 'skimmer' || shape === 'cruise') {
    // a turbojet body on short wings, its air intake under the belly
    const far = shape === 'cruise', r = far ? 0.05 : 0.062;
    nozzle(-0.45, r); tube(WHITE, -0.45, 0.3, r); collar(DARK, -0.3, 0.012, r * 1.04); collar(DARK, 0.3, 0.012, r * 1.04); marks(0.16, 0.05, r);
    nose(far ? SILVER : SAND, 0.3, 0.5, r, DARK); fins(STEEL, -0.43, -0.32, r, 0.12, 0.03, 0.07, Math.PI / 4);
    if (far) k.box(STEEL, 0.1, 0.01, 0.52, -0.02, 0, 0); else fins(STEEL, -0.12, 0.08, r, 0.15, 0.02, 0.09, Math.PI / 4);
    k.box(DARK, 0.13, 0.035, 0.05, -0.16, -r, 0);
    return k.mesh();
  }
  if (shape === 'ASAT') {
    const r = 0.062, q = 0.046;
    nozzle(-0.45, r); tube(WHITE, -0.45, -0.02, r); tube(DARK, -0.02, 0.04, r, q); tube(WHITE, 0.04, 0.28, q); collar(DARK, -0.24, 0.012, r * 1.04); marks(0.16, 0.05, q);
    nose(SILVER, 0.28, 0.5, q, DARK); fins(STEEL, -0.44, -0.34, r, 0.135, 0.02, 0.07); duct(-0.43, -0.05, r);
    return k.mesh();
  }
  if (shape === 'ICBM') {
    const r = 0.078, q = 0.068, p = 0.056;
    nozzle(-0.45, r); tube(OLIVE, -0.45, -0.38, r); tube(SILVER, -0.38, -0.06, r); tube(DARK, -0.06, -0.02, r, q); tube(SILVER, -0.02, 0.16, q); tube(DARK, 0.16, 0.19, q, p); tube(WHITE, 0.19, 0.27, p);
    for (const x of [-0.38, -0.23]) collar(STEEL, x, 0.012, r * 1.03); marks(0.07, 0.06, q); collar(STEEL, 0.27, 0.01, p * 1.04); nose(WHITE, 0.27, 0.5, p, DARK); duct(-0.43, -0.07, r); duct(-0.01, 0.03, q);
    return k.mesh();
  }
  const short = shape === 'SRBM', r = short ? 0.088 : 0.078, neck = short ? 0.06 : 0.14;
  nozzle(-0.45, r); tube(OLIVE, -0.45, -0.34, r); tube(SILVER, -0.34, neck, r); for (const x of [-0.34, -0.14]) collar(STEEL, x, 0.013, r * 1.03);
  marks(neck - 0.08, 0.065, r); collar(DARK, neck, 0.012, r * 1.02); nose(SILVER, neck, 0.5, r, DARK);
  fins(OLIVE, -0.44, short ? -0.26 : -0.31, r, short ? 0.2 : 0.16, 0.04, 0.08); duct(-0.32, neck - 0.14, r);
  return k.mesh();
}

const made = new Map<Shape, THREE.Mesh>();
/** One missile in its nation's colour. Shape and paint are shared: nothing to free. */
export function missile(shape: Shape, color: string) {
  let m = made.get(shape); if (!m) made.set(shape, (m = build(shape)));
  return tint(m.clone(), color);
}
