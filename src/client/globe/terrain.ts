// The ground seen from near by: real mountains that stand up from the globe, drawn in squares of 15 degrees, finer the
// nearer they are. From afar only the smooth globe (ground.ts) is drawn. The heights come from assets/earth/relief.jpg
// (scripts/build-relief.ts), which is level wherever a town stands; whatever stands on the ground asks `rise` how high.
import * as THREE from 'three';
import { KEPT, retry } from '../revive';
import { onTouch } from './pace';

/** The highest mountain, in globe radii: about ten times what it would be, or it could not be seen. */
export const RISE = 0.0135;
const TOP = 78, FOOT = -57, SPAN = TOP - FOOT, STEP = 15, W = 2048, H = 768;
const plain = () => { const t = new THREE.DataTexture(new Uint8Array([128, 128, 0, 255]), 1, 1); t.needsUpdate = true; return t; };
/** Shared by everything that lies on the ground. `rising` is 0 until the picture has come. */
export const relief = { relief: { value: plain() as THREE.Texture }, rising: { value: 0 } };
let high: Uint8Array | null = null, coming: Promise<boolean> | null = null;

export function loadRelief(): Promise<boolean> {
  return coming ??= retry(() => new Promise<HTMLImageElement>((ok, bad) => { const im = new Image(); im.onload = () => ok(im); im.onerror = bad; im.src = '/assets/earth/relief.jpg'; })).then((im) => {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d', KEPT)!; c.imageSmoothingQuality = 'medium'; c.drawImage(im, 0, 0, W, H);
    const d = c.getImageData(0, 0, W, H).data; high = new Uint8Array(W * H); for (let k = 0; k < high.length; k++) high[k] = d[k * 4 + 2];
    cv.width = 0;
    const t = new THREE.Texture(im); t.wrapS = THREE.RepeatWrapping; t.anisotropy = onTouch() ? 2 : 8; t.needsUpdate = true;
    relief.relief.value = t; relief.rising.value = RISE;
    return true;
  }).catch(() => { coming = null; return false; });
}

/** How far the ground stands above the sea at a point of the globe. */
export function rise(p: THREE.Vector3): number {
  if (!high) return 0;
  const l = p.length(), lat = (Math.asin(Math.max(-1, Math.min(1, p.y / l))) * 180) / Math.PI;
  if (lat >= TOP || lat <= FOOT) return 0;
  const x = ((Math.atan2(p.z, -p.x) / (Math.PI * 2) + 1) % 1) * W - 0.5, y = ((TOP - lat) / SPAN) * H - 0.5, i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
  const at = (a: number, b: number) => high![Math.max(0, Math.min(H - 1, b)) * W + ((a + W) % W)];
  return (((at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v) / 255) * RISE;
}
/** The same for a vertex shader. */
export const RISE_GLSL = `
  uniform sampler2D relief; uniform float rising;
  float riseAt(vec3 at) {
    vec3 n = normalize(at); float lat = degrees(asin(clamp(n.y, -1.0, 1.0)));
    return rising > 0.0 && lat < ${TOP}.0 && lat > ${FOOT}.0 ? textureLod(relief, vec2(atan(n.z, -n.x) / 6.2831853, (lat - ${FOOT}.0) / ${SPAN}.0), 1.0).b * rising : 0.0;
  }`;
/** Lines and bands that lie on the ground go up and down with it, and count as a little nearer than they are, so that
 *  no bump between two of their points swallows them. */
const NEARER = `#include <logdepthbuf_vertex>
  if (rising > 0.0) { float away = max(gl_Position.w - 0.003, 0.001); gl_Position.z = (projectionMatrix[3][2] - projectionMatrix[2][2] * away) / away * gl_Position.w; }`;
export function onGround<T extends THREE.Material>(m: T, lines = false): T {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, relief);
    s.vertexShader = lines
      ? s.vertexShader.replace('void main() {', RISE_GLSL + '\nvec3 laid(vec3 p) { return p * (1.0 + riseAt(p)); }\nvoid main() {').replaceAll('vec4( instanceStart, 1.0 )', 'vec4( laid(instanceStart), 1.0 )').replaceAll('vec4( instanceEnd, 1.0 )', 'vec4( laid(instanceEnd), 1.0 )')
      : s.vertexShader.replace('void main() {', RISE_GLSL + '\nvoid main() {').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed *= 1.0 + riseAt(position);');
    s.vertexShader = s.vertexShader.replace('#include <logdepthbuf_vertex>', NEARER);
  };
  return m;
}

/** A square of n by n fields with an apron that hangs down round it, so that no gap shows between fine and coarse. */
function square(n: number) {
  const g = new THREE.InstancedBufferGeometry(), at: number[] = [], idx: number[] = [], w = n + 3;
  for (let j = -1; j <= n + 1; j++) for (let i = -1; i <= n + 1; i++) at.push(Math.max(0, Math.min(n, i)) / n, Math.max(0, Math.min(n, j)) / n, i < 0 || j < 0 || i > n || j > n ? 1 : 0);
  for (let j = 0; j < w - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i; idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(idx);
  const cells = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 2), 2); cells.setUsage(THREE.DynamicDrawUsage); g.setAttribute('cell', cells); g.instanceCount = 0;
  return g;
}
const COLS = 360 / STEP, ROWS = SPAN / STEP, MOST = COLS * ROWS;

export class Terrain {
  readonly group = new THREE.Group();
  private levels: { g: THREE.InstancedBufferGeometry; mesh: THREE.Mesh }[];
  private cells: { lon: number; lat: number; mid: THREE.Vector3; r: number }[] = [];
  private frustum = new THREE.Frustum(); private m = new THREE.Matrix4(); private ball = new THREE.Sphere();
  constructor(material: THREE.Material) {
    this.levels = (onTouch() ? [72, 40, 16] : [150, 64, 20]).map((n) => { const g = square(n), mesh = new THREE.Mesh(g, material); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.renderOrder = 1;   // after what stands on it: where that hides the ground, its costly paint is spared
       mesh.raycast = () => {}; this.group.add(mesh); return { g, mesh }; });
    const v = (lon: number, lat: number) => { const a = ((lon + 180) * Math.PI) / 180, b = (lat * Math.PI) / 180; return new THREE.Vector3(-Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)); };
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
      const lon = -180 + i * STEP, lat = FOOT + j * STEP, mid = v(lon + STEP / 2, lat + STEP / 2);
      this.cells.push({ lon, lat, mid, r: Math.max(...[[0, 0], [STEP, 0], [0, STEP], [STEP, STEP]].map(([a, b]) => mid.distanceTo(v(lon + a, lat + b)))) + RISE });
    }
    this.group.visible = false;
  }
  /** Before each frame: which squares are in sight, and how fine. */
  update(view: THREE.PerspectiveCamera, dist: number): boolean {
    const on = this.group.visible = relief.rising.value > 0 && dist < 1.9;
    if (!on) return false;
    this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse));
    const n = [0, 0, 0], eye = view.position, far = Math.sqrt(Math.max(0, eye.lengthSq() - 1)) + 0.17;   // as far as the horizon, and the mountains behind it
    for (const c of this.cells) {
      const d = eye.distanceTo(c.mid) - c.r;
      if (d > far || !this.frustum.intersectsSphere(this.ball.set(c.mid, c.r))) continue;
      const l = d < 0.1 ? 0 : d < 0.42 ? 1 : 2, a = this.levels[l].g.attributes.cell as THREE.InstancedBufferAttribute;
      a.setXY(n[l]++, c.lon, c.lat);
    }
    this.levels.forEach(({ g, mesh }, i) => { g.instanceCount = n[i]; mesh.visible = n[i] > 0; g.attributes.cell.needsUpdate = true; });
    return true;
  }
  dispose() { for (const l of this.levels) l.g.dispose(); }
}
