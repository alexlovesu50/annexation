// What a ship leaves on the water: the wave its bow turns aside, the V of its wake (which opens at the same angle for
// every ship, as Kelvin found) and the churned track of its screws, thinning out until the sea has closed over it. All
// of them are one mesh that lies on the waves. A ship at rest makes none.
import * as THREE from 'three';
import { SEA_GLSL, seaUniforms, type SeaState } from './sea';
import { noise } from './globe/ground';
import { onTouch } from './globe/pace';

interface Mark { x: number; z: number; dx: number; dz: number; t: number; v: number; s: number }
interface Trail { marks: Mark[]; beam: number; long: number; life: number; kind: number; run: number; seen: number }
const ACROSS = 6, LINES = onTouch() ? 28 : 44, ROOM = onTouch() ? 14 : 26;
/** Half the width of the V for each length behind the bow: tan 19.5°. */
export const KELVIN = 0.354;

export class Wakes {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  private trails = new Map<string, Trail>();
  private at: THREE.BufferAttribute; private is: THREE.BufferAttribute;
  private now = 0;
  constructor(sea: SeaState, y: number) {
    const g = new THREE.BufferGeometry(), n = ROOM * LINES * (ACROSS + 1), idx: number[] = [];
    this.at = new THREE.BufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); this.is = new THREE.BufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('at', this.at); g.setAttribute('is', this.is);
    for (let r = 0; r < ROOM * LINES - 1; r++) for (let a = 0; a < ACROSS; a++) { const p = r * (ACROSS + 1) + a, q = p + ACROSS + 1; idx.push(p, q, p + 1, p + 1, q, q + 1); }
    g.setIndex(idx); g.setDrawRange(0, 0);
    const m = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, seaUniforms(sea), { grainy: { value: noise() } });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 at, is; varying vec4 vAt, vIs;\n${SEA_GLSL}`)
        .replace('#include <begin_vertex>', `vec3 moved, facing; swell(at.xy, seaT, seaBig * calm(at.xy), 0.12, moved, facing); vec3 transformed = vec3(at.x, ${(y + 0.0035).toFixed(5)}, at.y) + moved; vAt = at; vIs = is;`);
      // at: x, z, across (-1 … 1), half its width; is: behind the bow, age 0 … 1, strength, half the beam (0 or less: a torpedo)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D grainy; uniform float seaT; varying vec4 vAt, vIs;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float u = abs(vAt.z), out0 = u * vAt.w, beam = abs(vIs.w), gone = vIs.y, behind = vIs.x;
          vec2 q = vAt.xy; float big = texture2D(grainy, q * 1.9 + seaT * 0.006).b, fine = texture2D(grainy, q * 7.3 - seaT * 0.011).b, tiny = texture2D(grainy, q * 24.0 + seaT * 0.02).b, n = big * 0.4 + fine * 0.32 + tiny * 0.28, foam;
          if (vIs.w <= 0.0) foam = smoothstep(1.0, 0.2, u) * smoothstep(0.34 + 0.3 * gone, 0.66, n + 0.05) * (1.0 - gone) * (1.0 - gone) * 0.62;
          else {
            float edge = smoothstep(1.0, 0.94, u), young = 1.0 - gone, hull = beam * 6.5;
            // the arms: thick and white at the bow, then a row of small steep waves that break up
            float reach = 0.55 + 0.38 * smoothstep(0.0, hull, behind), arm = exp(-pow((u - 0.86) / (0.05 + 0.13 * smoothstep(hull, 0.0, behind)), 2.0));
            float ribs = 0.5 + 0.5 * sin(behind * 62.0 - u * 9.0);
            float arms = arm * (smoothstep(hull * 1.3, 0.0, behind) * 1.25 + (0.3 + 0.7 * ribs) * 0.75) * smoothstep(0.22 + 0.4 * gone, 0.62, n + 0.22 * arm * young);
            // between them the crests that run across, very faint
            float cross = (0.5 + 0.5 * sin(behind * 34.0 + u * u * 5.0)) * 0.13 * smoothstep(1.0, 0.5, u) * smoothstep(hull, hull * 1.6, behind) * smoothstep(0.4, 0.6, n);
            // the water the screws have churned
            float track = smoothstep(beam * (1.15 + gone * 2.2), beam * 0.3, out0) * smoothstep(hull * 0.8, hull * 1.05, behind) * smoothstep(0.24 + 0.45 * gone, 0.66, n + 0.16 * young);
            foam = edge * (arms * young * young * reach * 1.25 + cross * young + track * young * 0.95);
          }
          foam *= 0.42 + 0.78 * smoothstep(0.34, 0.62, tiny * 0.55 + fine * 0.45);   // froth, not paint
          diffuseColor = vec4(vec3(0.7, 0.82, 0.93), clamp(foam * vIs.z, 0.0, 0.92)); if (diffuseColor.a < 0.004) discard;`);
    };
    m.userData.shines = true; m.userData.heat = 0;   // no solid thing: throws no shade in corners
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.raycast = () => {}; this.mesh.userData.unmirrored = true; this.mesh.visible = false; this.mesh.receiveShadow = true;
  }
  /** Where a ship is now and which way it points; \`dt\` in seconds of the film. How fast it goes shows from how far it has come. */
  sail(id: string, x: number, z: number, fx: number, fz: number, long: number, beam: number, dt: number) {
    const w = this.trail(id, beam, long, 4.2, 1), bx = x + fx * long * 0.47, bz = z + fz * long * 0.47, a = w.marks[0];
    w.seen = this.now;
    if (!a) { w.marks.unshift({ x: bx, z: bz, dx: fx, dz: fz, t: this.now, v: 0, s: 0 }); return 0; }
    const d = Math.hypot(bx - a.x, bz - a.z), v = d / Math.max(1e-3, dt);
    if (d > long * 1.5) { w.marks = []; w.run = 0; return 0; }   // it was put somewhere else: that is no wake
    w.run += (Math.min(1, v / 0.32) - w.run) * Math.min(1, dt * 4);
    if (d > 1e-5) this.move(w, bx, bz, fx, fz, long * 0.09);
    return w.run;
  }
  /** Something small under the water: a thin track of bubbles. */
  bubble(id: string, x: number, z: number) {
    const w = this.trail(id, 0, 0, 2.6, 0), a = w.marks[0]; w.run = 1; w.seen = this.now;
    if (!a) { w.marks.unshift({ x, z, dx: 1, dz: 0, t: this.now, v: 1, s: 0 }); return; }
    const l = Math.hypot(x - a.x, z - a.z); if (l > 1e-4) this.move(w, x, z, (x - a.x) / l, (z - a.z) / l, 0.05);
  }
  private trail(id: string, beam: number, long: number, life: number, kind: number) { let w = this.trails.get(id); if (!w) this.trails.set(id, (w = { marks: [], beam, long, life, kind, run: 0, seen: this.now })); return w; }
  /** The first mark goes with the bow; once it is far enough from the next one it stays, and a new one goes on. */
  private move(w: Trail, x: number, z: number, dx: number, dz: number, step: number) {
    const a = w.marks[0], b = w.marks[1], d = Math.hypot(x - a.x, z - a.z);
    if (b && Math.hypot(a.x - b.x, a.z - b.z) < step) { a.s += d; Object.assign(a, { x, z, dx, dz, t: this.now, v: w.run }); }
    else w.marks.unshift({ x, z, dx, dz, t: this.now, v: w.run, s: a.s + d });
    if (w.marks.length > LINES) w.marks.length = LINES;
  }
  /** Lets time pass; \`dt\` in seconds of the film. */
  update(dt: number) {
    this.now += dt; let r = 0; const A = this.at.array as Float32Array, I = this.is.array as Float32Array; let any = false;
    for (const [id, w] of this.trails) {
      while (w.marks.length && this.now - w.marks[w.marks.length - 1].t > w.life) w.marks.pop();
      if (w.kind && this.now - w.seen < 0.2 && w.marks.length === 1) w.marks[0].t = this.now;
      if (!w.marks.length) { this.trails.delete(id); continue; }
      if (w.marks.length < 3 || r / (ACROSS + 1) + w.marks.length > ROOM * LINES) continue;
      any = true; const s0 = w.marks[0].s, last = w.marks.length - 1;
      // for one that has stopped the wake goes on without it, and thins out from the bow
      w.marks.forEach((k, j) => {
        const age = Math.min(1, (this.now - k.t) / w.life), behind = s0 - k.s, half = w.kind ? w.beam * 0.25 + KELVIN * (behind + (this.now - k.t) * 0.02) : 0.007 + 0.018 * age;
        const strong = j === last || !j ? 0 : k.v;   // nothing at either end: the strip runs on to the next trail unseen
        for (let a = 0; a <= ACROSS; a++, r++) {
          const u = (a / ACROSS) * 2 - 1, o = r * 4; A[o] = k.x - k.dz * u * half; A[o + 1] = k.z + k.dx * u * half; A[o + 2] = u; A[o + 3] = half;
          I[o] = behind; I[o + 1] = Math.min(1, age + 0.0001); I[o + 2] = strong; I[o + 3] = w.kind ? w.beam * 0.5 : 0;
        }
      });
    }
    this.mesh.visible = any; if (!any) return;
    const rows = Math.floor(r / (ACROSS + 1)); this.mesh.geometry.setDrawRange(0, Math.max(0, rows - 1) * ACROSS * 6);
    this.at.clearUpdateRanges(); this.is.clearUpdateRanges(); this.at.addUpdateRange(0, r * 4); this.is.addUpdateRange(0, r * 4); this.at.needsUpdate = this.is.needsUpdate = true;
  }
  clear() { this.trails.clear(); this.mesh.visible = false; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
