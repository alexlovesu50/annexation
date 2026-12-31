// What aircraft shoot and drop, and the mark below each that shows over what place it flies: used on the field and in the
// air battle alike.
import * as THREE from 'three';
import { KEPT } from './revive';
import type { Vapour } from './globe/vapour';
import type { Fx } from './fieldFx';

const UP = new THREE.Vector3(0, 1, 0), AHEAD = new THREE.Vector3(1, 0, 0);
interface Round { from: THREE.Vector3; to: THREE.Vector3; t: number; life: number; end?: (p: THREE.Vector3) => void }

/** Tracer rounds: short bright streaks that fly from the guns to where they go. One draw call for all of them. */
export class Tracers {
  readonly mesh: THREE.InstancedMesh; private rounds: Round[] = [];
  private M = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private one = new THREE.Vector3(1, 1, 1);
  constructor(private room = 72) {
    const g = new THREE.CylinderGeometry(0.0045, 0.0015, 0.16, 5).rotateZ(-Math.PI / 2);
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xffc56b, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }), room);
    this.mesh.count = 0; this.mesh.visible = false; this.mesh.frustumCulled = false; this.mesh.raycast = () => {}; this.mesh.userData.unmirrored = true;
  }
  /** `fast`: kilometres a second of the film. */
  shoot(from: THREE.Vector3, to: THREE.Vector3, fast = 7, end?: Round['end']) { if (this.rounds.length < this.room) this.rounds.push({ from: from.clone(), to: to.clone(), t: 0, life: Math.max(0.05, from.distanceTo(to) / fast), end }); }
  update(dt: number) {
    this.rounds = this.rounds.filter((r) => { r.t += dt; if (r.t < r.life) return true; r.end?.(r.to); return false; });
    this.rounds.forEach((r, i) => { this.q.setFromUnitVectors(AHEAD, this.p.copy(r.to).sub(r.from).normalize()); this.mesh.setMatrixAt(i, this.M.compose(this.p.copy(r.from).lerp(r.to, r.t / r.life), this.q, this.one)); });
    this.mesh.count = this.rounds.length; this.mesh.visible = this.rounds.length > 0; if (this.rounds.length) this.mesh.instanceMatrix.needsUpdate = true;
  }
  clear() { this.rounds = []; this.mesh.visible = false; }
}

const shapes = new Map<boolean, THREE.CanvasTexture>();
function silhouette(big: boolean) {
  const had = shapes.get(big); if (had) return had;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d', KEPT)!;
  x.shadowColor = '#000'; x.shadowBlur = 7; x.fillStyle = '#000';
  // nose to the right
  const s = big ? [[118, 64], [104, 58], [78, 57], [54, 8], [44, 8], [56, 57], [26, 59], [14, 42], [8, 42], [14, 64]] : [[122, 64], [96, 57], [76, 55], [40, 14], [28, 14], [38, 52], [22, 53], [12, 40], [6, 40], [10, 64]];
  x.beginPath(); [...s, ...s.slice(1).reverse().map(([a, b]) => [a, 128 - b])].forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.fill(); x.fill();
  const t = new THREE.CanvasTexture(c); shapes.set(big, t); return t;
}
/** The shape of an aircraft on the ground right below it, in a thin ring of its nation's colour. The higher it flies the
 *  wider and fainter the shape. */
export function airMark(big: boolean, long: number, colour: THREE.ColorRepresentation) {
  const g = new THREE.Group(), flat = (o: THREE.Mesh) => { o.renderOrder = 2; o.raycast = () => {}; g.add(o); return o; };
  const m = new THREE.MeshBasicMaterial({ map: silhouette(big), color: 0x02060c, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16 });
  const r = new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16, side: THREE.DoubleSide, fog: false });
  const shape = flat(new THREE.Mesh(new THREE.PlaneGeometry(long * 1.15, long * 1.15).rotateX(-Math.PI / 2), m)), ring = flat(new THREE.Mesh(new THREE.RingGeometry(long * 0.72, long * 0.72 + 0.014, 40).rotateX(-Math.PI / 2), r));
  g.userData.unmirrored = true;
  return { g, lay: (x: number, y: number, z: number, h: number, up: number) => { g.position.set(x, y, z); g.rotation.y = -h; const k = 1 + Math.min(1, up * 0.12); shape.scale.setScalar(k); ring.scale.setScalar(k); m.opacity = Math.max(0.3, 0.62 - up * 0.1); }, end: () => { m.dispose(); r.dispose(); shape.geometry.dispose(); ring.geometry.dispose(); } };
}

/** Shot down: burning, turning over and trailing smoke, down to the ground or into the sea. */
export function wreck(o: THREE.Object3D, v: THREE.Vector3, big: boolean, f: { fxG: THREE.Group; add: (e: Fx) => void; puff: (p: THREE.Vector3, c: number, s: number, l: number, g?: number) => void; vapour: Vapour; ground: (x: number, z: number) => number; wet: (x: number, z: number) => boolean; pull: number; size: number }) {
  const spin = Math.random() < 0.5 ? -1 : 1, last = o.position.clone(); let was = 0, down = false; f.fxG.add(o);
  f.add({ o, ttl: 5, life: 5, tick: (k) => {
    const t = (1 - k) * 5, dt = t - was; was = t; if (down) return;
    v.y -= f.pull * dt; o.position.addScaledVector(v, dt); o.rotation.x += spin * (big ? 1.3 : 4) * dt; o.rotation.z = Math.max(-1.25, o.rotation.z - 0.45 * dt);
    if (o.position.distanceTo(last) > 0.07) { f.vapour.smoke(o.position, UP, (big ? 0.3 : 0.2) * f.size, undefined, 2.4, 0.75); if (t < 1.6) f.puff(o.position, 0xff7a30, 0.2 * f.size, 0.25, 0.6); last.copy(o.position); }
    const g = f.ground(o.position.x, o.position.z);
    if (o.position.y < g) { down = true; o.visible = false; const q = o.position.clone(), wet = f.wet(q.x, q.z); q.y = g + 0.02; f.puff(q, 0xff8a3c, 0.5 * f.size, 0.6); f.vapour.blast(q, UP, 0.26 * f.size, 0.8, wet); if (wet) f.vapour.fountain(q, UP, 0.2 * f.size); }
  } });
}
