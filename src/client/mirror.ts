// What flat water shows: the scene drawn once more from below the surface, looking up through it (a planar
// reflection), into a smaller picture that the water then lays over itself.
import * as THREE from 'three';

export class Mirror {
  readonly target: THREE.WebGLRenderTarget;
  /** From a point in the world to its place in the picture. */
  readonly matrix = new THREE.Matrix4();
  private eye = new THREE.PerspectiveCamera();
  private size = new THREE.Vector2();
  constructor(private share: number) {
    this.target = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 0 });
  }
  /** Draw what the level at height `y` reflects, without the water itself, labels and markings. */
  draw(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, y: number, without: THREE.Object3D[]) {
    if (camera.position.y <= y + 0.001) return;
    renderer.getDrawingBufferSize(this.size).multiplyScalar(this.share).ceil();
    if (this.target.width !== this.size.x || this.target.height !== this.size.y) this.target.setSize(this.size.x, this.size.y);
    camera.updateMatrixWorld();
    const e = this.eye, dir = camera.getWorldDirection(new THREE.Vector3()), up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    e.position.copy(camera.position); e.position.y = 2 * y - e.position.y;
    dir.y = -dir.y; up.y = -up.y;
    e.up.copy(up); e.lookAt(dir.add(e.position)); e.near = camera.near; e.far = camera.far;
    e.updateMatrixWorld(); e.projectionMatrix.copy(camera.projectionMatrix);
    this.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(e.projectionMatrix).multiply(e.matrixWorldInverse);
    // the near plane is tilted into the surface, so that nothing under water shows (Lengyel, oblique view frustum)
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y).applyMatrix4(e.matrixWorldInverse), p = e.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(plane.normal.x) + p[8]) / p[0], (Math.sign(plane.normal.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    const c = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); c.multiplyScalar(2 / c.dot(q));
    p[2] = c.x; p[6] = c.y; p[10] = c.z + 1; p[14] = c.w;
    e.projectionMatrixInverse.copy(e.projectionMatrix).invert();
    const hidden: THREE.Object3D[] = without.filter((o) => o.visible);
    scene.traverseVisible((o) => { if (o.userData.unmirrored || o.userData.inMirror || ((o as THREE.Sprite).isSprite && !(o as THREE.Sprite).material.sizeAttenuation)) hidden.push(o); });
    const instead = hidden.flatMap((o) => (o.userData.inMirror as THREE.Object3D | undefined) ?? []);
    for (const o of hidden) o.visible = false;
    for (const o of instead) o.visible = true;
    const was = renderer.getRenderTarget(), shade = renderer.shadowMap.autoUpdate, fresh = renderer.shadowMap.needsUpdate;
    renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false;
    scene.userData.mirrored = true;
    renderer.setRenderTarget(this.target); renderer.clear(); renderer.render(scene, e); renderer.setRenderTarget(was);
    scene.userData.mirrored = false;
    renderer.shadowMap.autoUpdate = shade; renderer.shadowMap.needsUpdate = fresh;
    for (const o of instead) o.visible = false;
    for (const o of hidden) o.visible = true;
  }
  dispose() { this.target.dispose(); }
}
