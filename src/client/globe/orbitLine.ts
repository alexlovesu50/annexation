// The path of a satellite: one smooth ribbon of steady width on screen, soft at the edges, fading out away from the satellite.
import * as THREE from 'three';

const size = new THREE.Vector2();
/** Drawn after the numbers of the cities (10 to 12): paths high in the sky pass in front of what stands on the ground. */
export const SKY = 13;
/** `at(f)`: the point a share f of the way along; `steps`: enough of them that no corner shows. The uniforms `head` and `ahead`:
 *  how far something has come along it, and how much of the line is left beyond that. `tail`: up to where it has gone out, softly over the 0.4 before. */
export function orbitLine(at: (f: number) => THREE.Vector3, steps: number, color: THREE.Color, width: number, strength: number, fade = 0.8) {
  const n = steps + 1, P = new Float32Array(n * 6), D = new Float32Array(n * 6), S = new Float32Array(n * 4), idx: number[] = [], e = 0.25 / steps;
  for (let i = 0; i < n; i++) {
    const f = i / steps, p = at(f), d = at(f + e).sub(at(f - e)).normalize();
    for (const k of [0, 1]) { p.toArray(P, i * 6 + k * 3); d.toArray(D, i * 6 + k * 3); S[i * 4 + k * 2] = k * 2 - 1; S[i * 4 + k * 2 + 1] = f; }
    if (i < steps) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('dir', new THREE.BufferAttribute(D, 3)); g.setAttribute('side', new THREE.BufferAttribute(S, 2)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    uniforms: { color: { value: color.clone().lerp(new THREE.Color(0xffffff), 0.25) }, px: { value: 0.001 }, half_: { value: width / 2 + 0.75 }, strength: { value: strength }, fade: { value: fade }, head: { value: 1 }, ahead: { value: 1 }, tail: { value: 0 } },
    // widened across the line of sight, so it keeps its width from every angle
    vertexShader: `attribute vec3 dir; attribute vec2 side; uniform float px, half_; varying vec2 v;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() { v = side; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); vec3 a = cross(mvPosition.xyz, (modelViewMatrix * vec4(dir, 0.0)).xyz);
        mvPosition.xyz += a / max(length(a), 1e-6) * side.x * half_ * px * abs(mvPosition.z); gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `uniform vec3 color; uniform float half_, strength, fade, head, ahead, tail; varying vec2 v;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        float edge = clamp((1.0 - abs(v.x)) * half_ / 1.5, 0.0, 1.0);
        gl_FragColor = vec4(color, edge * strength * pow(max(1.0 - v.y, 1e-4), fade) * (v.y > head ? ahead : 1.0) * smoothstep(tail - 0.4, tail, v.y + 1e-4));
        #include <colorspace_fragment>
      }`,
  });
  const line = new THREE.Mesh(g, m);
  line.frustumCulled = false; line.raycast = () => {};
  line.onBeforeRender = (r, _s, cam) => { r.getSize(size); m.uniforms.px.value = 2 / (cam.projectionMatrix.elements[5] * size.y); m.uniformsNeedUpdate = true; };
  return line;
}
