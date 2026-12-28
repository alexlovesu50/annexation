// Colour grading, as a film is graded: shadows and lights each take a slight tint, contrast and colour are set for the
// hour and the weather. It is worked into the tone mapping that every material ends with, so it needs no picture of
// its own and costs a phone next to nothing. All zeros leave the colours as they are.
import * as THREE from 'three';
import { OutputShader } from 'three/examples/jsm/shaders/OutputShader.js';

type Three = { x: number; y: number; z: number };
export interface Grade {
  /** Added to the dark parts. */ low: [number, number, number];
  /** Share by which the bright parts gain. */ high: [number, number, number];
  /** Contrast, colour (dull colours gain more than strong ones), lift of the darkest parts. */ mix: [number, number, number];
}
// plain objects on purpose: three.js copies vectors for each material, but passes these on, so all share them
const low: Three = { x: 0, y: 0, z: 0 }, high: Three = { x: 0, y: 0, z: 0 }, mix: Three = { x: 0, y: 0, z: 0 };
export const gradeUniforms = { gradeLow: { value: low }, gradeHigh: { value: high }, gradeMix: { value: mix } };

/** Set before drawing a scene: globe and battle each have their own. */
export function gradeTo(g: Grade) {
  [low.x, low.y, low.z] = g.low; [high.x, high.y, high.z] = g.high; [mix.x, mix.y, mix.z] = g.mix;
}

const GLSL = `
uniform vec3 gradeLow, gradeHigh, gradeMix;
vec3 graded(vec3 c) {
  vec3 g = pow(c, vec3(0.4545));
  g = mix(g, g * g * (3.0 - 2.0 * g), gradeMix.x) + gradeMix.z * (1.0 - g) * (1.0 - g);
  float l = dot(g, vec3(0.3, 0.59, 0.11)), dark = 1.0 - l;
  g += gradeLow * dark * dark * smoothstep(0.0, 0.2, l + 0.06);
  g *= 1.0 + gradeHigh * l;
  float most = max(g.r, max(g.g, g.b)), least = min(g.r, min(g.g, g.b));
  g = mix(vec3(dot(g, vec3(0.3, 0.59, 0.11))), g, 1.0 + gradeMix.y * (gradeMix.y > 0.0 ? 1.0 - (most - least) : 1.0));
  return pow(clamp(g, 0.0, 1.0), vec3(2.2));
}
`;
const chunk = THREE.ShaderChunk as Record<string, string>, name = 'tonemapping_pars_fragment', aces = 'vec3 ACESFilmicToneMapping( vec3 color ) {';
if (!chunk[name].includes('graded(')) {
  const at = chunk[name].indexOf(aces), end = chunk[name].indexOf('return saturate( color );', at);
  if (at > 0 && end > 0) chunk[name] = chunk[name].slice(0, at) + GLSL + chunk[name].slice(at, end) + 'return graded( saturate( color ) );' + chunk[name].slice(end + 25);
  for (const s of Object.values(THREE.ShaderLib)) Object.assign(s.uniforms, gradeUniforms);
  Object.assign(OutputShader.uniforms, gradeUniforms);
}

/** The map: clear air, a breath of warmth in the lights and of blue in the shade. */
export const GLOBE: Grade = { low: [-0.012, 0.002, 0.02], high: [0.03, 0.01, -0.025], mix: [0.16, 0.14, 0] };
