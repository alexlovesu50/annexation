// The surface of the globe: the painted map with fine relief that shows as you come closer, richer land colours, and
// a sea that ripples and catches the light.
import * as THREE from 'three';
import { lit } from './glow';
import { KEPT } from '../revive';
import type { SeaMirror } from './seaMirror';
import { skinNo, skins } from './skins';

/** Tileable noise: a slope in red and green, a height in blue. */
let drawn: HTMLCanvasElement | null = null;
export function noise() {
  const t = new THREE.CanvasTexture(drawn ??= pattern()); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
function pattern() {
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const c = cv.getContext('2d', KEPT)!, img = c.createImageData(S, S), h = new Float32Array(S * S);
  const hash = (a: number, b: number, s: number) => { let q = (a * 374761393 + b * 668265263 + s * 974711) | 0; q = Math.imul(q ^ (q >>> 13), 1274126177); return ((q ^ (q >>> 16)) >>> 0) / 4294967296; };
  for (let o = 0, amp = 0.5, f = 8; o < 5; o++, amp *= 0.55, f *= 2) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const gx = (x / S) * f, gy = (y / S) * f, i = Math.floor(gx), j = Math.floor(gy), s = (t: number) => t * t * (3 - 2 * t), u = s(gx - i), w = s(gy - j), v = (a: number, b: number) => hash(a % f, b % f, o);
    h[y * S + x] += ((v(i, j) * (1 - u) + v(i + 1, j) * u) * (1 - w) + (v(i, j + 1) * (1 - u) + v(i + 1, j + 1) * u) * w) * amp;
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = h[y * S + ((x + 1) % S)] - h[y * S + ((x + S - 1) % S)], dy = h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x], k = (y * S + x) * 4;
    img.data[k] = 127.5 - dx * 900; img.data[k + 1] = 127.5 + dy * 900; img.data[k + 2] = h[y * S + x] * 255; img.data[k + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  return cv;
}

/** Both maps come as the canvas holds them (sRGB, the overlay with its alpha multiplied in) and are decoded here: any
 *  other form makes the browser convert eight million points by hand on every change, which stops a phone for a third
 *  of a second. `over` (nations, fog, reach) is laid on in the same pass. `lite` for phones: less fine grain. */
export function groundMaterial(map: THREE.Texture, over: THREE.Texture, lite: boolean, mirror: SeaMirror) {
  const m = lite ? new THREE.MeshLambertMaterial({ map }) : new THREE.MeshStandardMaterial({ map, roughness: 0.9, metalness: 0 });
  const u = { ripple: { value: noise() }, tick: { value: 0 }, close: { value: 0 }, over: { value: over }, skins: { value: skins() }, ...mirror.uniforms };
  if (lite) m.defines = { ...m.defines, LITE: '' };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSurf;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vSurf; uniform sampler2D ripple, over, seaMirror; uniform sampler2DArray skins; uniform vec2 screen; uniform float tick, close, mirrored; float sea; vec3 slope, lean; vec4 veil;
        vec3 decode(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
        // noise laid out like the map, but over the poles, where a map's lines run together, flat from above
        vec2 q, p, px, py; float cap;
        vec3 noise(float k, vec2 by) { vec3 v = texture2D(ripple, q * k + by).xyz; return cap > 0.0 ? mix(v, textureGrad(ripple, p * k + by, px * k, py * k).xyz, cap) : v; }`)
      .replace('#include <map_fragment>', `
        {
          vec3 c = decode(texture2D(map, vMapUv).rgb);
          sea = smoothstep(0.004, 0.03, c.b - max(c.r, c.g) * 1.02);
          q = vMapUv * vec2(2.0, 1.0); p = vSurf.xz * 0.3183; px = dFdx(p); py = dFdy(p); cap = smoothstep(0.86, 0.94, abs(vSurf.y));
          vec3 a = noise(60.0, vec2(0.0)), b = noise(230.0, vec2(0.0)), w1 = noise(150.0, vec2(tick * 0.011, tick * 0.004));
          #ifdef LITE
            vec3 d = vec3(0.5), e = b, w2 = w1.yxz;
          #else
            vec3 d = noise(14.0, vec2(0.0)), e = noise(910.0, vec2(0.0)), w2 = noise(90.0, -vec2(tick * 0.006, tick * 0.009));
          #endif
          float l = dot(c, vec3(0.3, 0.59, 0.11));
          vec3 land = max(vec3(0.0), mix(vec3(l), c, 1.12)) * 1.3;
          veil = texture2D(over, vMapUv); veil.rgb = decode(min(vec3(1.0), veil.rgb / max(veil.a, 0.004)));
          veil.a *= 1.0 - 0.2 * close;    // from near by the land itself shows through; the frontier bands keep the colour
          // under a nation's colour the photograph's own greens and browns fade, or red over them turns orange
          land = mix(land, vec3(dot(land, vec3(0.3, 0.59, 0.11))), min(1.0, veil.a * 1.45));
          land *= 0.72 + 0.56 * (a.z * 0.38 + b.z * 0.26 + d.z * 0.14 + e.z * 0.22);
          // from near by the land shows what it is: woods, meadow, sand, snow or bare rock, told from the photograph
          // (laid on along the axes of the globe: a map's own lines run together at the poles)
          lean = vec3(0.0); float near = smoothstep(0.5, 0.95, close) * (1.0 - sea);
          if (near > 0.01) {
            float green = c.g - max(c.r * 0.96, c.b), on = l > 0.42 ? ${skinNo('snow')}.0 : green > 0.004 ? (l < 0.055 ? ${skinNo('leaf')}.0 : ${skinNo('grass')}.0) : l > 0.17 ? ${skinNo('sand')}.0 : ${skinNo('rock')}.0;
            vec3 f = abs(vSurf), dx = dFdx(vSurf) * 118.0, dy = dFdy(vSurf) * 118.0, at = vSurf * 118.0; bool top = f.y > max(f.x, f.z), side = !top && f.x > f.z;
            vec4 sk = textureGrad(skins, vec3(top ? at.xz : side ? at.zy : at.xy, on), top ? dx.xz : side ? dx.zy : dx.xy, top ? dy.xz : side ? dy.zy : dy.xy);
            vec2 t = (sk.xy - 0.502) * 1.5 * near * (1.0 - veil.a * 0.6);
            land *= 1.0 + (sk.z - 0.502) * 1.5 * near; lean = top ? vec3(t.x, 0.0, t.y) : side ? vec3(0.0, t.y, t.x) : vec3(t, 0.0);
          }
          // the colour is a glaze, not a coat of paint: it takes its light from the ground, so forests stay dark,
          // deserts and snow bright, and ridges and rivers show
          vec3 glaze = mix(veil.rgb * (0.36 + 1.0 * sqrt(dot(land, vec3(0.3, 0.59, 0.11)))), veil.rgb, sea);
          float peak = max(veil.r, max(veil.g, veil.b));   // bright ground takes on the hue instead of washing it out (the dark of the fog has none)
          land *= mix(vec3(1.0), 0.3 + 0.7 * veil.rgb / max(peak, 0.001), smoothstep(0.03, 0.15, peak) * min(1.0, veil.a * 1.7));
          vec3 water = c * 1.25 + vec3(0.004, 0.018, 0.032) + vec3(0.01, 0.03, 0.04) * (w1.z * w2.z - 0.2);
          diffuseColor.rgb = mix(mix(land, water, sea), glaze, veil.a);
          slope = mix(vec3((a.xy - 0.5) * 0.7 + (b.xy - 0.5) * 0.6 + (e.xy - 0.5) * 0.7, 0.0), vec3((w1.xy - 0.5) + (w2.xy - 0.5), 0.0) * mix(0.1, 0.5, close), sea) * (1.0 - veil.a * 0.6);
        }`)
      .replace('#include <lights_fragment_maps>', '')   // the sky that metal and glass reflect is not for the ground
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.92, mix(0.74, 0.34, close), sea * (1.0 - veil.a));')
      // city lights belong to the view from space: they fade on the way down
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= (1.0 - sea) * (1.0 - 0.9 * close) * (1.0 - veil.a);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 up = normalize(vSurf), east = normalize(cross(vec3(0.0, 1.0, 0.0), up)), north = cross(up, east);
          normal = normalize(normal + (viewMatrix * vec4(east * slope.x + north * slope.y + lean, 0.0)).xyz);
        }`)
      // the sun on the water: glints on the waves, not a white sheet over the sea
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n#ifndef LITE\nreflectedLight.directSpecular *= 1.0 - 0.72 * sea;\n#endif')
      // ships and rigs mirrored in the waves (seaMirror.ts)
      .replace('#include <opaque_fragment>', `
        if (mirrored > 0.0 && sea > 0.01) {
          vec4 shown = texture2D(seaMirror, gl_FragCoord.xy / screen + slope.xy * 0.02);
          float back = mirrored * sea * (1.0 - veil.a * 0.5) * mix(0.42, 0.9, pow(1.0 - clamp(dot(normalize(vViewPosition), normalize(vNormal)), 0.0, 1.0), 2.0));
          outgoingLight = outgoingLight * (1.0 - shown.a * back) + shown.rgb * back;
        }
        #include <opaque_fragment>`)
      // the air over the curve of the globe
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        gl_FragColor.rgb += vec3(0.36, 0.62, 1.0) * (0.34 * pow(1.0 - abs(dot(normalize(vViewPosition), normalize(vNormal))), 5.0));`);
    lit(m, s);
  };
  return { m, tick: (t: number, dist: number) => { u.tick.value = t % 10000; u.close.value = Math.max(0, Math.min(1, (1.9 - dist) / 0.7)); } };
}
