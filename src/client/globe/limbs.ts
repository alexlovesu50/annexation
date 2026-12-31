// Takes the sculpted vehicles apart into what moves on its own: hull, turret, gun. The sculpts are put together from
// hundreds of closed pieces, so nothing is cut: every piece goes where its place on the model says. The wheels and the
// tracks stay with the hull and learn to give way to the ground (morph targets). rig.ts moves it all.
import * as THREE from 'three';

type V3 = [number, number, number];
/** A piece: its middle (u along the model 0…1, h height 0…1, s across it −1…1), its lowest point and its length along. */
export interface Piece { u: number; h: number; s: number; low: number; long: number }
interface Joints {
  turret: (p: Piece) => boolean; at: V3;
  gun?: (p: Piece) => boolean; pivot?: V3;
  /** Angle of the gun as it was sculpted, how far down and up it goes, and the muzzle's place (u). */
  rest?: number; low?: number; high?: number; tip?: number;
  /** Where the hull itself ends (u), if the gun reaches over it. */
  hull?: [number, number];
  /** What the gun needs no more once it moves. */
  drop?: (p: Piece) => boolean;
  /** Running gear: from fully to not at all giving way (height in lengths of the model), and the three places (u) where it is told how the ground lies. */
  gear?: { full: number; none: number; at: V3 };
}
const near = (x: number, at: number, r: number) => Math.abs(x - at) < r;
export const JOINTS: Record<string, Joints> = {
  tank: {
    turret: (p) => p.h > 0.59 && p.low > 0.52, at: [0.41, 0.53, 0.05], gun: (p) => p.u > 0.545 && near(p.s, 0.055, 0.16) && p.h > 0.56, pivot: [0.57, 0.625, 0.05],
    rest: 0, low: -0.14, high: 0.35, tip: 1, hull: [0.03, 0.78], gear: { full: 0.05, none: 0.095, at: [0.16, 0.39, 0.62] },
  },
  artillery: {
    turret: (p) => p.h > 0.47 && p.low > 0.44, at: [0.25, 0.45, 0], gun: (p) => p.u > 0.455 && near(p.s, -0.04, 0.22) && p.h > 0.52, pivot: [0.47, 0.585, -0.04],
    rest: 0.115, low: -0.06, high: 1.1, tip: 1, hull: [0.04, 0.74], drop: (p) => near(p.u, 0.735, 0.022) && p.long < 0.06 && p.h > 0.44 && Math.abs(p.s) < 0.3, gear: { full: 0.075, none: 0.125, at: [0.16, 0.38, 0.62] },
  },
  aaa: {
    turret: (p) => p.h > 0.42 && p.u < 0.82, at: [0.49, 0.41, 0], gun: (p) => Math.abs(p.s) > 0.36 && p.u > 0.33 && p.u < 0.9 && p.h > 0.47 && p.low > 0.435, pivot: [0.48, 0.54, 0],
    rest: 0.24, low: -0.1, high: 1.2, tip: 0.88, gear: { full: 0.075, none: 0.12, at: [0.24, 0.53, 0.82] },
  },
  mech: { turret: (p) => p.u > 0.14 && p.u < 0.61 && p.low > 0.375 && p.h > 0.402 && Math.abs(p.s) < 0.82, at: [0.4, 0.38, 0], gear: { full: 0.1, none: 0.16, at: [0.2, 0.47, 0.78] } },
  sam: { turret: (p) => p.u < 0.6 && p.low > 0.225 && !(p.u > 0.4 && p.h < 0.3), at: [0.25, 0.23, 0] },
};

/** The pieces a shape is made of: for each corner of its index the number of its piece. */
export function pieces(at: ArrayLike<number>, index: ArrayLike<number>) {
  const key = new Map<string, number>(), up: number[] = [], id = new Int32Array(at.length / 3);
  for (let i = 0; i < id.length; i++) { const k = Math.round(at[i * 3] * 2e4) + ',' + Math.round(at[i * 3 + 1] * 2e4) + ',' + Math.round(at[i * 3 + 2] * 2e4); let n = key.get(k); if (n === undefined) { n = up.length; key.set(k, n); up.push(n); } id[i] = n; }
  const root = (x: number) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; };
  for (let t = 0; t < index.length; t += 3) { const a = root(id[index[t]]); up[root(id[index[t + 1]])] = a; up[root(id[index[t + 2]])] = a; }
  return Array.from(index, (i) => root(id[i]));
}

/** Only the triangles of `g` that `mine` picks (by their first corner in the index), with just the corners they use. */
function part(g: THREE.BufferGeometry, mine: (t: number) => boolean) {
  const idx = g.index!, to = new Map<number, number>(), index: number[] = [];
  for (let t = 0; t < idx.count; t += 3) if (mine(t)) for (let q = 0; q < 3; q++) { const i = idx.getX(t + q); let n = to.get(i); if (n === undefined) { n = to.size; to.set(i, n); } index.push(n); }
  const out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes) as [string, THREE.BufferAttribute][]) {
    const w = a.itemSize, arr = new Float32Array(to.size * w); for (const [i, n] of to) for (let q = 0; q < w; q++) arr[n * w + q] = a.getComponent(i, q);
    out.setAttribute(name, new THREE.BufferAttribute(arr, w));
  }
  out.setIndex(index); out.addGroup(0, index.length, 0); out.userData = { ...g.userData }; out.computeBoundingBox(); out.computeBoundingSphere();
  return out;
}

/** The painted model with its joints; the model itself where there are none. */
export function* jointed(root: THREE.Object3D, id: string) {
  const J = JOINTS[id], meshes: THREE.Mesh[] = [];
  root.updateMatrixWorld(true); root.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
  if (!J || meshes.length !== 1) return root;
  const m = meshes[0], g = m.geometry, box = new THREE.Box3().setFromObject(root), size = box.getSize(new THREE.Vector3()), mid = (box.min.z + box.max.z) / 2, L = size.x;
  const v = new THREE.Vector3(), P = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < P.length / 3; i++) v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(m.matrixWorld).toArray(P, i * 3);
  yield;
  const idx = g.index!.array, of = pieces(P, idx), found = new Map<number, { lo: V3; hi: V3 }>();
  yield;
  of.forEach((c, t) => { let b = found.get(c); if (!b) found.set(c, (b = { lo: [9, 9, 9], hi: [-9, -9, -9] })); for (let a = 0; a < 3; a++) { const x = P[idx[t] * 3 + a]; b.lo[a] = Math.min(b.lo[a], x); b.hi[a] = Math.max(b.hi[a], x); } });
  const limb = new Map<number, 'hull' | 'turret' | 'gun' | 'gone'>(), rolls = new Map<number, (i: number) => [number, number]>(), gear = J.gear;
  for (const [c, { lo, hi }] of found) {
    const p: Piece = { u: ((lo[0] + hi[0]) / 2 - box.min.x) / L, h: ((lo[1] + hi[1]) / 2 - box.min.y) / size.y, s: ((lo[2] + hi[2]) / 2 - mid) / (size.z / 2), low: (lo[1] - box.min.y) / size.y, long: (hi[0] - lo[0]) / L };
    limb.set(c, J.drop?.(p) ? 'gone' : J.gun?.(p) ? 'gun' : J.turret(p) ? 'turret' : 'hull');
    if (!gear || Math.abs(p.s) < 0.45 || (lo[1] - box.min.y) / L > 0.09) continue;
    // a wheel goes up and down whole, a track gives way link by link
    const give = (y: number) => Math.max(0, Math.min(1, (gear.none - y) / (gear.none - gear.full))), whole = p.long < 0.25 ? give(((lo[1] + hi[1]) / 2 - box.min.y) / L) : -1;
    rolls.set(c, (i) => (whole >= 0 ? [whole * Math.sign(p.s), (lo[0] + hi[0]) / 2] : [give((P[i * 3 + 1] - box.min.y) / L) * Math.sign(p.s), P[i * 3]]));
  }
  yield;
  if (gear) { const sag = new Float32Array(P.length / 3 * 2); of.forEach((c, t) => { const f = rolls.get(c); if (f) sag.set(f(idx[t]), idx[t] * 2); }); g.setAttribute('sag', new THREE.BufferAttribute(sag, 2)); }
  const place = (q: V3) => new THREE.Vector3(box.min.x + q[0] * L, box.min.y + q[1] * size.y, mid + (q[2] * size.z) / 2), own = m.matrixWorld;
  /** A limb of the model, in a group that turns about `at`. */
  const make = (name: 'hull' | 'turret' | 'gun', at: THREE.Vector3) => {
    const x = new THREE.Mesh(part(g, (t) => limb.get(of[t]) === name), m.material); x.castShadow = x.receiveShadow = true; x.name = name + 'Mesh';
    own.decompose(x.position, x.quaternion, x.scale); x.position.sub(at);
    const o = new THREE.Group(); o.name = name; o.position.copy(at); o.add(x); return o;
  };
  const out = new THREE.Group(), at = place(J.at), turret = make('turret', at); out.add(make('hull', new THREE.Vector3())); yield;
  turret.userData = { rest: J.rest ?? 0, low: J.low ?? 0, high: J.high ?? 0, reach: J.pivot ? (J.tip! - J.at[0]) * L : 0 };
  if (J.gun) { const pivot = place(J.pivot!), gun = make('gun', pivot); gun.position.sub(at); gun.userData.long = (J.tip! - J.pivot![0]) * L; turret.add(gun); }
  if (gear) out.userData.gear = { at: gear.at.map((u) => box.min.x + u * L), side: size.z * 0.38 };
  out.add(turret);
  return out;
}

/** Lets the running gear give way: six shapes, the ground one length higher under the rear, middle and front of the left and the right track. */
export function supple(root: THREE.Object3D) {
  const gear = root.userData.gear as { at: number[] } | undefined; if (!gear) return root;
  root.traverse((o) => {
    const m = o as THREE.Mesh, sag = m.isMesh && m.geometry.attributes.sag; if (!sag) return;
    m.geometry.deleteAttribute('sag');
    if (m.name === 'hullMesh') {
      // straight up as the model stands, in the measure of the mesh
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(m.quaternion.clone().invert()).divideScalar(m.scale.y), shapes = Array.from({ length: 6 }, () => new Float32Array(sag.count * 3));
      for (let i = 0; i < sag.count; i++) {
        const give = sag.getX(i), w = shares(sag.getY(i), gear.at); if (!give) continue;
        for (let k = 0; k < 3; k++) { const a = shapes[k + (give > 0 ? 3 : 0)], f = Math.abs(give) * w[k]; a[i * 3] = up.x * f; a[i * 3 + 1] = up.y * f; a[i * 3 + 2] = up.z * f; }
      }
      m.geometry.morphTargetsRelative = true; m.geometry.morphAttributes.position = shapes.map((a) => new THREE.BufferAttribute(a, 3)); m.updateMorphTargets();
    }
  });
  return root;
}
/** How much each of three places counts at `x`, between them in a straight line. */
export function shares(x: number, at: ArrayLike<number>): V3 {
  if (x <= at[0]) return [1, 0, 0]; if (x >= at[2]) return [0, 0, 1];
  const i = x < at[1] ? 0 : 1, t = (x - at[i]) / (at[i + 1] - at[i]); return i ? [0, 1 - t, t] : [1 - t, t, 0];
}
