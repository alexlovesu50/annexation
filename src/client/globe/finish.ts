// The finish of everything that stands on the map and on the battlefield: weathered paint, bare metal, concrete and
// glass under one sky. The sky is an environment map, so steel and windows really reflect it. Every corner of a model
// says which surface it is made of and where on it it lies (`skin`, see skins.ts); grime and wear come from a tileable
// noise laid over the whole.
import * as THREE from 'three';
import { noise } from './ground';
import { SKIN_GLSL, skins } from './skins';
import { lit } from './glow';
import { onTouch } from './pace';

let grain: THREE.Texture | null = null;
const grainMap = () => (grain ??= noise());

const HEAD = `#include <common>
  varying vec3 vSkin; ${SKIN_GLSL}
  varying vec3 vAt; varying vec3 vWay; uniform sampler2D grain;
  /** The noise on the face of the model that a point lies on. */
  vec3 worn(float k, float stretch) {
    vec3 a = abs(vWay); vec2 q = a.y > 0.62 ? vAt.xz : a.x > a.z ? vec2(vAt.z, vAt.y * stretch) : vec2(vAt.x, vAt.y * stretch);
    return texture2D(grain, q * k).xyz;
  }`;
/** Where the surface bends within one point of the screen its shine is spread, or it would flicker. */
const CALM = '\n{ vec3 bx = dFdx(normal), by = dFdy(normal); float r2 = roughnessFactor * roughnessFactor; roughnessFactor = sqrt(sqrt(min(1.0, r2 * r2 + min(0.18, 0.5 * (dot(bx, bx) + dot(by, by)))))); }';
const vertex = (s: string, more = '') => s.replace('#include <common>', `#include <common>\nattribute vec4 skin; varying vec3 vSkin; varying vec3 vAt; varying vec3 vWay;${more ? '\nattribute vec2 surf; varying vec2 vSurf2; attribute vec4 band; varying vec4 vBand;' : ''}`)
  .replace('#include <begin_vertex>', `#include <begin_vertex>\nvAt = position; vWay = normal; vSkin = vec3(skin.xy, mod(skin.z, 32.0));${more}`);

/** Walls, roofs and ground works: muted colours, rain streaks, grime at the foot, and glass where the windows are. */
export function masonry(m: THREE.MeshStandardMaterial, own = false) {
  m.onBeforeCompile = (s) => {
    s.uniforms.grain = { value: grainMap() }; s.uniforms.skins = { value: skins() };
    s.vertexShader = vertex(s.vertexShader);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', HEAD)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${own ? 'float pane = 0.0;' : 'float pane = smoothstep(0.12, 0.45, 1.0 - min(sampledDiffuseColor.r, sampledDiffuseColor.g));'}
        vec3 n1 = worn(3.1, 1.0), n2 = worn(11.0, 0.12); vec4 sk = texture(skins, vec3(vSkin.xy, floor(vSkin.z + 0.5)));
        float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
        diffuseColor.rgb = mix(vec3(lum), diffuseColor.rgb, ${own ? '0.82' : '0.72'});
        float soil = 0.5 + 0.5 * n1.z + 0.1 + 0.3 * (n2.z - 0.5) * step(abs(vWay.y), 0.6);
        diffuseColor.rgb *= mix(${own ? '0.72' : '0.7'} * mix(0.62, 1.22, clamp(soil, 0.0, 1.0)) * (1.0 + (sk.z - 0.502) * 1.5), 0.5, pane);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(clamp(0.76 + 0.3 * (n1.z - 0.4) + (sk.w - 0.502) * 0.8, 0.2, 1.0), 0.14, pane);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = leaned(normal, -vViewPosition, dFdx(vSkin.xy), dFdy(vSkin.xy), (sk.xy - 0.502) * 2.0 * (1.0 - pane));' + CALM)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.55, pane);');
    lit(m, s);
  };
  m.customProgramCacheKey = () => 'masonry' + own;
  return m;
}

/** Vehicles, ships, aircraft and soldiers: `surf` on every corner says how rough and how metallic its part is.
 *  `mark`: the colour of its identification lamps. `band` on every corner says how far it lies inside the markings of
 *  its nation (livery.ts), so that their edges are drawn as straight lines whatever triangles lie below; they are painted in `own`.
 *  From 8 up it is bare skin, of the tone that `folk` gives it. Light sinks into skin and comes out again a little way
 *  off, red furthest: shade begins softly and with a blush, and the shine is faint and white (GPU Gems 1/16 and 3/14). */
export function armour(m: THREE.MeshStandardMaterial, mark = new THREE.Color(0), own = new THREE.Color(1, 1, 1), folk = Array.from({ length: 5 }, () => own)) {
  m.onBeforeCompile = (s) => {
    s.uniforms.grain = { value: grainMap() }; s.uniforms.skins = { value: skins() }; s.uniforms.mark = { value: mark }; s.uniforms.own = { value: own }; s.uniforms.folk = { value: folk };
    s.vertexShader = vertex(s.vertexShader, ' vSurf2 = surf; vBand = band;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', HEAD + '\nvarying vec2 vSurf2; uniform vec3 mark, own; uniform vec3 folk[5]; varying vec4 vBand;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 inBand = clamp(vBand.xyz / max(fwidth(vBand.xyz), vec3(1e-6)), 0.0, 1.0);
        float band = vBand.w < 8.0 ? min(inBand.x, min(inBand.y, inBand.z)) : 1.0; vec2 rim = clamp((0.01 - vBand.xy) / max(fwidth(vBand.xy), vec2(1e-6)) + 0.5, 0.0, 1.0);
        float face = step(8.0, vBand.w) * band, trim = (band - face) * max(rim.x, rim.y);   // a thin line of light along its edges
        float shade = fract(vBand.w) * 2.0, blood = face * vSurf2.y; vec3 bare0 = folk[clamp(int(vBand.w / 8.0) - 1, 0, 4)]; bare0 = mix(vec3(dot(bare0, vec3(0.3, 0.59, 0.11))), bare0, 0.86);
        diffuseColor.rgb = mix(diffuseColor.rgb, vBand.w < 8.0 ? own * shade : bare0 * pow(vec3(shade), vec3(0.72, 1.0, 1.12)), band);
        vec3 n1 = worn(2.3, 1.0), pore = face > 0.0 ? worn(46.0, 1.0) : vec3(0.5); vec4 sk = mix(texture(skins, vec3(vSkin.xy, floor(vSkin.z + 0.5))), vec4(0.502), face);
        float dust = smoothstep(0.35, 0.75, n1.z), bare = smoothstep(0.08, 0.3, sk.z + 0.5 * (0.5 - sk.w) - 0.5) * smoothstep(0.42, 0.6, n1.z) * step(0.2, vSurf2.y);
        dust *= 1.0 - face; bare *= 1.0 - face;
        diffuseColor.rgb *= mix(vec3((0.78 + 0.44 * n1.z) * (1.0 + (sk.z - 0.502) * 1.7)), (0.86 + 0.28 * pore.z) * mix(vec3(1.0), blood > 0.0 ? vec3(1.1, 0.8, 0.8) : vec3(0.8, 0.84, 0.9), min(1.0, abs(blood) + 0.12 * n1.z)), face);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.82 + vec3(0.03, 0.026, 0.02), dust * 0.6);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.43, 0.44), bare * 0.45);
        // the eyes of a soldier (gaze, figures.ts): the hollow they lie in, white, iris, pupil, a glint, the lashes and the brow; and a mouth
        float wet = 0.0, px = max(fwidth(vBand.x), fwidth(vBand.y));
        if (vBand.w >= 8.0 && vBand.z > 1.0 && abs(vBand.y + 0.8) < 2.6 && abs(vBand.x) < 3.2) {
          vec2 e = vec2(abs(vBand.x) - 1.35, vBand.y); float arc = 1.0 - e.x * e.x / 0.56, lum = dot(bare0, vec3(0.3, 0.59, 0.11)), whose = floor(vBand.w / 8.0);
          #define INK(d) clamp((d) / px + 0.5, 0.0, 1.0)
          diffuseColor.rgb *= 1.0 - 0.3 * exp(-dot(e, e) * 1.1);
          wet = INK(min(0.3 * arc - e.y, e.y + 0.22 * arc)) * step(0.0, arc);
          vec3 iris = mix(vec3(0.05, 0.022, 0.01), mod(whose, 2.0) < 0.5 ? vec3(0.09, 0.16, 0.2) : vec3(0.12, 0.075, 0.03), smoothstep(0.25, 0.5, lum)); float r = length(e - vec2(0.0, 0.05));
          vec3 eye = mix(vec3(0.62, 0.58, 0.54) * (0.75 + 0.25 * arc), iris, INK(0.29 - r)); eye = mix(eye, vec3(0.008), INK(0.13 - r));
          eye = mix(eye, vec3(0.9), INK(0.055 - length(vec2(vBand.x < 0.0 ? -e.x : e.x, e.y) - vec2(0.09, 0.15))));
          diffuseColor.rgb = mix(diffuseColor.rgb, eye * (0.35 + 0.65 * shade) * (0.7 + 0.3 * smoothstep(0.05, 0.4, lum)), wet);
          float lash = INK(0.07 - abs(e.y - 0.3 * arc)) * step(-0.12, arc), brow = INK(0.13 - 0.05 * e.x - abs(e.y - 0.7 - 0.12 * e.x + 0.16 * e.x * e.x)) * INK(0.85 - abs(e.x - 0.05));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.02, 0.015), max(lash * 0.85, brow * 0.7));
          float x2 = vBand.x * vBand.x, m = vBand.y + 2.45 + 0.05 * x2, lips = 1.0 - x2 / 0.85;
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.86, 0.6, 0.58), 0.75 * smoothstep(0.0, 0.5, lips) * smoothstep(0.3, 0.16, abs(m + 0.03)));
          diffuseColor.rgb *= 1.0 - 0.6 * INK(0.045 - abs(m)) * step(-0.1, lips);
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(vSurf2.x + 0.22 * (n1.z - 0.45) + 0.12 * dust - 0.16 * bare + (sk.w - 0.502) * 0.7, 0.08, 1.0);\nroughnessFactor = mix(roughnessFactor, clamp(vSurf2.x + 0.2 * (pore.z - 0.5) - 0.14 * max(blood, 0.0), 0.2, 1.0), face);\nroughnessFactor = mix(roughnessFactor, 0.1, wet);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = clamp(vSurf2.y + 0.35 * bare, 0.0, 1.0) * (1.0 - face);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = leaned(normal, -vViewPosition, dFdx(vSkin.xy), dFdy(vSkin.xy), (sk.xy - 0.502) * 2.2);' + CALM)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor = mix(material.specularColor, vec3(0.028), face);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        if (face > 0.0) {
          float nl = dot(normal, directionalLights[0].direction); const vec3 sunk = vec3(0.55, 0.24, 0.15);
          reflectedLight.directDiffuse += (max(vec3(0.0), (nl + sunk) / (1.0 + sunk)) - max(nl, 0.0)) * directionalLights[0].color * BRDF_Lambert(diffuseColor.rgb) * 0.7 * face;
        }
        #endif
        reflectedLight.indirectDiffuse *= mix(vec3(1.0), vec3(1.16, 1.02, 0.96), face);
        // the nap of cloth catches the light at its edges
        float nap = smoothstep(0.88, 0.94, vSurf2.x) * step(vSurf2.x, 1.0) * (1.0 - face), edge = 1.0 - max(dot(normal, normalize(vViewPosition)), 0.0);
        reflectedLight.indirectDiffuse *= 1.0 + nap * 0.7 * edge * edge * edge;`)
      // lamps, lit panes and hot exhausts (lamps.ts); where less light spills over, too strong a lamp would only turn white
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += mark * trim * marks * ${onTouch() ? '0.4' : '0.8'};
        if (vSurf2.x > 5.5) { totalEmissiveRadiance += mark * vSurf2.y * marks * ${onTouch() ? '0.5' : '1.0'}; diffuseColor.rgb = mark * 0.3; }
        else if (vSurf2.x > 1.5) { totalEmissiveRadiance += (vSurf2.x < 2.5 ? vec3(1.0, 0.72, 0.38) : vSurf2.x < 3.5 ? vec3(1.0, 0.07, 0.04) : vSurf2.x < 4.5 ? vec3(0.06, 1.0, 0.3) : vec3(1.0, 0.33, 0.07)) * vSurf2.y * lamps; diffuseColor.rgb *= 0.3; }`);
    lit(m, s);
  };
  m.customProgramCacheKey = () => 'armour';
  return m;
}

/** A clear afternoon as an environment map: deep blue overhead, bright haze at the horizon, the sun, dark land below. */
export function daylight(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene(), gen = new THREE.PMREMGenerator(renderer);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 d; void main(){ vec3 v = normalize(d);
      vec3 c = v.y > 0.0 ? mix(vec3(1.15, 1.2, 1.25), vec3(0.16, 0.32, 0.62), pow(v.y, 0.45)) : mix(vec3(0.42, 0.4, 0.36), vec3(0.1, 0.095, 0.085), pow(-v.y, 0.35));
      float s = max(0.0, dot(v, normalize(vec3(-0.62, 0.8, 0.42)))); c += vec3(1.0, 0.93, 0.8) * (pow(s, 220.0) * 26.0 + pow(s, 12.0) * 0.5);
      gl_FragColor = vec4(c, 1.0); }`,
  }));
  scene.add(dome);
  const rt = gen.fromScene(scene, 0.02);
  gen.dispose(); dome.geometry.dispose(); dome.material.dispose();
  return rt;
}
const M = new THREE.Matrix4(), E = new THREE.Euler();
/** Turn the sky so that its top stands over the spot looked at (axes of that spot: east, up, south). */
export function skyOver(scene: THREE.Scene, east: THREE.Vector3, up: THREE.Vector3, south: THREE.Vector3) {
  // three.js looks the sky up through the rotation of the negated angles
  E.setFromRotationMatrix(M.makeBasis(east, up, south).transpose());
  scene.environmentRotation.set(-E.x, -E.y, -E.z);
}
