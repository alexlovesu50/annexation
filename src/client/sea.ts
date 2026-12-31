// The sea of a battlefield. A net of points round the camera, fine near it and wide towards the horizon, is moved by the
// waves (waves.ts); each point of the screen then finds its own slope, so the light plays on the water far finer than the
// net. Seen from above it is deep blue-green, towards the horizon a mirror of the sky (Fresnel); foam breaks on the
// crests, runs along the shore, and lies in the wake of ships.
import * as THREE from 'three';
import { Cover, type Battlefield } from '../shared/battlefield';
import { noise } from './globe/ground';
import { onTouch } from './globe/pace';
import { Mirror } from './mirror';
import { getWaveHeight, WAVES_GLSL } from './waves';

/** How far each place is from land, 0 at the shore … 1 half a kilometre out: waves die down there. */
function offing(f: Battlefield) {
  const n = f.n, d = new Float32Array(n * n), step = f.cell / 500;
  for (let k = 0; k < d.length; k++) d[k] = f.cover[k] === Cover.Water ? 1 : 0;
  const pass = (i: number, j: number, a: number, b: number) => { const k = j * n + i; if (i + a >= 0 && i + a < n && j + b >= 0 && j + b < n) d[k] = Math.min(d[k], d[(j + b) * n + i + a] + step * (a && b ? 1.414 : 1)); };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) for (const [a, b] of [[-1, 0], [0, -1], [-1, -1], [1, -1]]) pass(i, j, a, b);
  for (let j = n; j--;) for (let i = n; i--;) for (const [a, b] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) pass(i, j, a, b);
  const t = new THREE.DataTexture(Uint8Array.from(d, (v) => Math.round(v * 255)), n, n, THREE.RedFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  return { map: t, d };
}

/** Rings of points: the farther out, the wider apart. \`gap\` on each says how wide, for the waves it can show. */
function net(round: number, rings: number, near: number, far: number) {
  const pos: number[] = [0, 0, 0], idx: number[] = [], grow = Math.pow(far / near, 1 / (rings - 1));
  for (let r = 0; r < rings; r++) for (let a = 0; a < round; a++) { const q = near * grow ** r, w = ((a + (r % 2) * 0.5) / round) * Math.PI * 2; pos.push(Math.cos(w) * q, 0, Math.sin(w) * q); }
  for (let a = 0; a < round; a++) idx.push(0, 1 + ((a + 1) % round), 1 + a);
  for (let r = 0; r < rings - 1; r++) for (let a = 0; a < round; a++) {
    const p = 1 + r * round + a, q = 1 + r * round + ((a + 1) % round), s = p + round, t = q + round;
    if (r % 2) idx.push(p, q, t, p, t, s); else idx.push(p, q, s, q, t, s);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(idx);
  return g;
}

export interface SeaState { t: { value: number }; big: { value: number }; offing: { value: THREE.Texture }; size: { value: number } }
/** For everything that lies on the water: moves a place on it with the waves. */
export const SEA_GLSL = `uniform float seaT, seaBig, seaSize; uniform sampler2D offing;\n${WAVES_GLSL}
/** 0 at the shore … 1 well out; beyond the field there is nothing but open water. */
float offshore(vec2 p) { return min(1.0, texture2D(offing, p / seaSize + 0.5).r + length(max(abs(p) - seaSize * 0.5, 0.0)) * 2.0); }
float calm(vec2 p) { return smoothstep(0.04, 0.85, offshore(p)); }`;
export const seaUniforms = (u: SeaState) => ({ seaT: u.t, seaBig: u.big, seaSize: u.size, offing: u.offing });

export function buildSea(f: Battlefield, y: number, detail: THREE.Texture, open: boolean) {
  const size = (f.n * f.cell) / 1000, lite = onTouch(), off = offing(f), mirror = new Mirror(lite ? 0.36 : 0.5);
  const state: SeaState = { t: { value: 0 }, big: { value: open ? 1 : 0.45 }, offing: { value: off.map }, size: { value: size } };
  const nm = detail.clone(); nm.wrapS = nm.wrapT = THREE.RepeatWrapping; nm.anisotropy = lite ? 4 : 8; nm.needsUpdate = true;
  const u = { ...seaUniforms(state), mirror: { value: mirror.target.texture }, reflects: { value: mirror.matrix }, ripple: { value: nm }, grainy: { value: noise() }, breaks: { value: 0 }, gleam: { value: 1 } };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.1, metalness: 0 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform mat4 reflects; varying vec4 vShown; varying vec2 vRest; varying float vHigh;\n${SEA_GLSL}`)
      .replace('#include <begin_vertex>', `vec3 transformed = position; vec2 rest = (modelMatrix * vec4(position, 1.0)).xz; vec3 moved, facing;
        swell(rest, seaT, seaBig * calm(rest), length(position.xz) * ${lite ? '0.075' : '0.042'}, moved, facing); transformed += moved; vRest = rest; vHigh = moved.y;`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvShown = reflects * modelMatrix * vec4(position, 1.0);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D mirror, ripple, grainy; uniform float breaks, gleam; varying vec4 vShown; varying vec2 vRest; varying float vHigh;\n${SEA_GLSL}
      vec2 rip(vec2 q) { return texture2D(ripple, q).xy * 2.0 - 1.0; }`)
      .replace('#include <color_fragment>', `
        float away = length(vViewPosition), still = calm(vRest), shore = offshore(vRest), dim = 1.0 / (1.0 + away * away * 0.0035);
        vec3 gone, wn; float fold = swell(vRest, seaT, seaBig * still, 0.0, gone, wn);
        // ripples run over the swell, each set its own way; far off they only make the water duller
        vec2 small = rip(vRest * 1.35 + seaT * vec2(0.021, 0.013)) + rip(vRest.yx * 3.1 - seaT * vec2(0.034, 0.027)) * 0.8${lite ? '' : ' + rip(vRest * 0.37 + seaT * vec2(-0.006, 0.009)) * 0.7'};
        vec3 wave = normalize(mix(vec3(0.0, 1.0, 0.0), normalize(wn + vec3(small.x, 0.0, small.y) * 0.17 * (0.55 + 0.45 * seaBig)), 0.18 + 0.82 * dim));
        vec3 toEye = normalize(cameraPosition - (vec3(vRest.x, 0.0, vRest.y) + vec3(0.0, ${y.toFixed(5)}, 0.0)));
        // light that goes in and comes back out: dark straight down, green where a crest is thin and near the shore
        float lifted = clamp(vHigh * 38.0 + 0.5, 0.0, 1.0);
        vec3 water = mix(vec3(0.004, 0.026, 0.052), vec3(0.008, 0.075, 0.092), lifted * 0.7 + 0.15 * (1.0 - max(toEye.y, 0.0)));
        water = mix(vec3(0.03, 0.17, 0.17), water, smoothstep(0.0, 0.7, shore));
        // foam where a crest is folded together, in rags that come and go, and along the shore
        vec2 drawn = vec2(dot(vRest, vec2(0.914, 0.407)), dot(vRest, vec2(-0.407, 0.914)));   // it lies in streaks along the crests
        float rags = texture2D(grainy, drawn * vec2(1.7, 0.62) + seaT * vec2(0.014, -0.006)).b, fine = texture2D(grainy, vRest * 4.7 - seaT * vec2(0.03, 0.02)).b, lace = 1.0 - abs(texture2D(grainy, vRest * 2.6 + small * 0.02 + seaT * vec2(-0.013, 0.017)).b * 2.0 - 0.94) * 2.6, patches = texture2D(grainy, vRest * 0.11 + seaT * 0.0035).b;
        float crest = smoothstep(0.82 - breaks * 0.46, 1.5 - breaks * 0.45, fold + (rags - 0.45) * 1.5 + (patches - 0.47) * 1.2);
        float surf = (1.0 - smoothstep(0.0, 0.16, shore)) * smoothstep(0.38, 0.62, rags + 0.16 * sin(seaT * 0.9 + shore * 40.0));
        float froth = texture2D(grainy, vRest * 21.0 + seaT * 0.02).b, white = max(crest, surf * 0.8), foam = clamp(white * mix(smoothstep(0.1, 0.9, lace) * smoothstep(0.3, 0.6, fine + 0.1), 1.0, white * white * white * 0.75) * (0.5 + 0.72 * smoothstep(0.32, 0.6, froth * 0.6 + fine * 0.4)), 0.0, 1.0) * (0.35 + 0.65 * dim);
        diffuseColor.rgb = mix(water, vec3(0.74, 0.79, 0.81), foam);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(0.3, 0.075, dim), 0.85, foam);')
      .replace('#include <normal_fragment_maps>', 'vec3 level = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); normal = normalize((viewMatrix * vec4(wave, 0.0)).xyz);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        // several looks along the way a wave throws the picture: still an image, but torn as on open water
        float seen = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), back = (0.02 + 0.98 * pow(1.0 - seen, 5.0)) * (1.0 - foam) * 0.94;
        vec2 at = vShown.xy / vShown.w, lean = (normal - level).xy * vec2(0.16, 0.3) / (1.0 + away * 0.03); vec3 shown = vec3(0.0);
        for (int i = 0; i < ${lite ? 2 : 5}; i++) shown += texture2D(mirror, at + lean * (${lite ? '0.4 + 0.6' : '0.3 + 0.22'} * float(i))).rgb;
        shown /= ${lite ? '2.0' : '5.0'};
        reflectedLight.indirectSpecular = shown * back; reflectedLight.indirectDiffuse *= 1.0 - back; reflectedLight.directDiffuse *= 1.0 - back;
        reflectedLight.directSpecular *= gleam;`);
  };
  const m = new THREE.Mesh(net(lite ? 88 : 150, lite ? 62 : 112, 0.12, size * 12), mat); m.position.y = y; m.receiveShadow = true; m.frustumCulled = false;
  const box = new THREE.Box3(new THREE.Vector3(-size * 12, y - 0.05, -size * 12), new THREE.Vector3(size * 12, y + 0.05, size * 12)), sees = new THREE.Frustum(); let turn = 0;
  const calmAt = (x: number, z: number) => {
    const n = f.n, i = Math.max(0, Math.min(n - 1.001, (x / size + 0.5) * n - 0.5)), j = Math.max(0, Math.min(n - 1.001, (z / size + 0.5) * n - 0.5)), a = Math.floor(i), b = Math.floor(j), p = i - a, q = j - b, d = off.d;
    const v = (d[b * n + a] * (1 - p) + d[b * n + a + 1] * p) * (1 - q) + (d[(b + 1) * n + a] * (1 - p) + d[(b + 1) * n + a + 1] * p) * q, k = Math.max(0, Math.min(1, (v - 0.04) / 0.81)); return k * k * (3 - 2 * k);
  };
  return {
    mesh: m, level: y, state,
    /** How rough it is and how much of it breaks: by the weather. */
    weather(big: number, breaks: number, gleam: number) { state.big.value = big * (open ? 1 : 0.45); u.breaks.value = breaks; u.gleam.value = gleam; },
    height: (x: number, z: number) => getWaveHeight(x, z, state.t.value, state.big.value * calmAt(x, z)),
    /** Draw what the water shows, before the picture itself; phones do it every other time and leave the woods out. */
    reflect(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, woods: THREE.Object3D) {
      m.position.x = camera.position.x; m.position.z = camera.position.z; m.updateMatrixWorld();
      if (lite && turn++ % 2) return;
      camera.updateMatrixWorld();
      if (!sees.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)).intersectsBox(box)) return;
      mirror.draw(renderer, scene, camera, y, lite ? [m, woods] : [m]);
    },
    tick(t: number) { state.t.value = t; },
    dispose() { mirror.dispose(); off.map.dispose(); nm.dispose(); m.geometry.dispose(); mat.dispose(); },
  };
}
export type Sea = ReturnType<typeof buildSea>;
