// The air round the earth. Each line of sight is followed through the thin shell in a few steps: blue is scattered
// everywhere, a pale gleam gathers towards the sun, and the side turned away from it lies in the earth's shadow. The light
// has come a long way through the air where the sun is low, and lost its blue on the way: there the rim turns gold and red.
// Near the ground there is mist as well (`Mist`), a body of air with thick and thin places that lies round what stands in it.
import * as THREE from 'three';
import { onTouch } from './pace';

export class Air {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  constructor() {
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1.075, 96, 64), new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.OneFactor,
      defines: { STEPS: onTouch() ? 6 : 12 },
      uniforms: { eye: { value: new THREE.Vector3() }, sun: { value: new THREE.Vector3(0, 0, 1) } },
      vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform vec3 eye, sun; varying vec3 p;
        const float R = 1.07, H = 0.0135;
        // what is left of the sun's light after its way through the air, which is longest where it only grazes the earth
        vec3 reached(float up, float h) { return exp(-vec3(0.05, 0.125, 0.3) * exp(-h / H) / (max(up, -0.02) + 0.07)); }
        void main() {
          vec3 w = normalize(p - eye); float m = -dot(eye, w), q = dot(eye, eye) - m * m;   // nearest the centre: how far along, how near
          if (q > R * R) discard;
          float s = sqrt(R * R - q), a = max(m - s, 0.0), b = m + s; bool land = q < 1.0 && m > 0.0;
          if (land) b = m - sqrt(1.0 - q);
          float dt = (b - a) / float(STEPS), t = a + dt * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); vec3 blue = vec3(0.0), pale = vec3(0.0);
          for (int i = 0; i < STEPS; i++, t += dt) {
            vec3 x = eye + w * t; float r = length(x), up = dot(x, sun) / r;
            float h = max(r - 1.0, 0.0), thin = exp(-h / H), d = thin * dt, day = smoothstep(-0.22, 0.35, up);
            vec3 sunlit = reached(up, h) * 1.22;
            blue += d * day * mix(sunlit, vec3(1.0), 0.35); pale += d * thin * day * day * sunlit;
          }
          float c = dot(w, sun), g = 0.7, ray = 0.75 * (1.0 + c * c), mie = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5);
          vec3 l = vec3(0.17, 0.42, 1.0) * blue * ray * (land ? 1.7 : 8.5) + vec3(1.0, 0.86, 0.68) * pale * (0.35 + mie) * (land ? 0.12 : 1.7);
          gl_FragColor = vec4(pow(1.0 - exp(-l), vec3(1.0 / 1.5)), 1.0);
        }`,
    }));
    this.mesh.renderOrder = -5; this.mesh.frustumCulled = false;
  }
  light(eye: THREE.Vector3, sun: THREE.Vector3) { const u = this.mesh.material.uniforms; u.eye.value.copy(eye); u.sun.value.copy(sun); }
}

/** Noise in three dimensions that repeats, for the thick and thin places of the mist. */
function wisps() {
  const N = 32, d = new Uint8Array(N * N * N), hash = (x: number, y: number, z: number, s: number) => { let q = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647) + Math.imul(s, 974711)) | 0; q = Math.imul(q ^ (q >>> 13), 1274126177); q ^= q >>> 15; return ((Math.imul(q, 1597334677) >>> 0) % 65536) / 65536; };
  const soft = (t: number) => t * t * (3 - 2 * t);
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0, all = 0;
    for (const [f, a] of [[4, 1], [8, 0.5], [16, 0.25]]) {
      const p = [x, y, z].map((c) => (c / N) * f), i = p.map(Math.floor), u = p.map((c, k) => soft(c - i[k])); let n = 0;
      for (let c = 0; c < 8; c++) { const o = [c & 1, (c >> 1) & 1, c >> 2]; n += hash((i[0] + o[0]) % f, (i[1] + o[1]) % f, (i[2] + o[2]) % f, f) * o.reduce((w, k, q) => w * (k ? u[q] : 1 - u[q]), 1); }
      v += n * a; all += a;
    }
    d[(z * N + y) * N + x] = Math.round((v / all) * 255);
  }
  const t = new THREE.Data3DTexture(d, N, N, N); t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

/** The air near the ground as a body: haze that lies in the valleys and over the sea and out of which the mountains rise,
 *  drifting slowly. Every line of sight is followed to what it meets; at each step it is asked how thick the air is there,
 *  whether the sun reaches it (the shadow map knows) and how much of the light gets through to the eye. Worked out small
 *  and softened, then laid over the picture. Not on phones. */
export class Mist {
  private target = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false });
  private size = new THREE.Vector2(); private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); private stage = new THREE.Scene(); private eye = new THREE.Camera();
  private march: THREE.ShaderMaterial; private over: THREE.ShaderMaterial;
  constructor() {
    this.quad.frustumCulled = false; this.stage.add(this.quad);
    const vertexShader = 'varying vec2 at; void main(){ at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', flat = { vertexShader, depthTest: false, depthWrite: false };
    this.march = new THREE.ShaderMaterial({ ...flat, defines: { STEPS: 10 },
      uniforms: { depth: { value: null }, wisps: { value: wisps() }, shade: { value: null }, shaded: { value: 0 }, toLight: { value: new THREE.Matrix4() }, back: { value: new THREE.Matrix4() }, from: { value: new THREE.Vector3() }, sun: { value: new THREE.Vector3() }, color: { value: new THREE.Color() }, sky: { value: new THREE.Color() }, much: { value: 0 }, time: { value: 0 } },
      fragmentShader: `
        #include <common>
        #include <packing>
        precision highp sampler3D;
        uniform sampler2D depth, shade; uniform sampler3D wisps; uniform mat4 toLight, back; uniform vec3 from, sun, color, sky; uniform float shaded, much, time; varying vec2 at;
        const float TOP = 1.024, LOW = 0.0036;
        float thick(vec3 p) {
          float h = max(length(p) - 1.0, 0.0), n = texture(wisps, p * 9.0 + vec3(time * 0.004, 0.0, time * 0.003)).r * 0.62 + texture(wisps, p * 31.0 - vec3(0.0, time * 0.009, time * 0.006)).r * 0.38;
          return exp(-h / LOW) * (0.3 + 2.6 * smoothstep(0.44, 0.72, n)) + 0.16 * exp(-h / 0.011);
        }
        float reached(vec3 p) {
          if (shaded < 0.5) return 1.0; vec4 s = toLight * vec4(p, 1.0); s.xyz /= s.w;
          return s.x < 0.0 || s.x > 1.0 || s.y < 0.0 || s.y > 1.0 || s.z > 1.0 ? 1.0 : step(s.z - 0.0008, unpackRGBAToDepth(texture2D(shade, s.xy)));
        }
        void main() {
          vec4 w = back * vec4(vec3(at, texture2D(depth, at).x) * 2.0 - 1.0, 1.0); vec3 way = w.xyz / w.w - from; float far = length(way); way /= far;
          float m = -dot(from, way), q = dot(from, from) - m * m, s = sqrt(max(TOP * TOP - q, 0.0)), a = max(m - s, 0.0), b = min(m + s, far);
          float len = q > TOP * TOP ? 0.0 : max(b - a, 0.0), dt = len / float(STEPS), t = a + dt * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          float c = dot(way, sun), g = 0.45, phase = 0.5 + 0.34 * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5), through = 1.0; vec3 lit = vec3(0.0);
          if (len > 0.0) for (int i = 0; i < STEPS; i++, t += dt) {
            vec3 p = from + way * t; float d = much * thick(p), gone = 1.0 - exp(-d * dt);
            // thick places shade what lies behind them as seen from the sun
            float self = exp(-much * 0.004 * thick(p + sun * 0.004));
            lit += through * gone * (color * phase * mix(0.25, 1.0, reached(p)) * self + sky); through *= 1.0 - gone;
          }
          gl_FragColor = vec4(lit, through);
        }` });
    this.over = new THREE.ShaderMaterial({ ...flat, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.SrcAlphaFactor,
      uniforms: { from: { value: this.target.texture }, step: { value: new THREE.Vector2() } },
      fragmentShader: `uniform sampler2D from; uniform vec2 step; varying vec2 at;
        void main() { vec4 c = vec4(0.0); for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) c += texture2D(from, at + step * (vec2(i, j) - 1.5)); c /= 16.0; gl_FragColor = vec4(pow(1.0 - exp(-c.rgb), vec3(1.0 / 1.7)), pow(c.a, 0.4545)); }` });
  }
  /** `dist`: how far the eye of the map is from the middle of the earth; `depth`: how far everything in the picture is. */
  draw(renderer: THREE.WebGLRenderer, view: THREE.PerspectiveCamera, depth: THREE.Texture, dist: number, key: THREE.DirectionalLight, sky: THREE.HemisphereLight, sun: THREE.Vector3, time: number) {
    const near = Mist.near(dist); if (!near) return;
    renderer.getDrawingBufferSize(this.size).multiplyScalar(0.26).ceil();
    if (this.target.width !== this.size.x || this.target.height !== this.size.y) { this.target.setSize(this.size.x, this.size.y); this.over.uniforms.step.value.set(1 / this.size.x, 1 / this.size.y); }
    const u = this.march.uniforms, map = dist < 1.5 ? key.shadow.map : null;
    u.depth.value = depth; u.shade.value = map?.texture ?? null; u.shaded.value = map ? 1 : 0; u.toLight.value.copy(key.shadow.matrix); u.back.value.multiplyMatrices(view.matrixWorld, view.projectionMatrixInverse); u.from.value.copy(view.position);
    u.sun.value.copy(sun); u.color.value.copy(key.color).multiplyScalar(key.intensity * 0.075); u.sky.value.copy(sky.color).multiplyScalar(sky.intensity * 0.13); u.much.value = 1.7 * near; u.time.value = time % 5000;
    const was = renderer.getRenderTarget(), clears = renderer.autoClear; renderer.autoClear = false;
    this.quad.material = this.march; renderer.setRenderTarget(this.target); renderer.render(this.stage, this.eye);
    this.quad.material = this.over; renderer.setRenderTarget(was); renderer.render(this.stage, this.eye); renderer.autoClear = clears;
  }
  static near(dist: number) { const u = Math.max(0, Math.min(1, (1.6 - dist) / 0.35)); return u * u * (3 - 2 * u); }
  dispose() { this.target.dispose(); this.quad.geometry.dispose(); (this.march.uniforms.wisps.value as THREE.Texture).dispose(); this.march.dispose(); this.over.dispose(); }
}
