// Thin white lines behind the wings of aircraft, which widen and fade: the way it came and how wide it turned can be read
// from them. Every aircraft's are one mesh and one draw call. The harder it turns, the thicker they are.
import * as THREE from 'three';
import type { Daylight } from './globe/vapour';

type V = THREE.Vector3;
interface Point { l: V; r: V; t: number; s: number }
interface Trail { points: Point[]; life: number; wide: number; tint: THREE.Color }
const VERT = `
attribute vec3 way, tint; attribute vec4 is; uniform float pixel; varying float across, strong, depth; varying vec3 paint;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0); vec2 w = (modelViewMatrix * vec4(way, 0.0)).xy; float l = length(w); w = l > 1e-6 ? w / l : vec2(1.0, 0.0);
  float half0 = is.w * (0.5 + 2.2 * is.y), least = pixel * -mv.z * 1.7, wide = max(half0, least);
  mv.xy += vec2(-w.y, w.x) * is.x * wide; across = is.x; strong = is.z * pow(1.0 - is.y, 1.4) * smoothstep(0.0, 0.03, is.y) * sqrt(half0 / wide); depth = -mv.z; paint = tint; gl_Position = projectionMatrix * mv;
}`;
const FRAG = `
#include <common>
uniform vec3 sunColor, skyColor, fogColor; uniform float fogThick; varying float across, strong, depth; varying vec3 paint;
void main() {
  // white with a darker hem, so that it stands out over sand and snow as well as over the sea
  float u = abs(across), core = smoothstep(0.72, 0.3, u), a = smoothstep(1.0, 0.55, u) * strong * mix(0.4, 1.0, core); if (a < 0.004) discard;
  float mist = 1.0 - exp(-fogThick * fogThick * depth * depth);
  gl_FragColor = vec4(mix(mix(vec3(0.02, 0.03, 0.05), paint * (skyColor * 0.9 + sunColor * 0.7), core), fogColor, mist * 0.7), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Contrails {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private trails = new Map<string, Trail>(); private now = 0; private room: number; private apart: number;
  private rows: Record<'position' | 'way' | 'tint' | 'is', THREE.BufferAttribute>;
  constructor(lite: boolean, light: () => Daylight, fog: () => THREE.Fog | THREE.FogExp2 | null) {
    this.room = lite ? 900 : 2200; this.apart = lite ? 0.15 : 0.085;
    const g = new THREE.BufferGeometry(), row = (k: number) => new THREE.BufferAttribute(new Float32Array(this.room * 2 * k), k).setUsage(THREE.DynamicDrawUsage), idx: number[] = [];
    this.rows = { position: row(3), way: row(3), tint: row(3), is: row(4) }; for (const [k, a] of Object.entries(this.rows)) g.setAttribute(k, a);
    for (let i = 0; i < this.room - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); g.setIndex(idx);
    const u = { sunColor: { value: new THREE.Color() }, skyColor: { value: new THREE.Color() }, fogColor: { value: new THREE.Color() }, fogThick: { value: 0 }, pixel: { value: 0.001 } };
    const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide }); m.userData = { shines: true, heat: 0 };   // no solid thing: throws no shade in corners
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 4; this.mesh.raycast = () => {}; this.mesh.userData.unmirrored = true;
    const size = new THREE.Vector2();
    this.mesh.onBeforeRender = (r, _s, cam) => {
      const l = light(), f = fog() as THREE.FogExp2 | null; u.sunColor.value.copy(l.sun); u.skyColor.value.copy(l.sky); u.fogThick.value = f?.isFogExp2 ? f.density : 0; if (f) u.fogColor.value.copy(f.color);
      u.pixel.value = 0.9 / ((cam as THREE.PerspectiveCamera).projectionMatrix.elements[5] * Math.max(1, r.getDrawingBufferSize(size).y) * 0.5); m.uniformsNeedUpdate = true;
    };
  }
  /** Both wing tips now. `s` 0 … 1: how thick the air condenses there. */
  lay(id: string, l: V, r: V, s: number, tint: THREE.Color, wide: number, life: number) {
    let t = this.trails.get(id); if (!t) this.trails.set(id, (t = { points: [], life, wide, tint }));
    const [a, b] = t.points, d = a ? a.l.distanceTo(l) : 0;
    if (d > 1.2) t.points = [];   // it was put somewhere else
    if (a && b && t.points.length && b.l.distanceTo(l) < this.apart) { a.l.copy(l); a.r.copy(r); a.t = this.now; a.s = s; }
    else t.points.unshift({ l: l.clone(), r: r.clone(), t: this.now, s });
  }
  update(dt: number) {
    this.now += dt; let n = 0; const { position: P, way: W, tint: T, is: I } = this.rows, way = new THREE.Vector3();
    const put = (p: V, age: number, s: number, t: Trail) => { for (const side of [-1, 1]) { P.setXYZ(n, p.x, p.y, p.z); W.setXYZ(n, way.x, way.y, way.z); T.setXYZ(n, t.tint.r, t.tint.g, t.tint.b); I.setXYZW(n, side, age, s, t.wide); n++; } };
    for (const [id, t] of this.trails) {
      const q = t.points; while (q.length && this.now - q[q.length - 1].t > t.life) q.pop();
      if (!q.length) { this.trails.delete(id); continue; }
      if (q.length < 2 || n / 2 + q.length * 2 + 4 > this.room) continue;
      for (const wing of ['l', 'r'] as const) q.forEach((p, i) => {
        way.copy(q[Math.max(0, i - 1)][wing]).sub(q[Math.min(q.length - 1, i + 1)][wing]); const age = Math.min(1, (this.now - p.t) / t.life);
        if (!i) put(p[wing], age, 0, t);   // nothing between one line and the next
        put(p[wing], age, p.s, t); if (i === q.length - 1) put(p[wing], age, 0, t);
      });
    }
    this.mesh.visible = n > 0; if (!n) return;
    this.mesh.geometry.setDrawRange(0, (n / 2 - 1) * 6);
    for (const a of Object.values(this.rows)) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  }
  clear() { this.trails.clear(); this.mesh.visible = false; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
