// Ships and rigs mirrored in the sea of the globe. The sea is round, but round one ship it is as good as flat: each is
// drawn a second time turned over in the plane of the water under it, into a picture of its own that the sea takes up
// (ground.ts). Only near the surface; from high up nothing of it could be seen.
import * as THREE from 'three';
import { onTouch } from './pace';
import { built } from './ready';

const NEAR = 1.42;
export class SeaMirror {
  private target = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: onTouch() ? 0 : 4 });
  private scene = new THREE.Scene();
  private key = new THREE.DirectionalLight(0xfff1dc, 2.5);
  private sky = new THREE.HemisphereLight(0xcfe2ff, 0x9a8a6c, 1.05);
  private copies: { of: THREE.Object3D; copy: THREE.Object3D; up: THREE.Vector3 }[] = [];
  private size = new THREE.Vector2();
  private flip = new THREE.Matrix4();
  readonly uniforms = { seaMirror: { value: this.target.texture }, mirrored: { value: 0 }, screen: { value: new THREE.Vector2(1, 1) } };
  constructor() { this.scene.add(this.key, this.key.target, this.sky); }

  /** What stands on the sea now. */
  set(list: THREE.Object3D[]) {
    for (const c of this.copies) this.scene.remove(c.copy);
    this.copies = list.map((of) => { const copy = of.clone(true), flags: THREE.Object3D[] = []; copy.traverse((o) => { if ((o as THREE.Sprite).isSprite) flags.push(o); }); for (const o of flags) o.removeFromParent();
      copy.matrixAutoUpdate = false; this.scene.add(copy); return { of, copy, up: new THREE.Vector3() }; });
  }

  /** Build what the mirror is drawn with. */
  async ready(renderer: THREE.WebGLRenderer, view: THREE.Camera, scene: THREE.Scene, stop: () => boolean) {
    this.scene.environment = scene.environment;
    if (this.copies.length) await built(renderer, this.scene, view, true, stop);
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
      const { x, y, z } = up.copy(of.position).normalize(), d = 2;   // the sea has radius 1
      this.flip.set(1 - 2 * x * x, -2 * x * y, -2 * x * z, d * x, -2 * x * y, 1 - 2 * y * y, -2 * y * z, d * y, -2 * x * z, -2 * y * z, 1 - 2 * z * z, d * z, 0, 0, 0, 1);
      copy.matrix.multiplyMatrices(this.flip, of.matrixWorld);
    }
    this.uniforms.mirrored.value = any ? s : 0;
    if (!any) return;
    this.size.multiplyScalar(0.5).ceil();
    if (this.target.width !== this.size.x || this.target.height !== this.size.y) this.target.setSize(this.size.x, this.size.y);
    const up = lit.key.target.position, turn = (v: THREE.Vector3) => v.addScaledVector(up, -2 * v.dot(up));
    this.key.target.position.copy(up); this.key.position.copy(turn(lit.key.position.clone().sub(up)).add(up)); this.key.intensity = lit.key.intensity;
    this.sky.position.copy(lit.sky.position).negate(); this.sky.intensity = lit.sky.intensity;
    this.scene.environment = lit.scene.environment; this.scene.environmentIntensity = lit.scene.environmentIntensity; this.scene.environmentRotation.copy(lit.scene.environmentRotation);
    const was = renderer.getRenderTarget(), color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha(), shade = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.target); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(this.scene, view);
    renderer.setRenderTarget(was); renderer.setClearColor(color, alpha); renderer.shadowMap.autoUpdate = shade;
  }
  dispose() { this.target.dispose(); }
}
