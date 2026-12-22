// Radar beams on the globe: the coverage sector starts at the radar station and turns with its dish.
// A tracking radar holds dish and sector on its bearing; a searching one (and a 360° phased array) keeps turning.
import * as THREE from 'three';
import { RADAR_ARC, RADAR_RANGE_KM } from '../../shared/data';
import type { RadarSite } from '../../shared/types';
import { mapToVec } from './geo';

/** Before it is turned, the dish of the radar model looks along its +Z. */
const DISH0 = -Math.PI / 2;
/** How fast a searching dish turns (rad/s). */
const SWEEP = 0.9;

export interface RadarRig {
  dish: THREE.Object3D | null;   // turned about its Y
  beam: THREE.Object3D | null;   // the sector, turned about the local up axis
  off: number;                   // beam angle = dish angle + off
  fixed: number | null;          // dish angle when held; null while turning
  angle: number;
}

/** Angle about the local up axis (rotation.y convention) of the bearing `b` (degrees from north) seen in a frame with orientation `q` at map point (mx, my). */
function bearingAngle(mx: number, my: number, q: THREE.Quaternion, b: number) {
  const sx = stretch(my), r = (b * Math.PI) / 180;
  const d = mapToVec(mx + Math.sin(r) * 0.5 * sx, my - Math.cos(r) * 0.5).sub(mapToVec(mx, my)).applyQuaternion(q.clone().invert());
  return Math.atan2(-d.z, d.x);
}
/** Map x units per km-equivalent at this map row (longitude lines close in toward the poles). */
const stretch = (my: number) => 1 / Math.max(0.2, Math.cos(((78 - my / 6) * Math.PI) / 180));

/** A fan from the radar out to `rad` map units, `arc` degrees wide, centred on north; vertices in the frame (pos, q). */
function fan(mx: number, my: number, pos: THREE.Vector3, q: THREE.Quaternion, rad: number, arc: number, rgb: [number, number, number], a0: number, a1: number) {
  const inv = q.clone().invert(), sx = stretch(my);
  const RINGS = 8, STEPS = Math.max(12, Math.round(arc / 4));
  const P: number[] = [], C: number[] = [], I: number[] = [];
  const at = (d: number, deg: number) => {
    const r = (deg * Math.PI) / 180;
    return mapToVec(mx + Math.sin(r) * d * sx, my - Math.cos(r) * d, 1.0012).sub(pos).applyQuaternion(inv);
  };
  for (let j = 0; j <= RINGS; j++) for (let i = 0; i <= STEPS; i++) {
    const v = at((rad * j) / RINGS, -arc / 2 + (arc * i) / STEPS);
    P.push(v.x, v.y, v.z);
    C.push(rgb[0], rgb[1], rgb[2], a0 + (a1 - a0) * (j / RINGS));
  }
  const W = STEPS + 1;
  for (let j = 0; j < RINGS; j++) for (let i = 0; i < STEPS; i++) {
    const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
    I.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4));
  g.setIndex(I);
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  mesh.renderOrder = 2;
  // rim: the arc and, short of a full circle, the two edges back to the radar
  const rim: THREE.Vector3[] = [];
  if (arc < 360) rim.push(new THREE.Vector3());
  for (let i = 0; i <= STEPS; i++) rim.push(at(rad, -arc / 2 + (arc * i) / STEPS));
  if (arc < 360) rim.push(new THREE.Vector3());
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(rim), new THREE.LineBasicMaterial({ color: new THREE.Color(...rgb), transparent: true, opacity: 0.55, depthWrite: false }));
  line.renderOrder = 3;
  const grp = new THREE.Group(); grp.add(mesh, line);
  return grp;
}

/** A thin line from the radar out to `rad`, pointing north. A ribbon, not a GL line: those are one device pixel wide, hardly visible on a phone. */
function needle(mx: number, my: number, pos: THREE.Vector3, q: THREE.Quaternion, rad: number, rgb: [number, number, number]) {
  const inv = q.clone().invert(), sx = stretch(my), half = rad * 0.005, RINGS = 12;
  const P: number[] = [], C: number[] = [], I: number[] = [];
  for (let j = 0; j <= RINGS; j++) {
    for (const side of [-half, half]) {
      const v = mapToVec(mx + side * sx, my - (rad * j) / RINGS, 1.0014).sub(pos).applyQuaternion(inv);
      P.push(v.x, v.y, v.z); C.push(rgb[0], rgb[1], rgb[2], 0.85 - 0.35 * (j / RINGS));
    }
    if (j) { const a = (j - 1) * 2; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4));
  g.setIndex(I);
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  mesh.renderOrder = 3;
  return mesh;
}

/**
 * Aim a radar station and, for the viewer's own radars, draw its coverage.
 * `model` is already placed on the globe; (mx, my) is its map position. Returns the rig to animate and the beam
 * object to add to the scene (null when nothing is drawn).
 */
export function rigRadar(model: THREE.Object3D, dish: THREE.Object3D | null, mx: number, my: number, site: RadarSite, tier: number, mine: boolean) {
  const q = model.quaternion, pos = model.position.clone();
  const arc = RADAR_ARC[Math.max(1, tier)];
  const full = arc >= 360;
  const turning = site.emitting && (full || site.mode === 'search');
  const north = bearingAngle(mx, my, q, 0);
  const rig: RadarRig = { dish, beam: null, off: DISH0 - north, fixed: turning ? null : bearingAngle(mx, my, q, site.facing) - DISH0, angle: Math.random() * Math.PI * 2 };
  if (!mine || !tier) return { rig, beam: null };
  const rad = (RADAR_RANGE_KM[tier] / 111) * 6;
  const on = site.emitting;
  const green: [number, number, number] = [0.31, 1, 0.67], grey: [number, number, number] = [0.63, 0.63, 0.63];
  const outer = new THREE.Group(); outer.position.copy(pos); outer.quaternion.copy(q);
  const inner = new THREE.Group(); outer.add(inner);
  if (full) {
    // phased array: all round, with one thin line turning to show that it is on
    outer.add(fan(mx, my, pos, q, rad, 360, on ? green : grey, on ? 0.2 : 0.12, on ? 0.03 : 0.02));
    if (on) inner.add(needle(mx, my, pos, q, rad, green));
  } else {
    inner.add(fan(mx, my, pos, q, rad, arc, on ? green : grey, on ? 0.3 : 0.15, on ? 0.04 : 0.02));
    // a searching radar sweeps the whole circle: mark its reach
    if (site.mode === 'search') {
      const ring = fan(mx, my, pos, q, rad, 360, green, 0, 0);
      (ring.children[1] as THREE.Line).material = new THREE.LineBasicMaterial({ color: new THREE.Color(...green), transparent: true, opacity: 0.3, depthWrite: false });
      ring.remove(ring.children[0]);
      outer.add(ring);
    }
  }
  rig.beam = inner;
  return { rig, beam: outer };
}

/** Turn the dishes and their beams. */
export function animateRadars(rigs: RadarRig[], dt: number) {
  for (const r of rigs) {
    if (r.fixed === null) r.angle += dt * SWEEP;
    const a = r.fixed ?? r.angle;
    if (r.dish) r.dish.rotation.y = a;
    if (r.beam) r.beam.rotation.y = a + r.off;
  }
}
