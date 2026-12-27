// Missiles in flight over the globe: the launch, interceptors rising to meet them, near misses, bursts and impacts.
// The timing comes from strikes.ts; it runs on the clock on the wall, so what the map holds back appears on the hit.
import * as THREE from 'three';
import { tileVec, lonLatToVec, arcPoint, frameAt } from './geo';
import type { Fx } from './fx';
import { LINGER, type Strike } from '../strikes';
import { smokeTrail } from './trail';
import { orbitLine } from './orbitLine';

type Path = (f: number) => THREE.Vector3;
interface Body { obj: THREE.Group; flame: THREE.Sprite; trail: ReturnType<typeof smokeTrail>; line: ReturnType<typeof orbitLine>; path: Path; gone: number }
interface Run { e: Strike; t0: number; over?: number; main: Body; tries: { body: Body; done: boolean }[] }

const AHEAD = 0.42;
const X = new THREE.Vector3(1, 0, 0), smooth = (t: number) => t * t * (3 - 2 * t);
let parts: { body: THREE.BufferGeometry; nose: THREE.BufferGeometry; fin: THREE.BufferGeometry; band: THREE.BufferGeometry } | null = null;
let steel: THREE.MeshStandardMaterial, dark: THREE.MeshStandardMaterial;
const glowOf = (tex: THREE.Texture, color: number, s: number) => { const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); f.scale.setScalar(s); return f; };

/** A rocket pointing along +X, one unit long: tube, nose, a band in its nation's colour and four fins. */
function rocket(color: string, slim: number) {
  if (!parts) {
    const turn = (g: THREE.BufferGeometry, x: number) => g.rotateZ(-Math.PI / 2).translate(x, 0, 0);
    const fin = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(-0.24, 0), new THREE.Vector2(-0.44, 0.17), new THREE.Vector2(-0.54, 0.17)]);
    parts = { body: turn(new THREE.CylinderGeometry(0.075, 0.075, 0.74, 14), -0.13), nose: turn(new THREE.ConeGeometry(0.075, 0.27, 14), 0.375), band: turn(new THREE.CylinderGeometry(0.079, 0.079, 0.09, 14), 0.14), fin: new THREE.ShapeGeometry(fin) };
    steel = new THREE.MeshStandardMaterial({ color: 0xd9dde2, metalness: 0.35, roughness: 0.42 });
    dark = new THREE.MeshStandardMaterial({ color: 0x5b636c, metalness: 0.5, roughness: 0.45, side: THREE.DoubleSide });
  }
  const g = new THREE.Group(), tint = new THREE.MeshStandardMaterial({ color, metalness: 0.2, roughness: 0.5 });
  g.add(new THREE.Mesh(parts.body, steel), new THREE.Mesh(parts.nose, dark), new THREE.Mesh(parts.band, tint));
  for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(parts.fin, dark); f.rotation.x = (i * Math.PI) / 2; g.add(f); }
  g.scale.set(1, slim, slim); g.userData.tint = tint;
  return g;
}

export class Volley {
  private runs: Run[] = [];
  constructor(private scene: THREE.Scene, private fx: Fx, private glow: () => THREE.Texture) {}
  get busy() { return this.runs.length > 0; }

  private body(path: Path, color: string, size: number, slim: number, smoke: number, width: number, reach: number): Body {
    const obj = new THREE.Group(), r = rocket(color, slim), flame = glowOf(this.glow(), 0xffb060, 1.1);
    flame.position.x = -0.62; obj.add(r, flame); obj.scale.setScalar(size); obj.visible = false; obj.userData.size = size;
    const trail = smokeTrail(path, 90, smoke, width, reach); trail.mesh.visible = false;
    // the path in the colour of the nation that fired: faint where it will go, strong where it has been
    const line = orbitLine(path, 160, new THREE.Color(color), 3.2, 0, 0); line.visible = false; line.renderOrder = 2;
    this.scene.add(obj, trail.mesh, line);
    return { obj, flame, trail, line, path, gone: 0 };
  }

  add(strikes: Strike[], colors: Record<string, string>) {
    const now = performance.now();
    for (const e of strikes) {
      const own = colors[e.owner] ?? '#ffffff', path = pathOf(e), size = e.kind === 'SRBM' ? 0.034 : e.kind === 'ASAT' ? 0.03 : e.kind === 'ICBM' ? 0.05 : 0.042;
      const main = this.body(path, own, size, 1, e.nuclear ? 0xffe2b8 : 0xe9edf2, e.nuclear ? 7 : 5.5, 0.55);
      const tries = e.tries.map((x, i) => {
        const at = path(x.f), side = path(Math.min(1, x.f + 0.01)).sub(path(x.f - 0.01)).normalize().cross(at.clone().normalize()).normalize();
        return { body: this.body(rise(x.from >= 0 ? x.from : e.to, x.hit ? at : at.clone().addScaledVector(side, (i % 2 ? -1 : 1) * 0.02), x.hit ? 1 : 1.22), colors[x.by] ?? '#ffffff', 0.024, 0.9, 0xbfe0ff, 3.6, 0.8), done: false };
      });
      this.runs.push({ e, t0: now + e.wait * 1000, main, tries });
    }
  }

  private pose(b: Body, f: number, camera: THREE.Vector3) {
    const p = b.path(f), fwd = b.path(Math.min(1, f + 0.004)).sub(b.path(Math.max(0, f - 0.004))).normalize();
    b.obj.visible = b.trail.mesh.visible = b.line.visible = true; b.line.material.uniforms.strength.value = 0.95; b.line.material.uniforms.head.value = f; b.line.material.uniforms.ahead.value = AHEAD; b.obj.position.copy(p);
    b.obj.quaternion.setFromUnitVectors(X, fwd);
    // from far away it is drawn a little larger, or it would be lost
    b.obj.scale.setScalar(b.obj.userData.size * Math.min(1.7, Math.max(0.3, camera.distanceTo(p) * 0.95)));
    b.flame.scale.setScalar(0.85 + Math.random() * 0.4);
    b.trail.set(f);
    return p;
  }
  private drop(b: Body) { b.obj.visible = false; if (!b.gone) b.gone = performance.now(); }
  private free(b: Body) { b.obj.removeFromParent(); b.flame.material.dispose(); ((b.obj.children[0] as THREE.Group).userData.tint as THREE.Material).dispose(); b.trail.free(); b.line.removeFromParent(); b.line.geometry.dispose(); b.line.material.dispose(); }

  update(camera: THREE.Vector3) {
    const now = performance.now();
    for (const r of [...this.runs]) {
      const { e } = r, t = (now - r.t0) / 1000;
      if (t < 0) continue;
      const late = t > e.end + 1.5;   // the page was away: no fireworks for something long over
      if (!r.main.gone) {
        if (!r.main.obj.visible && e.from >= 0 && e.leg !== 'down' && !late) this.lift(tileVec(e.from, 1.001), e.kind === 'ASAT' ? 0.5 : 0.8);
        // off the launcher slowly, then faster; it arrives on time whatever it does on the way
        const f = Math.min(e.stop, e.leg === 'up' ? Math.pow(t / e.dur, 1.7) : t / e.dur), p = this.pose(r.main, f, camera);
        if (t >= e.end) {
          this.drop(r.main);
          if (!late) this.finish(e, p);
        }
      }
      e.tries.forEach((x, i) => {
        const s = r.tries[i], b = s.body;
        if (t < x.go || b.gone) return;
        if (!b.obj.visible && !late && x.from >= 0) this.lift(tileVec(x.from, 1.001), 0.45);
        const span = x.meet - x.go, over = x.hit ? 1 : 1.22, g = Math.min(1, (t - x.go) / span / over), p = this.pose(b, g, camera);
        // a miss goes by, flies on and destroys itself
        if (!x.hit && !s.done && t >= x.meet) { s.done = true; if (!late) this.fx.flash(p, 0.9, 0xdff0ff); }
        if (g >= 1) { this.drop(b); if (!x.hit && !late) this.fx.fizzle(p); }
      });
      let left = false;
      if (t >= e.end && !r.over && r.tries.every((x) => x.body.gone)) r.over = now;
      const out = r.over ? (now - r.over) / 1000 - LINGER : -1;   // then the paths fade together
      for (const b of [r.main, ...r.tries.map((x) => x.body)]) {
        if (!b.gone) { left = true; continue; }
        const k = (now - b.gone) / 2600;
        b.line.material.uniforms.ahead.value = AHEAD * Math.max(0, 1 - (now - b.gone) / 250);   // it goes no further
        b.line.material.uniforms.strength.value = 0.95 * (1 - Math.min(1, Math.max(0, out / 1.4))); if (out < 1.4) left = true;
        if (k < 1) { b.trail.set(b.path === r.main.path ? e.stop : 1, smooth(k)); left = true; } else b.trail.mesh.visible = false;
      }
      if (!left) { this.free(r.main); r.tries.forEach((x) => this.free(x.body)); this.runs.splice(this.runs.indexOf(r), 1); }
    }
  }

  /** Fire and dust round the launcher. */
  private lift(at: THREE.Vector3, k: number) {
    this.fx.flash(at.clone().multiplyScalar(1.003), 3 * k, 0xffd9a0);
    for (let i = 0; i < 7; i++) setTimeout(() => this.fx.smoke(at, 0.9 * k), i * 90);
  }
  private finish(e: Strike, p: THREE.Vector3) {
    if (e.leg === 'up') return;
    if (e.kind === 'ASAT') { if (e.result === 'hit') this.fx.burst(p, 1.2); else this.fx.fizzle(p); return; }
    if (e.stop < 1) { this.fx.burst(p, e.nuclear ? 1.35 : 1); return; }
    if (e.nuclear) return;   // the fireball comes with the fallout
    const on = tileVec(e.to, 1.001), big = e.kind === 'ICBM' ? 1.5 : e.kind === 'IRBM' ? 1.3 : e.kind === 'MRBM' ? 1.15 : 1, { east, north } = frameAt(on);
    this.fx.flash(on.clone().multiplyScalar(1.004), 5 * big, 0xfff0d0);
    this.fx.explode(on, 1.25 * big);
    [260, 520].forEach((ms, i) => setTimeout(() => this.fx.explode(on.clone().addScaledVector(east, (i ? -0.007 : 0.008) * big).addScaledVector(north, (i ? 0.005 : 0.004) * big), 0.6 * big), ms));
    for (let i = 0; i < 12; i++) setTimeout(() => this.fx.smoke(on, 0.9 * big), 300 + i * 220);
  }
  dispose() { for (const r of this.runs) { this.free(r.main); r.tries.forEach((x) => this.free(x.body)); } this.runs = []; }
}

/** The way of the missile itself, f from 0 to 1. */
export function pathOf(e: Strike): Path {
  const to = tileVec(e.to);
  if (e.kind === 'ASAT' && e.sat) {
    const goal = lonLatToVec(e.sat.lon, e.sat.lat, 1.13);
    return e.result === 'hit' ? rise(e.from >= 0 ? e.from : e.to, goal, 1) : rise(e.from >= 0 ? e.from : e.to, goal.clone().addScaledVector(frameAt(goal.clone().normalize()).east, 0.03), 1.12);
  }
  if (e.leg === 'up') { const from = tileVec(e.from), { east } = frameAt(from); return (f) => from.clone().multiplyScalar(1.001 + f * 0.6).addScaledVector(east, f * f * 0.35); }
  // seen only as it comes down: from high above, always out of the north, so the way it came tells nothing
  if (e.leg === 'down' || e.from < 0) { const { north } = frameAt(to); return (f) => { const k = 1 - f; return to.clone().addScaledVector(north, k * (0.2 + 0.25 * k)).setLength(1.001 + 0.42 * k * (0.55 + 0.45 * k)); }; }
  const from = tileVec(e.from), far = from.angleTo(to), lift = Math.min(0.42, 0.06 + far * 0.32), side = from.clone().cross(to).normalize();
  if ((side.y > 0) !== (from.y + to.y > 0)) side.negate();   // a slight bow to the pole side: a curve from straight above too
  return (f) => { const p = arcPoint(from, to, f, lift), r = p.length(); return p.addScaledVector(side, Math.sin(Math.PI * f) * far * 0.09).setLength(r * 1.001); };
}
/** An interceptor: straight up off its launcher, then over to the meeting point (and past it, for `over` above 1). */
function rise(tile: number, goal: THREE.Vector3, over: number): Path {
  const a = tileVec(tile, 1.001), h = goal.length() - 1, b = a.clone().setLength(1.001 + Math.max(0.02, h * 0.75));
  return (f) => { const t = f * over, u = 1 - t; return a.clone().multiplyScalar(u * u).addScaledVector(b, 2 * u * t).addScaledVector(goal, t * t); };
}
