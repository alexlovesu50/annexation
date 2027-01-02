// Light that spills over: lamps, lit windows, exhausts, fire and flashes shine into the air round them. Only what gives
// light itself does so, never bright paint or a gleam on steel: those things alone are drawn once more, small, in front
// of a black world that hides what stands behind it, softened over ever wider circles and laid over the picture.
import * as THREE from 'three';
import { onTouch } from './pace';

/** Shared by every material that can shine: draw the light alone, how strong lamps burn now (day or night), and
 *  how strong the lamps in a nation's own colour do. `live`: 0 from afar … 1 close by, where rooms are lit,
 *  streets are busy and small things show; `clock`: seconds, for what changes there. `halo`: on a battlefield every unit is edged with a thin light in
 *  its nation's colour, which mist does not swallow (finish.ts); 0 on the globe. */
export const shine = { glowOnly: { value: 0 }, lamps: { value: 1 }, marks: { value: 1 }, halo: { value: 0 }, live: { value: 0 }, clock: { value: 0 } };
/** Identification lamps swell and fade slowly, as if breathing; they never blink. */
export const breath = (seconds: number) => 0.86 + 0.14 * Math.sin(seconds * 1.7);

/** Make a patched material able to show its light alone. Call it last, on the finished shader. */
export function lit(m: THREE.Material, s: { fragmentShader: string; uniforms: Record<string, { value: unknown }> }) {
  Object.assign(s.uniforms, shine); m.userData.lit = true;
  // what shines is known before the lamps and the sun are worked out: that, the dearest part, is left out then
  const f = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float glowOnly, lamps, marks, halo, live, clock;')
    .replace(/#include <lights_(physical|lambert)_fragment>/, 'if (glowOnly > 0.5) { gl_FragColor = vec4(totalEmissiveRadiance, 1.0); return; }\n$&'), end = f.lastIndexOf('}');
  s.fragmentShader = f.slice(0, end) + '  if (glowOnly > 0.5) gl_FragColor = vec4(totalEmissiveRadiance, 1.0);\n' + f.slice(end);
}

/** All in a scene that is drawn again for its light alone, for building programs (ready.ts). */
export const shining = (scene: THREE.Scene) => ({
  traverseVisible() {},   // its lamps are the scene's
  traverse(f: (o: THREE.Object3D) => void) { scene.traverse((o) => { const m = (o as THREE.Mesh).material; if (m && (Array.isArray(m) ? m : [m]).every((x) => x.userData.lit || (x.blending === THREE.AdditiveBlending && !(x as THREE.ShaderMaterial).isShaderMaterial))) f(o); }); },
}) as unknown as THREE.Object3D;

const black = new THREE.MeshBasicMaterial({ color: 0, fog: false, side: THREE.DoubleSide });
const TO = { vertexShader: 'varying vec2 at; void main(){ at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', depthTest: false, depthWrite: false };
const flat = (fragmentShader: string, more: Partial<THREE.ShaderMaterialParameters> = {}) => new THREE.ShaderMaterial({ ...TO, ...more, uniforms: { from: { value: null }, step: { value: new THREE.Vector2() }, k: { value: 1 } }, fragmentShader: 'uniform sampler2D from; uniform vec2 step; uniform float k; varying vec2 at;\n' + fragmentShader });
const WIDER = 'vec3 wide() { vec3 c = vec3(0.0); for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) c += texture2D(from, at + step * vec2(i, j)).rgb * (i == 0 ? 2.0 : 1.0) * (j == 0 ? 2.0 : 1.0); return c / 16.0; }\n';

/** Whether anything shines by its own colour now. */
function burning(o: THREE.Object3D, glows: boolean): boolean {
  if (!o.visible) return false;
  glows = o.userData.glows ?? glows;
  const m = (o as THREE.Mesh).material as THREE.Material | undefined;
  return (glows && (m?.userData?.shines ? m.userData.heat > 0.05 : m?.blending === THREE.AdditiveBlending && m.opacity > 0.02)) || o.children.some((c) => burning(c, glows));
}

export class Glow {
  private source: THREE.WebGLRenderTarget;
  private small: THREE.WebGLRenderTarget[];
  private size = new THREE.Vector2();
  private warm = 0;
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private stage = new THREE.Scene();
  private eye = new THREE.Camera();
  // the first step down also tames single glaring points, which would flicker as the picture moves
  private down = flat('void main(){ vec3 c = vec3(0.0); for (int i = 0; i < 4; i++) { vec2 o = vec2(i % 2 == 0 ? -1.0 : 1.0, i < 2 ? -1.0 : 1.0); c += min(texture2D(from, at + step * o).rgb, vec3(6.0)); } gl_FragColor = vec4(c * 0.25, 1.0); }');
  private up = flat(WIDER + 'void main(){ gl_FragColor = vec4(wide() * k, 1.0); }', { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  // laid on like light on film: it brightens the dark most and never burns out what is bright already
  private over = flat(WIDER + 'void main(){ vec3 c = 1.0 - exp(-wide() * k); gl_FragColor = vec4(pow(c, vec3(1.0 / 1.6)), 1.0); }', { blending: THREE.CustomBlending, blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.OneFactor });

  /** `deep`: remember how far everything is, for the air that lies over it (always on phones). */
  constructor(deep = onTouch()) {
    const o = { type: THREE.HalfFloatType, depthBuffer: false };
    this.source = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: onTouch() ? 0 : 2, depthTexture: deep ? new THREE.DepthTexture(2, 2) : null });
    this.small = Array.from({ length: onTouch() ? 4 : 5 }, () => new THREE.WebGLRenderTarget(2, 2, o));
    this.quad.frustumCulled = false; this.stage.add(this.quad);
  }

  /** `air`: wants to know how far things are, and is called before the light is laid on.
   *  After the picture itself, over it. Things marked `glows` shine by their own colour (fire, sparks, street lamps). */
  draw(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, strength: number, air?: (depth: THREE.Texture) => void) {
    // a phone does this only while something burns or it is night: by day its lamps are too faint to spill over
    const light = onTouch(), share = light ? 0.3 : 0.5;
    if (light) {
      this.warm = Math.max(0, Math.min(1, this.warm + (shine.lamps.value > 1 || burning(scene, false) ? 0.2 : -0.06)));
      if (!this.warm && !air) return;
      strength *= this.warm;
    }
    renderer.getDrawingBufferSize(this.size).multiplyScalar(share).ceil();
    if (this.source.width !== this.size.x || this.source.height !== this.size.y) {
      this.source.setSize(this.size.x, this.size.y);
      this.small.forEach((t, i) => t.setSize(Math.max(2, this.size.x >> (i + 1)), Math.max(2, this.size.y >> (i + 1))));
    }
    const gone: THREE.Object3D[] = [], dark: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [];
    const sort = (o: THREE.Object3D, glows: boolean) => {
      if (!o.visible) return;
      glows = o.userData.glows ?? glows;
      const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (mat) {
        const l = Array.isArray(mat) ? mat : [mat];
        if (glows && (l[0].blending === THREE.AdditiveBlending || l[0].userData.shines)) { /* shines */ }
        else if (!(o as THREE.Mesh).isMesh || l.some((m) => m.transparent || !m.depthWrite)) { gone.push(o); if (!o.children.length) return; }
        else if (l[0].userData.dim) { gone.push(o); if (!o.children.length) return; }   // leaves and rivers: they hold no light and hide none
        else if (light && (o as THREE.InstancedMesh).isInstancedMesh && !l[0].userData.lit) gone.push(o);   // woods hide little, and cost a phone much
        else if (!l.every((m) => m.userData.lit)) dark.push([o as THREE.Mesh, mat]);
      }
      for (const c of o.children) sort(c, glows);
    };
    for (const c of scene.children) sort(c, false);
    for (const o of gone) o.layers.disable(0);
    for (const [o] of dark) o.material = black;
    const was = renderer.getRenderTarget(), color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha(), back = scene.background, shade = renderer.shadowMap.autoUpdate, fresh = renderer.shadowMap.needsUpdate, clears = renderer.autoClear;
    scene.background = null; renderer.shadowMap.autoUpdate = renderer.shadowMap.needsUpdate = false; shine.glowOnly.value = 1;
    renderer.setRenderTarget(this.source); renderer.setClearColor(0, 1); renderer.clear(); renderer.render(scene, camera);
    shine.glowOnly.value = 0; scene.background = back; renderer.shadowMap.autoUpdate = shade; renderer.shadowMap.needsUpdate = fresh;
    for (const o of gone) o.layers.enable(0);
    for (const [o, m] of dark) o.material = m;

    if (air && this.source.depthTexture) { renderer.setRenderTarget(was); air(this.source.depthTexture); }
    if (light && !this.warm) { renderer.setClearColor(color, alpha); renderer.setRenderTarget(was); return; }
    renderer.autoClear = false;
    const pass = (m: THREE.ShaderMaterial, from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget | null, k = 1, reach = 1) => {
      m.uniforms.from.value = from.texture; m.uniforms.step.value.set(reach / from.width, reach / from.height); m.uniforms.k.value = k;
      this.quad.material = m; renderer.setRenderTarget(to); renderer.render(this.stage, this.eye);
    };
    this.small.forEach((t, i) => pass(this.down, i ? this.small[i - 1] : this.source, t));
    for (let i = this.small.length - 1; i > 0; i--) pass(this.up, this.small[i], this.small[i - 1], 0.85);
    pass(this.over, this.small[0], was, strength);
    renderer.autoClear = clears; renderer.setClearColor(color, alpha); renderer.setRenderTarget(was);
  }
  dispose() { this.source.depthTexture?.dispose(); this.source.dispose(); for (const t of this.small) t.dispose(); this.quad.geometry.dispose(); for (const m of [this.down, this.up, this.over]) m.dispose(); }
}
