// The smoke a missile leaves along its path: narrow and bright behind the engine, wide and thin further back.
import * as THREE from 'three';

const size = new THREE.Vector2();
export function smokeTrail(at: (f: number) => THREE.Vector3, steps: number, color: THREE.ColorRepresentation, width: number, reach: number) {
  const n = steps + 1, P = new Float32Array(n * 6), D = new Float32Array(n * 6), S = new Float32Array(n * 4), idx: number[] = [], e = 0.2 / steps;
  for (let i = 0; i < n; i++) {
    const f = i / steps, p = at(f), d = at(Math.min(1, f + e)).sub(at(Math.max(0, f - e))).normalize();
    for (const k of [0, 1]) { p.toArray(P, i * 6 + k * 3); d.toArray(D, i * 6 + k * 3); S[i * 4 + k * 2] = k * 2 - 1; S[i * 4 + k * 2 + 1] = f; }
    if (i < steps) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('dir', new THREE.BufferAttribute(D, 3)); g.setAttribute('side', new THREE.BufferAttribute(S, 2)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    uniforms: { color: { value: new THREE.Color(color) }, px: { value: 0.001 }, half_: { value: width / 2 }, head: { value: 0 }, reach: { value: reach }, gone: { value: 0 } },
    vertexShader: `attribute vec3 dir; attribute vec2 side; uniform float px, half_, head, reach, gone; varying vec2 v;
      void main() { v = side; vec4 mv = modelViewMatrix * vec4(position, 1.0); vec3 a = cross(mv.xyz, (modelViewMatrix * vec4(dir, 0.0)).xyz);
        float age = clamp((head - side.y) / reach, 0.0, 1.0) + gone;
        mv.xyz += a / max(length(a), 1e-6) * side.x * half_ * (0.55 + age * 1.9) * px * abs(mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 color; uniform float head, reach, gone; varying vec2 v;
      void main() {
        if (v.y > head) discard;
        float age = clamp((head - v.y) / reach, 0.0, 1.0), soft = 1.0 - v.x * v.x;
        vec3 c = mix(mix(vec3(1.0, 0.72, 0.36), color, smoothstep(0.0, 0.12, age)), color * 0.8, age);
        gl_FragColor = vec4(c, soft * (0.85 - 0.62 * age) * (1.0 - smoothstep(0.75, 1.0, age)) * (1.0 - gone));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false; mesh.raycast = () => {}; mesh.renderOrder = 3;
  mesh.onBeforeRender = (r, _s, cam) => { r.getSize(size); m.uniforms.px.value = 2 / (cam.projectionMatrix.elements[5] * size.y); m.uniformsNeedUpdate = true; };
  return { mesh, set: (head: number, gone = 0) => { m.uniforms.head.value = head; m.uniforms.gone.value = gone; }, free: () => { mesh.removeFromParent(); g.dispose(); m.dispose(); } };
}
