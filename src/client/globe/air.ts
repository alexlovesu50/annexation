// The air round the earth. Each line of sight is followed through the thin shell in a few steps: blue is scattered
// everywhere, a pale gleam gathers towards the sun, and the side turned away from it lies in the earth's shadow.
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
        void main() {
          vec3 w = normalize(p - eye); float m = -dot(eye, w), q = dot(eye, eye) - m * m;   // nearest the centre: how far along, how near
          if (q > R * R) discard;
          float s = sqrt(R * R - q), a = max(m - s, 0.0), b = m + s; bool land = q < 1.0 && m > 0.0;
          if (land) b = m - sqrt(1.0 - q);
          float dt = (b - a) / float(STEPS), t = a + dt * 0.5, blue = 0.0, pale = 0.0;
          for (int i = 0; i < STEPS; i++, t += dt) {
            vec3 x = eye + w * t; float r = length(x), up = dot(x, sun) / r;
            float d = exp(-max(r - 1.0, 0.0) / H) * dt, day = smoothstep(-0.22, 0.35, up);
            blue += d * day; pale += d * exp(-max(r - 1.0, 0.0) / H) * day * day;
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
