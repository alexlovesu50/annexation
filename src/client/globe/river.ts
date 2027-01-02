// The rivers and bays of the towns, seen from near by: clear water that darkens towards the middle, with small waves that
// run along it. What stands on its banks is mirrored in it (seaMirror.ts), the more the flatter one looks over it; the
// rest of the light on it is the sky's.
import * as THREE from 'three';
import type { Sheet } from './cities/kit';
import { lit } from './glow';
import { noise } from './ground';

const ACROSS = 6;
/** The surface between two banks; `bank` runs from 0 at the one to 1 at the other. */
export function sheetOf(s: Sheet) {
  const pos: number[] = [], bank: number[] = [], idx: number[] = [], w = ACROSS + 1;
  for (const [a, b] of s) for (let j = 0; j <= ACROSS; j++) { const t = j / ACROSS; pos.push(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t); bank.push(t, Math.hypot(b[0] - a[0], b[2] - a[2])); }
  for (let i = 0; i < s.length - 1; i++) for (let j = 0; j < ACROSS; j++) { const a = i * w + j; idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('bank', new THREE.Float32BufferAttribute(bank, 2)); g.setIndex(idx); return g;
}

/** Water by its real measures: it throws back 2 % of the light that falls on it from straight above, all of it that
 *  only grazes it, and the waves are smooth as glass. */
export function riverMaterial(mirror: Record<string, { value: unknown }>) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.07, metalness: 0, side: THREE.DoubleSide }), ripple = { value: noise() };
  m.userData.dim = true;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, mirror, { ripple });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 bank; varying vec2 vBank, vOn; varying vec3 vEast, vSouth;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBank = bank; vOn = position.xz; vEast = normalize((modelViewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz); vSouth = normalize((modelViewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vBank, vOn; varying vec3 vEast, vSouth; uniform sampler2D ripple, seaMirror; uniform vec2 screen; uniform float shown2;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) >= live * 1.6) discard;')
      .replace('#include <map_fragment>', `
        vec3 w1 = texture2D(ripple, vOn * vec2(2.2, 4.4) + vec2(clock * 0.021, clock * 0.006)).xyz, w2 = texture2D(ripple, vOn * vec2(3.7, 6.4) - vec2(clock * 0.013, -clock * 0.011)).xyz;
        vec2 waves = (w1.xy + w2.xy - 0.996) * 0.5; float shore = min(vBank.x, 1.0 - vBank.x) * vBank.y;   // how far off the nearer bank is
        float deep = smoothstep(0.0, 0.022, shore);
        diffuseColor.rgb = mix(vec3(0.085, 0.125, 0.098), vec3(0.011, 0.043, 0.054), deep) * (0.85 + 0.5 * w1.z * w2.z);
        // where it laps against the wall
        float lap = smoothstep(0.0022, 0.0006, shore + (w2.z - 0.5) * 0.0022); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.46, 0.45), lap * 0.42);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + (vEast * waves.x + vSouth * waves.y) * 0.16);')
      .replace('#include <opaque_fragment>', `
        {
          float flat1 = 1.0 - clamp(dot(normalize(vViewPosition), normalize(vNormal)), 0.0, 1.0), back = shown2 * mix(0.3, 0.94, pow(flat1, 1.6)) * (1.0 - lap * 0.5);
          // the waves draw what they mirror out towards the eye
          vec4 seen = texture2D(seaMirror, gl_FragCoord.xy / screen + waves * vec2(0.004, 0.011)) * 0.5 + texture2D(seaMirror, gl_FragCoord.xy / screen + waves.yx * vec2(0.007, 0.022)) * 0.5;
          outgoingLight = outgoingLight * (1.0 - seen.a * back) + seen.rgb * back * vec3(0.86, 0.95, 0.96);
        }
        #include <opaque_fragment>`);
    lit(m, s);
  };
  m.customProgramCacheKey = () => 'river';
  return m;
}
