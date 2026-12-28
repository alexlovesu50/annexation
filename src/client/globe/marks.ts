// The light a unit's own identification lamps throw on the ground round it, in its nation's colour: it tells where a
// unit stands and whose it is, in woods and at night. Light only: it has no edge and nothing stands on it.
import * as THREE from 'three';
import { shine } from './glow';

/** A nation's colour as a lamp shows it: as pure and as bright as it goes. */
export function lampColor(color: string) {
  const c = new THREE.Color(color), least = Math.min(c.r, c.g, c.b) * 0.75;
  c.r -= least; c.g -= least; c.b -= least;
  return c.multiplyScalar(1 / Math.max(c.r, c.g, c.b, 1e-3));
}

const mats = new Map<string, THREE.ShaderMaterial>(), N = 8;
const paint = (color: string) => {
  let m = mats.get(color);
  if (!m) {
    m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      uniforms: { color: { value: lampColor(color) }, marks: shine.marks },
      vertexShader: 'varying vec2 at; void main(){ at = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 color; uniform float marks; varying vec2 at;
        void main(){ float r = length(at), a = max(0.0, 1.0 - r); gl_FragColor = vec4(color * a * a * marks * 0.25, 1.0); }`,
    });
    mats.set(color, m);
  }
  return m;
};

const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
/** On level ground, `r` across the half. */
export function poolOfLight(color: string, r: number) {
  const m = new THREE.Mesh(flat, paint(color)); m.scale.setScalar(r); m.renderOrder = -1; m.userData.unmirrored = true; return m;
}
/** On rolling ground: call the second one with the height of the ground (over the unit's own) whenever the unit has moved. */
export function drapedLight(color: string, r: number): [THREE.Mesh, (height: (x: number, z: number) => number) => void] {
  const g = new THREE.PlaneGeometry(2 * r, 2 * r, N, N).rotateX(-Math.PI / 2), m = new THREE.Mesh(g, paint(color)), p = g.attributes.position as THREE.BufferAttribute;
  m.renderOrder = -1; m.frustumCulled = false; m.userData.unmirrored = true;
  return [m, (height) => { for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i))); p.needsUpdate = true; }];
}
