// Fire, smoke, dust and sparks, for the globe and the battlefield alike. Every puff is a cloud with depth: the light of
// the hour falls on it, fire inside it glows by its heat and cools from white through orange to black smoke, and its
// edge frays as it thins out. All of them are one mesh and one draw call; sparks and flashes are drawn along with them.
import * as THREE from 'three';
import { noise } from './ground';
import { shine } from './glow';
import { gradeUniforms } from './grade';
import { onTouch } from './pace';

type V = THREE.Vector3;
type Rgb = [number, number, number];
const CLOUD = 0, SPARK = 1, GLOW = 2;
export const SOOT: Rgb = [0.055, 0.05, 0.046], SMOKE: Rgb = [0.24, 0.235, 0.23], PALE: Rgb = [0.72, 0.73, 0.74], DUST: Rgb = [0.4, 0.31, 0.21], EARTH: Rgb = [0.2, 0.145, 0.095], SPRAY: Rgb = [0.7, 0.76, 0.8];
interface Puff { p: V; v: V; up: V; kind: number; t: number; life: number; s0: number; s1: number; alpha: number; heat: number; cool: number; tint: Rgb; drag: number; lift: number; turn: number; spin: number; seed: number; far: number }
/** What lights the smoke: where the light stands (world), its colour, and that of the sky. */
export interface Daylight { to: V; sun: THREE.Color; sky: THREE.Color }

const VERT = `
attribute vec3 at, going, tint; attribute vec4 a, b;
uniform float soft; varying vec2 q, turned; varying vec4 is; varying vec3 paint; varying float kind, depth, wide;
void main() {
  q = position.xy; wide = a.x; kind = b.z; is = vec4(a.y, a.z, a.w, b.y); paint = tint; turned = q;
  vec4 mv = modelViewMatrix * vec4(at, 1.0);
  if (kind > 0.5 && kind < 1.5) {
    vec2 w = (modelViewMatrix * vec4(going, 0.0)).xy; float l = length(w); vec2 d = l > 1e-7 ? w / l : vec2(1.0, 0.0);
    mv.xy += d * q.x * (a.x + l * 0.035) + vec2(-d.y, d.x) * q.y * a.x;
  } else { float c = cos(b.x), s = sin(b.x); turned = mat2(c, s, -s, c) * q; mv.xy += turned * a.x; }
  depth = -mv.z; gl_Position = projectionMatrix * mv; if (soft > 0.5) return;
  // it stands before the ground it rises from instead of being cut off by it
  vec4 near = projectionMatrix * (mv + vec4(normalize(-mv.xyz) * min(a.x, depth * 0.5) * 0.8, 0.0)); gl_Position.z = near.z / near.w * gl_Position.w;
}`;
const FRAG = `
#include <common>
#include <packing>
uniform sampler2D grain, solid; uniform vec2 screen, range; uniform float soft; uniform vec3 toSun, sunColor, skyColor, fogColor; uniform float glowOnly, fogThick;
varying vec2 q, turned; varying vec4 is; varying vec3 paint; varying float kind, depth, wide;
vec3 fire(float t) { t = min(t, 1.5); float u = t * t; return vec3(2.6 * u, 1.05 * u * t, 0.42 * u * u * t) * smoothstep(0.12, 0.45, t) * 1.5; }
void main() {
  float r = length(q), cover, holds = 0.0; vec3 own = vec3(0.0), seen = vec3(0.0);
  if (kind > 1.5) { cover = (exp(-r * r * 5.0) - 0.0067) * is.x; if (r > 1.0) discard; own = paint * is.y; }
  else if (kind > 0.5) { cover = exp(-q.y * q.y * 6.0) * smoothstep(1.0, 0.1, abs(q.x)) * is.x; own = fire(is.y); }
  else {
    if (r > 1.0) discard;
    vec2 uv = q * 0.17 + vec2(is.z * 7.31, is.z * 3.17);
    vec4 big = texture2D(grain, uv + is.w * 0.035), small = texture2D(grain, uv * 3.1 - is.w * 0.06);
    float n = big.b * 0.68 + small.b * 0.32, body = 1.0 - r;
    cover = smoothstep(0.0, mix(0.5, 0.85, is.w), body * 1.35 + (n - 0.56) * mix(2.1, 2.6, is.w) - 0.16 * is.w) * smoothstep(1.0, 0.72, r) * is.x;
    if (cover < 0.004) discard;
    holds = 1.0;
    vec3 face = normalize(vec3(turned * 0.95 - ((big.rg - 0.5) * 1.5 + (small.rg - 0.5) * 0.9), sqrt(max(0.0, 1.0 - r * r)) + 0.22));
    float lit = pow(0.5 + 0.5 * dot(face, toSun), 1.6), deep = 0.55 + 0.75 * n;
    float t = is.y * (0.35 + 1.05 * n) * (0.62 + 0.6 * body);
    own = fire(t);
    seen = paint * deep * (skyColor * (0.75 + 0.25 * face.y) + sunColor * lit) * (1.0 - min(1.0, t * 0.8));
    holds = 1.0 - 0.3 * min(1.0, t);
  }
  // what stands inside the cloud shows only as far as it reaches out of it
  if (soft > 0.5) cover *= smoothstep(0.0, wide * 0.7, -perspectiveDepthToViewZ(texture2D(solid, gl_FragCoord.xy / screen).x, range.x, range.y) - depth + wide * 0.85 * sqrt(max(0.0, 1.0 - r * r)));
  if (glowOnly > 0.5) { gl_FragColor = vec4(own * cover, cover * holds); return; }
  float mist = 1.0 - exp(-fogThick * fogThick * depth * depth);
  gl_FragColor = vec4(mix(seen, fogColor, mist * holds) + own * (1.0 - mist * 0.7), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * cover, cover * holds);
}`;

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const any = () => { const v = new THREE.Vector3(); do v.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)); while (v.lengthSq() > 1 || v.lengthSq() < 0.01); return v.normalize(); };
/** A direction away from the ground, `steep` 0 all round … 1 straight up. */
const out = (up: V, steep = 0) => { const v = any(); const h = v.dot(up); if (h < 0) v.addScaledVector(up, -2 * h); return v.lerp(up, steep).normalize(); };
const along = (up: V) => { const v = any(); return v.addScaledVector(up, -v.dot(up)).normalize(); };

export class Vapour {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private puffs: Puff[] = [];
  private jobs: { t: number; every: number; next: number; run: () => void }[] = [];
  private room = onTouch() ? 260 : 640;
  private data: Record<'at' | 'going' | 'tint' | 'a' | 'b', THREE.InstancedBufferAttribute>;
  private view = new THREE.Vector3();
  /** Phones draw half as many. */
  private share = onTouch() ? 0.55 : 1;

  constructor(light: () => Daylight, private scene?: () => THREE.Fog | THREE.FogExp2 | null) {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2), n = this.room;
    g.index = q.index; g.setAttribute('position', q.attributes.position);
    const row = (k: number) => new THREE.InstancedBufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage);
    this.data = { at: row(3), going: row(3), tint: row(3), a: row(4), b: row(4) };
    for (const [name, x] of Object.entries(this.data)) g.setAttribute(name, x);
    g.instanceCount = 0;
    const u = { grain: { value: noise() }, toSun: { value: new THREE.Vector3(0, 1, 0) }, sunColor: { value: new THREE.Color() }, skyColor: { value: new THREE.Color() }, fogColor: { value: new THREE.Color() }, fogThick: { value: 0 }, soft: { value: 0 }, solid: { value: null as THREE.Texture | null }, screen: { value: new THREE.Vector2() }, range: { value: new THREE.Vector2() }, glowOnly: shine.glowOnly, ...gradeUniforms };
    const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    m.uniforms.glowOnly = shine.glowOnly;
    m.userData = { shines: true, heat: 0 };
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 5; this.mesh.raycast = () => {}; this.mesh.userData.glows = true;
    this.mesh.onBeforeRender = (_r, _s, cam) => {
      const l = light(), f = this.scene?.() as THREE.FogExp2 | null | undefined;
      u.toSun.value.copy(l.to).transformDirection(cam.matrixWorldInverse); u.sunColor.value.copy(l.sun); u.skyColor.value.copy(l.sky);
      u.fogThick.value = f?.isFogExp2 ? f.density : 0; if (f) u.fogColor.value.copy(f.color);
      m.uniformsNeedUpdate = true;
    };
  }
  /** Lays it over a finished picture, given how far everything in it is: the shade in corners must not fall on smoke. */
  over(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, solid: THREE.Texture, to: THREE.WebGLRenderTarget) {
    if (!this.mesh.visible) return;
    const m = this.mesh.material, u = m.uniforms, was = renderer.getRenderTarget(), clears = renderer.autoClear;
    u.soft.value = 1; u.solid.value = solid; u.screen.value.set(to.width, to.height); u.range.value.set(camera.near, camera.far); m.depthTest = false; renderer.autoClear = false;
    renderer.setRenderTarget(to); renderer.render(this.mesh, camera);
    u.soft.value = 0; u.solid.value = null; m.depthTest = true; renderer.autoClear = clears; renderer.setRenderTarget(was);
  }
  /** Whether anything is in the air. */
  get busy() { return this.puffs.length > 0 || this.jobs.length > 0; }
  /** How many of `n` to draw here, and fewer as the air fills up. */
  private many(n: number) { const free = 1 - this.puffs.length / this.room; return Math.max(1, Math.round(n * this.share * Math.min(1, free * 2.2))); }
  private put(kind: number, p: V, v: V, up: V, o: Partial<Puff>) {
    if (this.puffs.length >= this.room) { let k = 0; for (let i = 1; i < this.puffs.length; i++) if (this.puffs[i].t / this.puffs[i].life > this.puffs[k].t / this.puffs[k].life) k = i; this.puffs.splice(k, 1); }
    this.puffs.push({ p: p.clone(), v, up, kind, t: 0, life: 1, s0: 1, s1: 1, alpha: 1, heat: 0, cool: 0, tint: SMOKE, drag: 0, lift: 0, turn: rnd(0, 6.28), spin: rnd(-0.5, 0.5), seed: Math.random(), far: 0, ...o });
  }
  private still() { return new THREE.Vector3(); }

  /** A flash of light in the air, no more. */
  flash(p: V, s: number, tint: THREE.ColorRepresentation = 0xffd9a0, life = 0.16, heat = 2.4) { const c = new THREE.Color(tint); this.put(GLOW, p, this.still(), p, { s0: s * 0.7, s1: s, life, heat, cool: 2.2 / life, tint: [c.r, c.g, c.b], alpha: 1 }); }
  /** One puff of smoke, drifting up. */
  smoke(p: V, up: V, s: number, tint: Rgb = SMOKE, life = 2.6, alpha = 0.6) { this.put(CLOUD, p, up.clone().multiplyScalar(s * rnd(0.3, 0.6)).addScaledVector(along(up), s * 0.12), up, { s0: s * 0.3, s1: s * rnd(0.9, 1.25), life: life * rnd(0.8, 1.2), tint, alpha }); }
  private sparks(p: V, up: V, s: number, n: number, speed: number, all = false) {
    for (let i = this.many(n); i--;) this.put(SPARK, p, (all ? any() : out(up, 0.2)).multiplyScalar(s * speed * rnd(0.4, 1)), up, { s0: s * 0.035, s1: s * 0.015, life: rnd(0.35, 0.95), heat: 1.45, cool: 1.1, drag: 1.6, lift: -s * 4.5 });
  }

  /** Something blows up on the ground, or at sea (`wet`), where it throws up water. `s`: about the radius of the
   *  fireball. `fine` below 1: fewer puffs. */
  blast(p: V, up: V, s: number, fine = 1, wet = false) {
    const thrown = wet ? SPRAY : EARTH, dust = wet ? SPRAY : DUST;
    const from = p.clone().addScaledVector(up, s * 0.12);
    this.flash(from.clone().addScaledVector(up, s * 0.3), s * 1.9, 0xffe2b4, 0.16, 1.3); this.flash(from, s * 2.1, 0xff8a3a, 0.75, 0.6);
    for (let i = this.many(9 * fine); i--;) this.put(CLOUD, from.clone().addScaledVector(any(), s * 0.18), out(up, 0.25).multiplyScalar(s * rnd(0.9, 2.5)), up, { s0: s * 0.3, s1: s * rnd(0.75, 1.1), life: rnd(1.1, 1.9), heat: rnd(1.1, 1.4), cool: rnd(1.7, 2.6), tint: SOOT, drag: 3.2, lift: s * 1.1, alpha: 0.95 });
    for (let i = this.many(8 * fine); i--;) this.put(CLOUD, from, out(up, 0.55).multiplyScalar(s * rnd(2.6, 5)), up, { s0: s * 0.12, s1: s * rnd(0.35, 0.6), life: rnd(0.8, 1.4), tint: thrown, drag: 1.5, lift: -s * 4.2, alpha: 0.9 });
    for (let i = this.many(9 * fine); i--;) this.put(CLOUD, p, along(up).multiplyScalar(s * rnd(2.4, 3.6)), up, { s0: s * 0.2, s1: s * rnd(0.6, 0.9), life: rnd(1, 1.8), tint: dust, drag: 3, lift: s * 0.15, alpha: 0.5 });
    this.sparks(from, up, s, 16 * fine, 6.5);
    for (let i = this.many(7 * fine); i--;) this.put(CLOUD, from, up.clone().multiplyScalar(s * rnd(0.5, 1.9)).addScaledVector(along(up), s * rnd(0.1, 0.5)), up, { t: -rnd(0.15, 0.9), s0: s * 0.3, s1: s * rnd(0.7, 1.35), life: rnd(2.6, 4.4), heat: 0.45, cool: 3, tint: i % 3 ? SMOKE : SOOT, drag: 0.5, alpha: 0.72 });
  }
  /** Something blows up in the air: fire on every side, burning pieces falling away. */
  burst(p: V, up: V, s: number, fine = 1) {
    this.flash(p, s * 2.1, 0xfff0d2, 0.18, 1.4); this.flash(p, s * 2.2, 0xff8f40, 0.8, 0.6);
    for (let i = this.many(11 * fine); i--;) this.put(CLOUD, p.clone().addScaledVector(any(), s * 0.15), any().multiplyScalar(s * rnd(0.8, 2.6)), up, { s0: s * 0.28, s1: s * rnd(0.7, 1), life: rnd(1, 1.8), heat: rnd(1.1, 1.5), cool: rnd(1.8, 2.8), tint: SOOT, drag: 3.4, lift: s * 0.3, alpha: 0.9 });
    this.sparks(p, up, s, 24 * fine, 7, true);
    for (let i = this.many(6 * fine); i--;) {
      const v = any().multiplyScalar(s * rnd(1, 2.6)), at = p.clone(), size = s * rnd(0.12, 0.2);
      this.jobs.push({ t: rnd(0.9, 1.6), every: 0.05 / this.share, next: 0, run: () => { v.addScaledVector(up, -s * 0.16); at.addScaledVector(v, 0.05); this.put(CLOUD, at, v.clone().multiplyScalar(0.15), up, { s0: size * 0.6, s1: size * 1.7, life: rnd(0.6, 1.1), heat: 1.1, cool: 5, tint: SOOT, alpha: 0.7 }); } });
    }
    for (let i = this.many(8 * fine); i--;) this.put(CLOUD, p, any().multiplyScalar(s * rnd(0.3, 0.9)), up, { t: -rnd(0.1, 0.4), s0: s * 0.4, s1: s * rnd(1, 1.5), life: rnd(1.8, 3), tint: SMOKE, drag: 1.4, alpha: 0.5 });
  }
  /** Water thrown up by something that goes off below it: a white column, and a ring of spray at its foot. */
  fountain(p: V, up: V, s: number, fine = 1) {
    for (let i = this.many(13 * fine); i--;) this.put(CLOUD, p.clone().addScaledVector(along(up), s * rnd(0, 0.18)), up.clone().multiplyScalar(s * rnd(2.4, 7.4)).addScaledVector(along(up), s * rnd(0.1, 0.7)), up, { s0: s * 0.2, s1: s * rnd(0.45, 0.85), life: rnd(1, 1.8), tint: SPRAY, drag: 1.2, lift: -s * 5, alpha: 0.92 });
    for (let i = this.many(8 * fine); i--;) this.put(CLOUD, p, along(up).multiplyScalar(s * rnd(1.4, 2.8)), up, { s0: s * 0.22, s1: s * rnd(0.5, 0.8), life: rnd(0.8, 1.5), tint: SPRAY, drag: 2.6, alpha: 0.6 });
  }
  /** A shell or bullet strikes: a spurt of sparks and dust. */
  hit(p: V, up: V, s: number, wet = false) {
    this.flash(p, s * 1.6, 0xffc27a, 0.14, 2); this.sparks(p, up, s, 8, 6);
    for (let i = this.many(3); i--;) this.put(CLOUD, p, out(up, 0.5).multiplyScalar(s * rnd(0.6, 1.4)), up, { s0: s * 0.2, s1: s * rnd(0.55, 0.85), life: rnd(0.7, 1.3), heat: i ? 0 : 0.9, cool: 6, tint: wet ? SPRAY : DUST, drag: 2.5, alpha: 0.6 });
  }
  /** A gun fires towards `way`. */
  muzzle(p: V, way: V, up: V, s: number) {
    this.flash(p.clone().addScaledVector(way, s * 0.4), s * 1.7, 0xffc87e, 0.12, 2.6);
    for (let i = 0; i < 3; i++) this.put(CLOUD, p.clone().addScaledVector(way, s * 0.25 * i), way.clone().multiplyScalar(s * rnd(2, 4.5)), up, { s0: s * 0.12, s1: s * rnd(0.35, 0.6), life: rnd(0.5, 1.1), heat: 1.3, cool: 12, tint: PALE, drag: 5, alpha: 0.5 });
  }
  /** It goes on burning for `secs`: flames at the foot, a dark column over them. */
  burn(p: V, up: V, s: number, secs: number) {
    this.jobs.push({ t: secs, every: 0.13 / this.share, next: 0, run: () => {
      this.put(CLOUD, p.clone().addScaledVector(along(up), s * rnd(0, 0.35)).addScaledVector(up, s * 0.15), up.clone().multiplyScalar(s * rnd(0.9, 1.6)), up, { s0: s * 0.4, s1: s * 0.16, life: rnd(0.4, 0.75), heat: 1.02, cool: 0.9, tint: SOOT, alpha: 0.95 });
      if (Math.random() < 0.55) this.put(CLOUD, p.clone().addScaledVector(up, s * 0.35), up.clone().multiplyScalar(s * rnd(0.8, 1.2)).addScaledVector(along(up), s * 0.12), up, { s0: s * 0.2, s1: s * rnd(0.7, 1.1), life: rnd(2.2, 3.4), heat: 0.4, cool: 4, tint: SOOT, alpha: 0.65 });
    } });
  }
  /** A bank of smoke of radius `r`, thick at once and then kept up for `secs`. */
  screen(p: (x: number, z: number) => V, up: V, r: number, secs: number, fresh = true) {   // gives back how to end it
    const one = (life: number, t = 0) => { const a = rnd(0, 6.28), d = Math.sqrt(Math.random()) * r * 0.75; this.put(CLOUD, p(Math.cos(a) * d, Math.sin(a) * d), up.clone().multiplyScalar(r * 0.05).addScaledVector(along(up), r * 0.06), up, { t, s0: r * (t > 0 ? 0.5 : 0.25), s1: r * rnd(0.65, 0.85), life, tint: PALE, alpha: 0.7, drag: 0.4 }); };
    for (let i = this.many(16); i--;) one(rnd(3, 6), fresh ? 0 : rnd(0.3, 2));
    const job = { t: secs, every: 0.32 / this.share, next: 0, run: () => one(rnd(4, 6)) }; this.jobs.push(job);
    return () => { job.t = 0; job.run = () => {}; };
  }
  /** The bomb: a second sun, then the fireball climbing on its stem and rolling out into a cap, dust racing off below. */
  nuke(p: V, up: V, s: number) {
    const from = p.clone().addScaledVector(up, s * 0.4), n = (k: number) => Math.max(4, Math.round(k * this.share));
    this.flash(from, s * 4, 0xffffff, 0.5, 1.7); this.flash(from, s * 3.6, 0xffc98a, 2.2, 0.7); this.flash(from.clone().addScaledVector(up, s), s * 3.4, 0xff7a30, 4.5, 0.45);
    for (let i = n(14); i--;) this.put(CLOUD, from.clone().addScaledVector(any(), s * 0.35), out(up, 0.3).multiplyScalar(s * rnd(0.3, 0.9)), up, { s0: s * 0.4, s1: s * rnd(0.9, 1.2), life: rnd(2.6, 4), heat: 1.5, cool: 0.55, tint: SOOT, drag: 1.2, lift: s * 0.75, alpha: 1 });
    for (let i = n(26); i--;) this.put(CLOUD, p, along(up).multiplyScalar(s * rnd(2, 3.4)), up, { t: -rnd(0.1, 0.4), s0: s * 0.25, s1: s * rnd(0.8, 1.2), life: rnd(3, 5.5), heat: 0.3, cool: 3, tint: DUST, drag: 1.5, lift: s * 0.04, alpha: 0.6 });
    // the stem, drawn up behind the ball
    this.jobs.push({ t: 4, every: 0.14 / this.share, next: 0.3, run: () => this.put(CLOUD, p.clone().addScaledVector(along(up), s * 0.12), up.clone().multiplyScalar(s * rnd(0.75, 1.05)), up, { s0: s * 0.28, s1: s * rnd(0.45, 0.6), life: rnd(3.4, 5), heat: 0.7, cool: 1.3, tint: i2(SMOKE, DUST), drag: 0.12, alpha: 0.85 }) });
    // the cap
    for (let i = n(24); i--;) { const w = along(up), k = Math.random(); this.put(CLOUD, from.clone().addScaledVector(up, s * 0.5).addScaledVector(w, s * 0.3 * k), up.clone().multiplyScalar(s * rnd(1.15, 1.45)).addScaledVector(w, s * (0.25 + 0.65 * k)), up, { t: -rnd(0.5, 1.4), s0: s * 0.45, s1: s * rnd(1, 1.35), life: rnd(6, 9), heat: 1.15, cool: 0.62, tint: SMOKE, drag: 0.38, alpha: 0.92 }); }
  }

  /** Before the picture is drawn: move everything on, and lay it out from the furthest to the nearest. */
  update(dt: number, eye: V) {
    for (const j of [...this.jobs]) { j.t -= dt; j.next -= dt; if (j.next <= 0) { j.next += j.every; if (j.next < 0) j.next = 0; j.run(); } if (j.t <= 0) this.jobs.splice(this.jobs.indexOf(j), 1); }
    let hot = 0;
    this.puffs = this.puffs.filter((x) => { x.t += dt; return x.t < x.life; });
    for (const x of this.puffs) {
      if (x.t <= 0) continue;
      if (x.lift) x.v.addScaledVector(x.up, x.lift * dt);
      if (x.drag) x.v.multiplyScalar(Math.exp(-x.drag * dt));
      x.p.addScaledVector(x.v, dt); x.turn += x.spin * dt; x.far = this.view.copy(x.p).sub(eye).lengthSq();
    }
    const live = this.puffs.filter((x) => x.t > 0).sort((a, b) => b.far - a.far), { at, going, tint, a, b } = this.data;
    live.forEach((x, i) => {
      const f = x.t / x.life, heat = x.heat * Math.exp(-x.cool * x.t), size = x.s0 + (x.s1 - x.s0) * (1 - (1 - f) * (1 - f));
      const fade = x.kind === CLOUD ? Math.min(1, x.t / 0.06) * (f < 0.45 ? 1 : 1 - (f - 0.45) / 0.55) : x.kind === SPARK ? 1 - f * f : 1 - f;
      hot = Math.max(hot, heat * fade);
      x.p.toArray(at.array, i * 3); x.v.toArray(going.array, i * 3); tint.setXYZ(i, ...x.tint); a.setXYZW(i, size, x.alpha * fade, heat, x.seed); b.setXYZW(i, x.turn, f, x.kind, 0);
    });
    for (const x of [at, going, tint, a, b]) { x.clearUpdateRanges(); x.addUpdateRange(0, live.length * x.itemSize); x.needsUpdate = true; }
    this.mesh.geometry.instanceCount = live.length; this.mesh.visible = live.length > 0; this.mesh.material.userData.heat = hot;
  }
  clear() { this.puffs = []; this.jobs = []; this.mesh.visible = false; }
  dispose() { this.clear(); this.mesh.geometry.dispose(); this.mesh.material.uniforms.grain.value.dispose(); this.mesh.material.dispose(); }
}
const i2 = (a: Rgb, b: Rgb): Rgb => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
