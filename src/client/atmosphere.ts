// Natural lighting for battlefields: painted sky, sun from local time, image-based ambient light,
// weather (overcast, rain, snow, fog, storms with lightning) and filmic post-processing.
import * as THREE from 'three';
import { KEPT } from './revive';
import { onTouch } from './globe/pace';
import type { Vapour } from './globe/vapour';
import { breath, Glow, shine } from './globe/glow';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { gradeTo, gradeUniforms, type Grade } from './globe/grade';
import { Shafts, type Air } from './shafts';

import type { Conditions, Sky2 } from '../shared/wego/conditions';
export { SKY_LABEL, type Conditions, type Sky2 } from '../shared/wego/conditions';

interface Preset { sun: number; amb: number; fog: number; cloud: number; wet: number }
const PRESET: Record<Sky2, Preset> = {
  clear: { sun: 1, amb: 0.55, fog: 0.012, cloud: 0.12, wet: 0 },
  haze: { sun: 0.75, amb: 0.7, fog: 0.03, cloud: 0.25, wet: 0 },
  overcast: { sun: 0.18, amb: 1.1, fog: 0.035, cloud: 0.85, wet: 0.2 },
  rain: { sun: 0.08, amb: 0.95, fog: 0.06, cloud: 0.95, wet: 1 },
  storm: { sun: 0.04, amb: 0.6, fog: 0.07, cloud: 1, wet: 1 },
  fog: { sun: 0.3, amb: 1.0, fog: 0.16, cloud: 0.4, wet: 0.4 },
  snow: { sun: 0.12, amb: 1.15, fog: 0.07, cloud: 0.9, wet: 0 },
};

/** Sun direction for a local solar hour at a latitude (equinox), y up, north = −z. */
export function sunDirection(hour: number, lat: number) {
  const H = ((hour - 12) / 24) * Math.PI * 2, L = (lat * Math.PI) / 180;
  // east-north-up components of the sun vector
  const up = Math.cos(L) * Math.cos(H);
  const east = -Math.sin(H);
  const north = Math.sin(L) * Math.cos(H) * (lat >= 0 ? -1 : -1);
  return new THREE.Vector3(east, up, -north).normalize();
}

export class Atmosphere {
  readonly sky = dome();
  readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  readonly hemi = new THREE.HemisphereLight(0xbfd8ff, 0x5a4a38, 0.5);
  readonly moon = new THREE.DirectionalLight(0xa3b8ff, 0);
  /** Phones draw the scene straight to the screen: corner shade costs them more than the battle itself. */
  private plain = onTouch();
  private frame = 0;
  private composer: EffectComposer;
  private glow = new Glow();
  private ao: GTAOPass;
  /** Everything is drawn with this once more for the shade in corners and the depth that smoke needs. */
  get normals(): THREE.Material { return (this.ao as unknown as { normalMaterial: THREE.Material }).normalMaterial; }
  private shafts = new Shafts();
  private air: Air = { light: this.sun, mist: 0, gaps: 0, flash: 0, fires: null };
  private grade: Grade = { low: [0, 0, 0], high: [0, 0, 0], mix: [0, 0, 0] };
  private pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private clouds: THREE.Mesh;
  private precip: THREE.Points | THREE.LineSegments | null = null;
  private flash = 0;
  private time = 0;
  private fill = 0;   // the sky's light without lightning
  private nextFlash = 3;
  private cond: Conditions | null = null;
  private marks = 1;   // identification lamps: brighter the worse one sees
  night = 0;
  wet = 0;
  /** Out at sea there is no dark land below the horizon, but water that shows the sky. */
  atSea = false;

  constructor(private scene: THREE.Scene, private renderer: THREE.WebGLRenderer, private camera: THREE.PerspectiveCamera, fieldSize: number) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    scene.add(this.sky);
    const half = fieldSize * 0.62;
    this.sun.castShadow = true;
    Object.assign(this.sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 0.5, far: 80 });
    this.sun.shadow.mapSize.setScalar(this.plain ? 2048 : 4096);
    if (this.plain) renderer.shadowMap.autoUpdate = false;   // redrawn every third frame (render)
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.02; this.sun.shadow.radius = 3;
    this.moon.shadow.copy(this.sun.shadow); this.moon.shadow.intensity = 0.4;
    scene.add(this.sun, this.sun.target, this.hemi, this.moon);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.clouds = cloudLayer(fieldSize);
    scene.add(this.clouds);
    // post-processing: ambient occlusion grounds every object
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));
    this.ao = new GTAOPass(scene, camera, 1, 1);
    this.ao.blendIntensity = 0.85;
    this.ao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.5, thickness: 1.5, scale: 1 });
    // flames, labels and marks are no solid boards that could throw shade
    const ao = this.ao as unknown as { overrideVisibility(): void }, hide = ao.overrideVisibility.bind(ao);
    ao.overrideVisibility = () => { hide(); scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if ((o as THREE.Sprite).isSprite || m?.depthTest === false || m?.blending === THREE.AdditiveBlending || m?.userData?.shines) o.visible = false; }); };
    this.composer.addPass(this.ao);
    this.composer.addPass(new AirPass((to) => { this.smoke?.mesh.layers.enable(0); this.smoke?.over(renderer, camera, this.ao.depthTexture, to); }));
    this.composer.addPass(new AirPass((to, dt) => this.shafts.draw(renderer, camera, this.ao.depthTexture, to, this.air, dt)));
    this.composer.addPass(new OutputPass());
  }

  private out = { to: new THREE.Vector3(), sun: new THREE.Color(), sky: new THREE.Color() };
  private dull = new THREE.Color();
  /** The light of the hour, for smoke and dust. */
  daylight() {
    const l = this.night > 0.5 ? this.moon : this.sun, o = this.out;
    o.to.copy(l.position).normalize(); o.sun.copy(l.color).multiplyScalar(l.intensity / Math.PI); o.sky.copy(this.hemi.color).multiplyScalar(this.hemi.intensity / Math.PI + 0.12 * (1 - this.night) + 0.03 + this.flash * 0.3);
    // by moonlight smoke has next to no colour
    for (const c of [o.sun, o.sky]) c.lerp(this.dull.setScalar(c.r * 0.3 + c.g * 0.5 + c.b * 0.2), this.night * 0.6); o.sun.multiplyScalar(1 - this.night * 0.35);
    return o;
  }
  /** Fire and smoke on this field. */
  smoke: Vapour | null = null;
  /** What burns in this group lights up the air. */
  set fires(g: THREE.Object3D) { this.air.fires = g; }

  setSize(w: number, h: number) { if (this.plain) return; this.composer.setSize(w, h); this.ao.setSize(w, h); }

  set(c: Conditions) {
    this.cond = c;
    const p = PRESET[c.sky];
    const dir = sunDirection(c.hour, c.lat);
    const elev = Math.asin(Math.max(-1, Math.min(1, dir.y)));
    const day = THREE.MathUtils.smoothstep(elev, -0.1, 0.12);          // 0 night … 1 day
    const golden = 1 - THREE.MathUtils.smoothstep(elev, 0.02, 0.45);  // low sun → warm light
    this.night = 1 - day;
    this.wet = p.wet;
    this.marks = 0.75 + this.night * 0.75 + (1 - this.night) * (p.cloud * 0.3 + (c.sky === 'fog' ? 0.5 : 0));
    // direct sun: warm when low, dimmed by cloud
    this.sun.position.copy(dir.clone().multiplyScalar(30));
    this.sun.target.position.set(0, 0, 0);
    this.sun.color.setRGB(1, 0.95 - golden * 0.42, 0.88 - golden * 0.7, THREE.SRGBColorSpace);
    // over the sea the sun is a touch more golden and the shade colder: the two tell steel's sides apart
    if (this.atSea) this.sun.color.multiply(new THREE.Color(1.04, 0.97, 0.86));
    this.sun.intensity = (this.atSea ? 3.75 : 3.4) * p.sun * Math.max(day, Math.min(1, golden * 0.9) * THREE.MathUtils.smoothstep(elev, -0.05, 0.03));
    this.sun.castShadow = p.sun * day > 0.05;
    // moonlight at night, always from well up: skimming the ground it would leave the units in the dark
    this.moon.position.set(-dir.x * 30, Math.max(26, -dir.y * 30), -dir.z * 30);
    this.moon.intensity = 1.9 * this.night * (1 - p.cloud * 0.55);
    this.moon.castShadow = !this.plain && !this.sun.castShadow && this.night > 0.5 && p.cloud < 0.9;
    // the air: clear at noon, misty when the sun is low; beams where the cloud is torn
    this.air.light = this.night > 0.5 ? this.moon : this.sun;
    this.air.mist = Math.min(0.035, p.fog * 0.5) + golden * day * 0.07 * (1 - p.cloud * 0.6) + this.night * 0.013;
    this.air.gaps = c.sky === 'clear' ? 0.75 : c.sky === 'haze' ? 0.9 : c.sky === 'fog' ? 0.7 : 0.4;
    this.grade = gradeOf(c.sky, golden * day, this.night);
    // sky fill
    this.fill = this.hemi.intensity = p.amb * 0.4 * (0.15 + day * 0.85) + this.night * (0.7 + p.cloud * 0.75);   // nights stay readable, cloudy ones too
    this.hemi.color.setHSL(0.6 - day * 0.02, 0.35 - p.cloud * 0.25 + this.night * 0.2, 0.75 * (0.7 + day * 0.3));
    this.hemi.groundColor.setHSL(0.08, 0.3, 0.25 * (0.8 + day * 0.2));
    if (this.atSea) { this.hemi.color.lerp(new THREE.Color(0x7fb2f0), 0.45 * day * (1 - p.cloud * 0.7)); this.hemi.groundColor.set(0x1d4a5e).multiplyScalar(0.25 + day * 0.6); }
    // golden hour: warm bounce light from a low sun
    if (day > 0.05) this.hemi.color.lerp(new THREE.Color(0xffb27a), golden * 0.45 * (1 - p.cloud));
    // fog takes the colour of the horizon
    const fogCol = new THREE.Color().setHSL(0.58 - golden * 0.5 * day * (1 - p.cloud), 0.25 * (1 - p.cloud * 0.6), (0.68 - p.cloud * 0.2) * (0.17 + day * 0.83));
    if (golden > 0.3 && day > 0.05) fogCol.lerp(new THREE.Color(0xe39a6a), golden * 0.5 * (1 - p.cloud));
    this.scene.fog = new THREE.FogExp2(fogCol, p.fog);
    this.renderer.toneMappingExposure = 1;
    (this.clouds.material as THREE.MeshLambertMaterial).opacity = p.cloud * 0.85;
    (this.clouds.material as THREE.MeshLambertMaterial).color.setScalar(0.25 + day * 0.75 - (c.sky === 'storm' ? 0.35 : 0));
    // image-based lighting from the sky itself
    this.envRT?.dispose();
    // calibrated low-dynamic-range sky for image-based light (the physical sky shader is far too bright for IBL)
    const envScene = new THREE.Scene();
    const zen = new THREE.Color().setHSL(0.6, 0.55 * (1 - p.cloud * 0.8), 0.55 * (0.15 + day * 0.85));
    const hor = new THREE.Color().copy(fogCol);
    const gnd = this.atSea ? new THREE.Color(0x0b2f42).multiplyScalar(0.12 + day * 0.88) : new THREE.Color().setHSL(0.09, 0.25, 0.22 * (0.1 + day * 0.9));
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: { zen: { value: zen }, hor: { value: hor }, gnd: { value: gnd }, sun: { value: dir }, sunCol: { value: this.sun.color.clone().multiplyScalar(p.sun * day * 3) } },
      vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 zen, hor, gnd, sun, sunCol; varying vec3 d; void main(){ vec3 c = d.y > 0.0 ? mix(hor, zen, pow(d.y, 0.6)) : mix(hor, gnd, pow(-d.y, 0.4)); c += sunCol * (pow(max(dot(d, sun), 0.0), 64.0)${this.atSea ? ' + 5.0 * pow(max(dot(d, sun), 0.0), 700.0) + 0.6 * pow(max(dot(vec3(d.x, -d.y, d.z), sun), 0.0), 40.0) * step(d.y, 0.0)' : ''}); gl_FragColor = vec4(c, 1.0); }`,
    })));
    const u = this.sky.material.uniforms;
    (u.zen.value as THREE.Color).copy(zen).lerp(new THREE.Color(0x2f6fc4), 0.35 * day * (1 - p.cloud)); (u.hor.value as THREE.Color).copy(hor).lerp(new THREE.Color(0x9cc8f0), 0.7 * day * (1 - golden) * (1 - p.cloud)); (u.sun.value as THREE.Vector3).copy(dir); (u.sunCol.value as THREE.Color).copy(this.sun.color).multiplyScalar(p.sun * day);
    u.night.value = this.night * (1 - p.cloud);
    this.envRT = this.pmrem.fromScene(envScene, 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = (this.atSea ? 0.8 : 0.5) + this.night * (this.atSea ? 1.2 : 1.5);   // armour lives on what it reflects
    // precipitation
    if (this.precip) { this.scene.remove(this.precip); this.precip.geometry.dispose(); this.precip = null; }
    if (c.sky === 'rain' || c.sky === 'storm') this.precip = rain((c.sky === 'storm' ? 9000 : 6000) / (this.plain ? 2 : 1));
    if (c.sky === 'snow') this.precip = snow(this.plain ? 3500 : 7000);
    if (this.precip) this.scene.add(this.precip);
  }

  /** Per-frame: drift clouds, animate rain/snow around the camera, lightning. */
  render(dt: number) {
    const c = this.cond;
    this.clouds.position.x = (this.clouds.position.x + dt * 0.08) % 6;
    if (this.precip) {
      const pos = this.precip.geometry.attributes.position as THREE.BufferAttribute;
      const snowy = c?.sky === 'snow', fall = snowy ? 0.9 : 14, step = this.precip instanceof THREE.LineSegments ? 2 : 1;
      const cx = this.camera.position.x, cz = this.camera.position.z;
      for (let i = 0; i < pos.count; i += step) {
        let y = pos.getY(i) - fall * dt, x = pos.getX(i) + (snowy ? Math.sin(y * 3 + i) * dt * 0.3 : -dt * 1.2);
        let z = pos.getZ(i);
        if (y < -0.5) { y += 9; x = cx + (Math.random() - 0.5) * 16; z = cz + (Math.random() - 0.5) * 16; }
        pos.setXYZ(i, x, y, z);
        if (step === 2) pos.setXYZ(i + 1, x + 0.03, y + 0.22, z);
      }
      pos.needsUpdate = true;
    }
    if (c?.sky === 'storm') {
      this.nextFlash -= dt;
      if (this.nextFlash <= 0) { this.flash = 1; this.nextFlash = 2.5 + Math.random() * 6; }
      this.flash = Math.max(0, this.flash - dt * 5);
      this.hemi.intensity = this.fill + this.flash * this.flash * 4 * (Math.random() < 0.7 ? 1 : 0.3);
    }
    this.time += dt; shine.marks.value = this.marks * breath(this.time);
    shine.lamps.value = 0.5 + this.night * 2.2 + (1 - this.night) * this.wet; gradeTo(this.grade); this.air.flash = this.flash * this.flash;
    shine.live.value = 0; shine.halo.value = 1; try { this.draw(dt); } finally { shine.halo.value = 0; }
  }
  private draw(dt: number) {
    if (!this.plain) { this.smoke?.mesh.layers.disable(0); this.composer.render(dt); this.glow.draw(this.renderer, this.scene, this.camera, 0.5 + this.night * 0.35); return; }
    if (this.frame++ % 3 === 0) this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
    // at a clear noon there is nothing in the air to see: a phone saves itself the work
    const air = this.air.mist > 0.018 || this.air.flash > 0.02 ? (depth: THREE.Texture) => this.shafts.draw(this.renderer, this.camera, depth, null, this.air, dt) : undefined;
    this.glow.draw(this.renderer, this.scene, this.camera, 0.5 + this.night * 0.35, air);
  }

  dispose() { this.envRT?.dispose(); this.pmrem.dispose(); this.composer.dispose(); this.glow.dispose(); this.shafts.dispose(); }
}

/** The lit air, laid over the picture while its light still has its full range. */
class AirPass extends Pass {
  constructor(private lay: (to: THREE.WebGLRenderTarget, dt: number) => void) { super(); this.needsSwap = false; }
  render(_r: THREE.WebGLRenderer, _write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget, dt: number) { this.lay(read, dt); }
}

/** How the picture is graded: amber lights over teal shade when the sun is low, steel under cloud, blue at night. */
function gradeOf(sky: Sky2, golden: number, night: number): Grade {
  const look = (low: number[], high: number[], mix: number[]) => [...low, ...high, ...mix];
  const noon: Record<Sky2, number[]> = {
    clear: look([-0.015, 0.004, 0.025], [0.035, 0.015, -0.03], [0.2, 0.16, 0]),
    haze: look([0.012, 0.008, -0.004], [0.05, 0.02, -0.05], [0.12, 0.04, 0.01]),
    overcast: look([-0.012, 0.004, 0.018], [-0.015, 0.003, 0.015], [0.1, -0.08, 0.01]),
    rain: look([-0.018, 0.008, 0.024], [-0.03, 0.005, 0.02], [0.08, -0.12, 0.02]),
    storm: look([-0.02, 0.008, 0.032], [-0.04, 0.005, 0.035], [0.06, -0.15, 0.03]),
    fog: look([0, 0.004, 0.012], [-0.01, 0.003, 0.012], [0.08, -0.1, 0.02]),
    snow: look([-0.015, 0.002, 0.03], [-0.015, 0.003, 0.02], [0.16, -0.06, 0]),
  };
  const low = look([-0.02, 0.008, 0.035], [0.025, 0.01, -0.02], [0.1, 0.12, 0.025]), dark = look([-0.012, 0.004, 0.03], [0.02, 0.005, 0], [0, 0.12, 0.035]);
  const clear = sky === 'clear' || sky === 'haze' ? 1 : 0.3, g = noon[sky].map((x, i) => { const d = x + (low[i] - x) * golden * clear; return d + (dark[i] - d) * night; });
  return { low: [g[0], g[1], g[2]], high: [g[3], g[4], g[5]], mix: [g[6], g[7], g[8]] };
}

/** The sky as it is painted: deep above, pale at the horizon, a glow round the sun, stars at night. */
function dome() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(450, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { zen: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sun: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, night: { value: 0 }, mirrored: { value: false }, ...gradeUniforms },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 zen, hor, sun, sunCol; uniform float night; uniform bool mirrored; varying vec3 d;
      float dot3(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      void main(){ vec3 v = normalize(d); vec3 c = mix(hor, zen, pow(clamp(v.y, 0.0, 1.0), 0.5)); float s = max(dot(v, sun), 0.0);
        c += sunCol * (pow(s, 900.0) * 4.0 + pow(s, 24.0) * 0.22);
        vec3 g = floor(v * 160.0), at = fract(v * 160.0) - 0.5; float bright = dot3(g + 7.0);
        if (!mirrored) c += night * step(0.9945, dot3(g)) * smoothstep(0.03, 0.35, v.y) * (0.25 + bright * bright * 1.1) * smoothstep(0.3, 0.06, length(at));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  // stars are too small for the waves to show
  m.onBeforeRender = (_r, scene) => { const u = m.material.uniforms.mirrored, now = !!scene.userData.mirrored; if (u.value !== now) { u.value = now; m.material.uniformsNeedUpdate = true; } };
  m.renderOrder = -10; m.frustumCulled = false; return m;
}

function cloudLayer(size: number) {
  const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d', KEPT)!;
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * S, y = Math.random() * S, r = 10 + Math.random() * 60;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    for (const dx of [0, -S, S]) for (const dy of [0, -S, S]) { ctx.save(); ctx.translate(dx, dy); ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.restore(); }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(3, 3);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size * 30, size * 30), new THREE.MeshLambertMaterial({ map: tex, alphaMap: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 40;
  return m;
}

function rain(count: number) {
  const pos = new Float32Array(count * 6);
  for (let i = 0; i < count; i++) {
    const x = (Math.random() - 0.5) * 16, y = Math.random() * 9, z = (Math.random() - 0.5) * 16;
    pos.set([x, y, z, x + 0.03, y + 0.22, z], i * 6);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xaab8c8, transparent: true, opacity: 0.35, depthWrite: false }));
}

function snow(count: number) {
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) pos.set([(Math.random() - 0.5) * 16, Math.random() * 9, (Math.random() - 0.5) * 16], i * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.035, transparent: true, opacity: 0.85, depthWrite: false }));
}
