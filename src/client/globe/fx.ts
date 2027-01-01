// What goes off over the globe: explosions, bursts, smoke and flashes (vapour.ts), and the rings that mark a place.
import * as THREE from 'three';
import { KEPT } from '../revive';
import { Vapour, SMOKE, type Daylight } from './vapour';

const ringTex = (() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const c = cv.getContext('2d', KEPT)!;
  const g = c.createRadialGradient(64, 64, 40, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,200,120,0)'); g.addColorStop(0.7, 'rgba(255,220,160,.9)'); g.addColorStop(1, 'rgba(255,160,60,0)');
  c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
})();

interface Ring { m: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; t: number; dur: number; size: number; strong: number }
/** The radius of a common fireball, in radii of the globe. */
const BALL = 0.017;

export class Fx {
  group = new THREE.Group();
  readonly vapour: Vapour;
  private rings: Ring[] = [];
  private plane = new THREE.PlaneGeometry(1, 1);
  constructor(light: () => Daylight) { this.vapour = new Vapour(light); this.group.userData.glows = true; this.group.add(this.vapour.mesh); }
  private up = (p: THREE.Vector3) => p.clone().normalize();

  /** Something blows up on the ground at `pos`, or on the sea. */
  explode(pos: THREE.Vector3, k = 1, wet = false) { this.vapour.blast(pos, this.up(pos), BALL * k, k < 0.5 ? 0.4 : 1, wet); if (k > 0.5) this.shockwave(pos, 0.1 * k, 0.55, 0xd9cbb4, 0.3); }
  /** Something blows up in the air. */
  burst(pos: THREE.Vector3, k = 1) { this.vapour.burst(pos, this.up(pos), BALL * 1.25 * k, k < 0.7 ? 0.5 : 1); }
  /** An interceptor that found nothing destroys itself. */
  fizzle(pos: THREE.Vector3) { this.vapour.burst(pos, this.up(pos), BALL * 0.4, 0.3); }
  /** Small flash, e.g. gunfire. */
  flash(pos: THREE.Vector3, k = 1, color = 0xffe0a0) { this.vapour.flash(pos, 0.011 * k, color, 0.18, 1.8); }
  /** A puff of smoke, rising. */
  smoke(pos: THREE.Vector3, k = 1) { this.vapour.smoke(pos, this.up(pos), 0.017 * k, SMOKE, 2.4, 0.5); }
  /** The bomb. */
  nuke(pos: THREE.Vector3, k = 1) { this.vapour.nuke(pos, this.up(pos), 0.026 * k); }

  /** A ring running out over the ground from a place. */
  shockwave(pos: THREE.Vector3, size: number, dur: number, color = 0xffffff, strong = 1) {
    const mat = new THREE.MeshBasicMaterial({ map: ringTex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const m = new THREE.Mesh(this.plane, mat), up = this.up(pos); m.userData.glows = false;   // a shock wave, not a light
    m.position.copy(up).multiplyScalar(1.0015); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), up); m.scale.setScalar(size * 0.1);
    this.group.add(m); this.rings.push({ m, t: 0, dur, size, strong });
  }

  update(dt: number, eye: THREE.Vector3) {
    this.vapour.update(dt, eye);
    this.rings = this.rings.filter((r) => {
      r.t += dt; const f = r.t / r.dur;
      if (f >= 1) { r.m.removeFromParent(); r.m.material.dispose(); return false; }
      r.m.scale.setScalar(r.size * (0.1 + 0.9 * (1 - (1 - f) * (1 - f)))); r.m.material.opacity = r.strong * (1 - f) * Math.min(1, f / 0.1); return true;
    });
  }
  /** All smoke and fire gone at once. */
  clear() { this.vapour.clear(); }
  dispose() { this.vapour.dispose(); for (const r of this.rings) r.m.material.dispose(); this.plane.dispose(); }
}
