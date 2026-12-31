// Light seen in the air: beams between clouds, hills and woods, mist that glows towards a low sun, smoke lit up by
// fire. Each line of sight is followed through the air in steps, and at each step the shadow map tells whether the
// sun (or the moon) reaches that spot. Worked out small and softened, then laid over the picture.
import * as THREE from 'three';
import { onTouch } from './globe/pace';

export interface Air {
  /** The light that throws the beams, and its shadow map where it has one. */ light: THREE.DirectionalLight;
  /** How much the air holds: 0 clear … 1 thick mist. */ mist: number;
  /** How torn the cloud is, 0 none … 1 deep gaps between beams. */ gaps: number;
  /** Lightning, lighting all the air at once. */ flash: number;
  /** Things that burn, lighting the air round them. */ fires: THREE.Object3D | null;
}
const FIRES = 4, PALE = new THREE.Color(1, 0.93, 0.82);
const VERT = 'varying vec2 at; void main(){ at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export class Shafts {
  private light = onTouch();
  private target = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false });
  private size = new THREE.Vector2();
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private stage = new THREE.Scene();
  private eye = new THREE.Camera();
  private time = 0;
  private march: THREE.ShaderMaterial;
  private over: THREE.ShaderMaterial;

  constructor() {
    this.quad.frustumCulled = false; this.stage.add(this.quad);
    this.march = new THREE.ShaderMaterial({
      vertexShader: VERT, depthTest: false, depthWrite: false, defines: { STEPS: this.light ? 12 : 36, FIRES },
      uniforms: {
        depth: { value: null }, shade: { value: null }, shaded: { value: 0 }, toLight: { value: new THREE.Matrix4() }, back: { value: new THREE.Matrix4() }, from: { value: new THREE.Vector3() },
        sun: { value: new THREE.Vector3() }, color: { value: new THREE.Color() }, mist: { value: 0 }, gaps: { value: 0 }, flash: { value: 0 }, time: { value: 0 },
        fires: { value: Array.from({ length: FIRES }, () => new THREE.Vector4()) }, fireColor: { value: Array.from({ length: FIRES }, () => new THREE.Vector3()) },
      },
      fragmentShader: `
        #include <common>
        #include <packing>
        uniform sampler2D depth, shade; uniform mat4 toLight, back; uniform vec3 from, sun, color; uniform float shaded, mist, gaps, flash, time;
        uniform vec4 fires[FIRES]; uniform vec3 fireColor[FIRES]; varying vec2 at;
        const float TOP = 3.2; const mat2 TURN = mat2(0.788, 0.616, -0.616, 0.788);
        float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y); }
        // where the cloud lets the light through, seen from p along the light
        float open(vec3 p) { vec2 q = p.xz - sun.xz * p.y / max(sun.y, 0.16); return mix(1.0, smoothstep(0.42, 0.62, noise(TURN * q * 0.7 + time * 0.02) * 0.6 + noise(TURN * TURN * q * 1.9 - time * 0.03) * 0.4), gaps); }
        // the shade it throws has no straight edges, which bare water would show
        float overcast(vec3 p) { p.xz += (vec2(noise(p.xz * 1.1 + 7.0), noise(p.zx * 1.1 + 19.0)) - 0.5) * 1.6; return open(p); }
        float reached(vec3 p) {
          if (shaded < 0.5) return 1.0;
          vec4 s = toLight * vec4(p, 1.0); s.xyz /= s.w;
          if (s.x < 0.0 || s.x > 1.0 || s.y < 0.0 || s.y > 1.0 || s.z > 1.0) return 1.0;
          return step(s.z - 0.0006, unpackRGBAToDepth(texture2D(shade, s.xy)));
        }
        void main() {
          float z = texture2D(depth, at).x;
          vec4 w = back * vec4(vec3(at, z) * 2.0 - 1.0, 1.0); vec3 way = w.xyz / w.w - from; float far = length(way); way /= far;
          far = min(far, 22.0);
          // only the lowest layer of the air holds enough to be seen
          float a = 0.0, b = far, up = (TOP - from.y) / (abs(way.y) < 1e-4 ? 1e-4 : way.y);
          if (from.y > TOP) { if (way.y >= 0.0) b = 0.0; else a = min(up, far); } else if (way.y > 0.0) b = min(b, up);
          float len = max(b - a, 0.0), dt = len / float(STEPS);
          // neighbouring points start at different depths; softening afterwards turns that into evenness
          float t = a + dt * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          float c = dot(way, sun), g = 0.5, phase = 0.3 + 0.24 * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5);
          float through = 1.0, lit = 0.0, thick = 0.0;
          if (len > 0.0) for (int i = 0; i < STEPS; i++, t += dt) {
            vec3 p = from + way * t; float d = mist * exp(-max(p.y, 0.0) * 1.1) * dt;
            lit += through * d * reached(p) * open(p); thick += through * d; through *= exp(-d);
          }
          vec3 sum = color * lit * phase + vec3(0.62, 0.74, 1.0) * flash * thick;
          // a flame in mist: the light scattered along the line of sight, solved outright
          for (int i = 0; i < FIRES; i++) if (fires[i].w > 0.0) {
            vec3 q = fires[i].xyz - from; float m = dot(q, way), h = sqrt(max(dot(q, q) - m * m, 0.0009));
            sum += fireColor[i] * fires[i].w * (atan((far - m) / h) + atan(m / h)) / h;
          }
          float shadeOfCloud = z < 1.0 ? mix(1.0, overcast(from + way * far), 0.3 * step(far, 21.9)) : 1.0;
          gl_FragColor = vec4(sum, mix(1.0, through, 0.45) * shadeOfCloud);
        }`,
    });
    this.over = new THREE.ShaderMaterial({
      vertexShader: VERT, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: this.light ? THREE.OneMinusDstColorFactor : THREE.OneFactor, blendDst: THREE.SrcAlphaFactor,
      defines: this.light ? { SHOWN: 1 } : {}, uniforms: { from: { value: this.target.texture }, step: { value: new THREE.Vector2() } },
      fragmentShader: `uniform sampler2D from; uniform vec2 step; varying vec2 at;
        void main() {
          vec4 c = vec4(0.0); for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) c += texture2D(from, at + step * (vec2(i, j) - 1.5)); c /= 16.0;
          #ifdef SHOWN
            // straight onto the finished picture; the glass of the lens is left out
            gl_FragColor = vec4(1.0 - exp(-c.rgb * 1.15), pow(c.a, 0.4545));
          #else
            vec2 v = at - 0.5; gl_FragColor = vec4(c.rgb, c.a * (1.0 - 0.5 * smoothstep(0.12, 0.62, dot(v, v))));
          #endif
        }`,
    });
  }

  /** Lay the lit air over what is drawn in `to`, whose depths are in `depth`. */
  draw(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, depth: THREE.Texture, to: THREE.WebGLRenderTarget | null, air: Air, dt: number) {
    renderer.getDrawingBufferSize(this.size).multiplyScalar(this.light ? 0.3 : 0.5).ceil();
    if (this.target.width !== this.size.x || this.target.height !== this.size.y) { this.target.setSize(this.size.x, this.size.y); this.over.uniforms.step.value.set(1 / this.size.x, 1 / this.size.y); }
    const u = this.march.uniforms, l = air.light, map = l.castShadow ? l.shadow.map : null;
    u.depth.value = depth; u.shade.value = map?.texture ?? null; u.shaded.value = map ? 1 : 0; u.toLight.value.copy(l.shadow.matrix);
    u.back.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); u.from.value.setFromMatrixPosition(camera.matrixWorld);
    u.sun.value.copy(l.position).normalize(); u.color.value.copy(l.color).lerp(PALE, 0.3).multiplyScalar(l.intensity);   // air whitens what it scatters
    u.mist.value = air.mist; u.gaps.value = air.gaps; u.flash.value = air.flash; u.time.value = this.time = (this.time + dt) % 5000;
    const burn = (air.fires?.children ?? []).filter((o) => o.visible && (o as THREE.Sprite).isSprite && (o as THREE.Sprite).material.blending === THREE.AdditiveBlending && (o as THREE.Sprite).material.opacity > 0.03) as THREE.Sprite[];
    const strong = (s: THREE.Sprite) => s.material.opacity * s.scale.x; burn.sort((p, q) => strong(q) - strong(p));
    for (let i = 0; i < FIRES; i++) {
      const f = u.fires.value[i] as THREE.Vector4, s = burn[i];
      if (!s) { f.w = 0; continue; }
      f.set(s.position.x, s.position.y + 0.03, s.position.z, strong(s) * 0.012 * (0.5 + air.mist * 5)); (u.fireColor.value[i] as THREE.Vector3).set(s.material.color.r, s.material.color.g, s.material.color.b);
    }
    const was = renderer.getRenderTarget(), clears = renderer.autoClear; renderer.autoClear = false;
    this.quad.material = this.march; renderer.setRenderTarget(this.target); renderer.render(this.stage, this.eye);
    this.quad.material = this.over; renderer.setRenderTarget(to); renderer.render(this.stage, this.eye);
    renderer.setRenderTarget(was); renderer.autoClear = clears;
  }
  dispose() { this.target.dispose(); this.quad.geometry.dispose(); this.march.dispose(); this.over.dispose(); }
}
