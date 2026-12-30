// The graphics card builds its programs beside the page: waiting for them here, rather than drawing at once, keeps the
// page from standing still until they are done.
import * as THREE from 'three';

const PATIENCE = 6000;
/** Build everything `scene` is drawn with. `picture`: it is drawn into a picture first, not straight onto the screen.
 *  `under`: the scene whose light falls on it, when it is not a scene itself. */
export async function built(r: THREE.WebGLRenderer, scene: THREE.Object3D, camera: THREE.Camera, picture: boolean, stop: () => boolean, under: THREE.Scene | null = null) {
  try {
    const into = picture ? new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }) : null;
    r.setRenderTarget(into);
    const all = [...(r.compile(scene, camera, under) as unknown as Set<THREE.Material>)], till = performance.now() + PATIENCE;
    r.setRenderTarget(null); into?.dispose();
    const waits = (m: THREE.Material) => (r.properties.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram?.isReady() === false;
    while (!stop() && performance.now() < till && all.some(waits)) await new Promise((z) => setTimeout(z, 10));
  } catch (e) { console.warn('[3d] programs', e); }
}
