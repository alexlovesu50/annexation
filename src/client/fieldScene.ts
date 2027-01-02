// Shared 3D scene for the real-terrain battlefield: terrain, water, vegetation, towns, sky and weather, camera.
// Used by the battlefield preview and by the WEGO battle screen.
import { coverMap, onTouch } from './globe/pace';
import { built } from './globe/ready';
import * as THREE from 'three';
import { KEPT, watchContext } from './revive';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Cover, type Battlefield } from '../shared/battlefield';
import { isSea } from '../shared/map';
import { buildScatter, buildTerrain, buildWater } from './battlefield3d';
import { terrainSheet } from './terrainMap';
import { Atmosphere, type Conditions } from './atmosphere';
import { Wakes } from './wake';

export interface FieldScene {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  renderer: THREE.WebGLRenderer;
  atmo: Atmosphere;
  size: number;                                       // field width in world units (km)
  heightAt: (x: number, z: number) => number;
  /** Height of the sea's surface, where the field has any. */
  sea: number | null;
  setConditions: (c: Conditions) => void;
  /** Battle metres (x east, y south from the north-west corner) to a world point on the ground. */
  toWorld: (x: number, y: number, lift?: number) => THREE.Vector3;
  /** Ground point under the screen position, in battle metres. */
  pick: (clientX: number, clientY: number) => [number, number] | null;
  /** The planning map over the ground: without woods and houses, which would hide its colours. */
  setMap: (on: boolean) => void;
  onFrame: (fn: (dt: number, t: number) => void) => void;
  /** What moves on the water leaves behind, and how high the water stands at a place over the level of the sea. */
  wakes: Wakes | null;
  wave: (x: number, z: number) => number;
  dispose: () => void;
}

/** A lamp seen from afar: a round point. */
function spot() {
  const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d', KEPT)!, g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, '#fff'); g.addColorStop(0.35, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c);
}

/** How high the waves run and how much of them breaks, by the weather. */
const SEAS: Record<Conditions['sky'], [number, number]> = { clear: [1, 0.3], haze: [0.85, 0.2], overcast: [1.25, 0.45], rain: [1.55, 0.65], storm: [2.3, 1], fog: [0.6, 0.05], snow: [1.2, 0.4] };
export function createFieldScene(el: HTMLElement, field: Battlefield, cond: Conditions, rebuild: () => void, sky = false): FieldScene {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.debug.checkShaderErrors = import.meta.env.DEV;   // asking for errors waits for each shader in turn
  renderer.setPixelRatio(Math.min(onTouch() ? 1.6 : 2, devicePixelRatio));
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 1000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.maxPolarAngle = 1.35; controls.minDistance = 0.6; controls.maxDistance = 26;
  const size = (field.n * field.cell) / 1000;
  const atmo = new Atmosphere(scene, renderer, camera, size); atmo.atSea = isSea(field.tile);
  const { terrain, heightAt, base, minH } = buildTerrain(field);
  scene.add(terrain);

  // lit windows and street lamps: invisible by day, glowing at night
  const lampPos: number[] = [];
  for (let k = 0; k < field.cover.length; k++) if (field.cover[k] === Cover.Urban || (field.cover[k] === Cover.Road && k % 5 === 0)) {
    const i = k % field.n, j = Math.floor(k / field.n);
    for (let q = 0; q < (field.cover[k] === Cover.Urban ? 4 : 1); q++) {
      const x = (i / (field.n - 1) - 0.5) * size + (((k * 7 + q * 13) % 11) / 11 - 0.5) * 0.1, z = (j / (field.n - 1) - 0.5) * size + (((k * 5 + q * 17) % 13) / 13 - 0.5) * 0.1;
      lampPos.push(x, heightAt(x, z) + 0.02, z);
    }
  }
  const lampGeo = new THREE.BufferGeometry(); lampGeo.setAttribute('position', new THREE.Float32BufferAttribute(lampPos, 3));
  const lampMat = new THREE.PointsMaterial({ map: spot(), fog: false, color: new THREE.Color(0xffc879).multiplyScalar(2), size: 0.035, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const lamps = new THREE.Points(lampGeo, lampMat); lamps.userData.glows = true; scene.add(lamps);
  const woods = buildScatter(field, heightAt), windows = woods.userData.windows as THREE.MeshStandardMaterial;
  const terrainMat = terrain.material as THREE.MeshStandardMaterial;
  let now = cond;
  const setConditions = (c: Conditions) => {
    now = c;
    atmo.set(c);
    if (water) water.weather(...SEAS[c.sky], 1 + atmo.night * 0.6);
    lampMat.opacity = Math.min(1, atmo.night * 1.4); windows.emissiveIntensity = 0.12 + atmo.night * 1.3;
    terrainMat.roughness = 0.93 - atmo.wet * 0.45;
    terrainMat.color.setScalar(1 - atmo.wet * 0.18);
  };
  const water = buildWater(field, minH, isSea(field.tile)), wakes = water && !sky ? new Wakes(water.state, water.level) : null;
  if (water) scene.add(water.mesh); if (wakes) scene.add(wakes.mesh);
  setConditions(cond);
  scene.add(woods);
  if (field.entry && !sky) scene.add(entryStrip(field, size, (x, z) => (isSea(field.tile) ? water!.level + 0.02 : heightAt(x, z) + 0.4)));

  const eb = ((field.entry?.bearing ?? 180) * Math.PI) / 180; // camera behind the attackers, looking at the defence
  camera.position.set(Math.sin(eb) * 9, 7, -Math.cos(eb) * 9);
  controls.target.set(0, base, 0);

  // over water things are on its surface, not on the ground below it
  const surface = (x: number, z: number) => Math.max(heightAt(x, z), water?.level ?? -Infinity);
  const toWorld = (x: number, y: number, lift = 0) => {
    const wx = x / 1000 - size / 2, wz = y / 1000 - size / 2;
    return new THREE.Vector3(wx, surface(wx, wz) + lift, wz);
  };
  let sheet: THREE.Mesh | null = null;
  const setMap = (on: boolean) => {
    if (on && !sheet) scene.add(sheet = terrainSheet(field, terrain.geometry, onTouch() ? 4 : 8));
    if (sheet) sheet.visible = on;
    woods.visible = !on;
  };
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const pick = (cx: number, cy: number): [number, number] | null => {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    // the sea is level to the finger, whatever its waves do
    const land = ray.intersectObject(terrain, false)[0], o = ray.ray.origin, w = ray.ray.direction, far = water && w.y < -1e-4 ? (water.level - o.y) / w.y : Infinity;
    const hit = land && land.distance < far ? land : far < 1e4 && far > 0 ? { point: ray.ray.at(far, new THREE.Vector3()) } : null;
    if (!hit) return null;
    const at = (v: number) => Math.max(0, Math.min(size * 1000, (v + size / 2) * 1000));   // the sea goes on beyond the field
    return [at(hit.point.x), at(hit.point.z)];
  };

  const resize = () => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h); atmo.setSize(w, h); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix(); };
  resize();
  const ro = new ResizeObserver(resize); ro.observe(el);
  const frames: ((dt: number, t: number) => void)[] = [];
  // the light of the sky is drawn on the graphics card itself: do it again after a loss
  const unwatch = watchContext(renderer, [], () => setConditions(now), rebuild);
  let raf = 0, gone = false;
  const t0 = performance.now();
  let last = t0;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    coverMap(120);   // the globe lies hidden under the battle
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
    const t = (now - t0) / 1000;
    water?.tick(t);
    for (const f of frames) f(dt, t);
    controls.update(); water?.reflect(renderer, scene, camera, woods); atmo.render(dt);
  };
  // what the caller puts on the field right away is built along with the ground
  Promise.resolve().then(() => built(renderer, scene, camera, true, () => gone)).then(() => { if (!gone) loop(); });
  if (import.meta.env.DEV) (window as unknown as { __bf: unknown }).__bf = { atmo, scene, renderer, camera, controls, water, wakes };
  return {
    scene, camera, controls, renderer, atmo, size, heightAt, sea: water?.level ?? null, wakes, wave: (x, z) => water?.height(x, z) ?? 0, setConditions, toWorld, pick, setMap,
    onFrame: (fn) => frames.push(fn),
    dispose: () => { gone = true; cancelAnimationFrame(raf); unwatch(); ro.disconnect(); controls.dispose(); atmo.dispose(); water?.dispose(); wakes?.dispose(); renderer.dispose(); renderer.forceContextLoss(); el.removeChild(renderer.domElement); },
  };
}

function entryStrip(f: Battlefield, size: number, heightAt: (x: number, z: number) => number) {
  const half = size / 2, d = 1.2;
  const side = f.entry!.side;
  const w = side === 'N' || side === 'S' ? size : d, h = side === 'N' || side === 'S' ? d : size;
  const x = side === 'E' ? half - d / 2 : side === 'W' ? -half + d / 2 : 0, z = side === 'S' ? half - d / 2 : side === 'N' ? -half + d / 2 : 0;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.18, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, heightAt(x, z), z); m.userData.unmirrored = true;
  return m;
}
