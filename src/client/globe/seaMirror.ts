// Ships and rigs mirrored in the sea of the globe. The sea is round, but round one ship it is as good as flat: each is
// drawn a second time turned over in the plane of the water under it, into a picture of its own that the sea takes up
// (ground.ts). Only near the surface; from high up nothing of it could be seen. The towns on a river or a bay are mirrored
// in their own water in the same way (river.ts): the nearest two, and only what stands above the water.
import * as THREE from 'three';
import { onTouch } from './pace';
import { built } from './ready';
import { LEVEL } from './cities';

const NEAR = 1.42;
export class SeaMirror {
  private target = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: onTouch() ? 0 : 4 });
  private scene = new THREE.Scene();
  private key = new THREE.DirectionalLight(0xfff1dc, 2.5);
  private sky = new THREE.HemisphereLight(0xcfe2ff, 0x9a8a6c, 1.05);
  private copies: { of: THREE.Object3D; copy: THREE.Object3D; up: THREE.Vector3 }[] = [];
  private towns: { at: THREE.Object3D; parts: { of: THREE.Object3D; copy: THREE.Mesh }[] }[] = [];
  private cut = new THREE.PerspectiveCamera();
  private size = new THREE.Vector2();
  private flip = new THREE.Matrix4();
  readonly uniforms = { seaMirror: { value: this.target.texture }, mirrored: { value: 0 }, shown2: { value: 0 }, screen: { value: new THREE.Vector2(1, 1) } };
  constructor() { this.scene.add(this.key, this.key.target, this.sky); }

  /** What stands on the sea now. */
  set(list: THREE.Object3D[]) {
    for (const c of this.copies) this.scene.remove(c.copy);
    this.copies = list.map((of) => { const copy = of.clone(true), flags: THREE.Object3D[] = []; copy.traverse((o) => { if ((o as THREE.Sprite).isSprite) flags.push(o); }); for (const o of flags) o.removeFromParent();
      copy.matrixAutoUpdate = false; this.scene.add(copy); return { of, copy, up: new THREE.Vector3() }; });
  }

  /** The towns whose water is in sight, the nearest first. */
  shore(list: THREE.Object3D[]) {
    const near = list.slice(0, onTouch() ? 1 : 2);
    if (near.length === this.towns.length && near.every((o, i) => o === this.towns[i].at)) return;
    for (const t of this.towns) for (const p of t.parts) this.scene.remove(p.copy);
    this.towns = near.map((at) => {
      const parts: { of: THREE.Object3D; copy: THREE.Mesh }[] = [];
      at.traverse((o) => { if (!o.userData.solid) return; const m = o as THREE.Mesh, copy = new THREE.Mesh(m.geometry, m.material); copy.matrixAutoUpdate = false; copy.visible = false; this.scene.add(copy); parts.push({ of: o, copy }); });
      return { at, parts };
    });
  }
  /** Turned over in the plane through `on` that looks along `n`. */
  private over(n: THREE.Vector3, on: number) { const { x, y, z } = n, d = 2 * on; return this.flip.set(1 - 2 * x * x, -2 * x * y, -2 * x * z, d * x, -2 * x * y, 1 - 2 * y * y, -2 * y * z, d * y, -2 * x * z, -2 * y * z, 1 - 2 * z * z, d * z, 0, 0, 0, 1); }

  /** Build what the mirror is drawn with. */
  async ready(renderer: THREE.WebGLRenderer, view: THREE.Camera, scene: THREE.Scene, stop: () => boolean) {
    this.scene.environment = scene.environment;
    if (this.copies.length || this.towns.length) await built(renderer, this.scene, view, true, stop);
  }

  /** Before each frame. The light is turned over with the ships, or their mirror images would be lit from below. */
  draw(renderer: THREE.WebGLRenderer, view: THREE.PerspectiveCamera, dist: number, lit: { key: THREE.DirectionalLight; sky: THREE.HemisphereLight; scene: THREE.Scene }, all = false) {
    renderer.getDrawingBufferSize(this.size); this.uniforms.screen.value.copy(this.size);
    const s = Math.max(0, Math.min(1, (NEAR - dist) / 0.15)), at = view.position;
    let any = false;
    if (s > 0) for (const { of, copy, up } of this.copies) {
      // a hill of water hides it, or it is too far off
      copy.visible = all || (!!of.parent && of.visible && of.position.dot(at) > 1 && of.position.distanceTo(at) < 0.75);
      if (!copy.visible) continue;
      any = true; of.updateMatrixWorld();
      copy.matrix.multiplyMatrices(this.over(up.copy(of.position).normalize(), 1), of.matrixWorld);   // the sea has radius 1
    }
    const wet = s > 0 ? this.towns.map((t) => { const on = t.at.localToWorld(new THREE.Vector3(0, LEVEL, 0)), n = new THREE.Vector3().setFromMatrixColumn(t.at.matrixWorld, 1).normalize(); return { ...t, on, n }; }).filter((t) => all || (t.at.parent && t.on.distanceTo(at) < 0.34)) : [];
    this.uniforms.mirrored.value = any || wet.length ? s : 0; this.uniforms.shown2.value = wet.length ? s : 0;
    if (!any && !wet.length) return;
    this.size.multiplyScalar(0.5).ceil();
    if (this.target.width !== this.size.x || this.target.height !== this.size.y) this.target.setSize(this.size.x, this.size.y);
    const up = lit.key.target.position, turn = (v: THREE.Vector3) => v.addScaledVector(up, -2 * v.dot(up));
    this.key.target.position.copy(up); this.key.position.copy(turn(lit.key.position.clone().sub(up)).add(up)); this.key.intensity = lit.key.intensity;
    this.sky.position.copy(lit.sky.position).negate(); this.sky.intensity = lit.sky.intensity;
    this.scene.environment = lit.scene.environment; this.scene.environmentIntensity = lit.scene.environmentIntensity; this.scene.environmentRotation.copy(lit.scene.environmentRotation);
    const was = renderer.getRenderTarget(), color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha(), shade = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.target); renderer.setClearColor(0, 0); renderer.clear(); if (any) renderer.render(this.scene, view);
    if (wet.length) {
      const clears = renderer.autoClear; renderer.autoClear = false; for (const { copy } of this.copies) copy.visible = false;
      for (const t of wet) {
        for (const { of, copy } of t.parts) { copy.visible = true; copy.matrix.multiplyMatrices(this.over(t.n, t.n.dot(t.on)), of.matrixWorld); }
        this.cut.copy(view, false); this.below(this.cut, view, t.n, t.on);
        renderer.clearDepth(); renderer.render(this.scene, this.cut);
        for (const { copy } of t.parts) copy.visible = false;
      }
      renderer.autoClear = clears;
    }
    renderer.setRenderTarget(was); renderer.setClearColor(color, alpha); renderer.shadowMap.autoUpdate = shade;
  }
  /** Makes a camera see only what lies under the water, by laying its near plane into it: what stands below the water in
   *  the town would otherwise come to lie above it in the mirror. */
  private below(c: THREE.PerspectiveCamera, view: THREE.Camera, n: THREE.Vector3, on: THREE.Vector3) {
    const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(n.clone().negate(), on).applyMatrix4(view.matrixWorldInverse), e = c.projectionMatrix.elements, k = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant);
    const q = new THREE.Vector4((Math.sign(k.x) + e[8]) / e[0], (Math.sign(k.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); k.multiplyScalar(2 / k.dot(q));
    e[2] = k.x; e[6] = k.y; e[10] = k.z + 1; e[14] = k.w;
  }
  dispose() { this.target.dispose(); }
}
