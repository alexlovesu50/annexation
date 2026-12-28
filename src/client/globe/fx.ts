// Lightweight sprite particle effects: explosions, smoke, shockwaves, muzzle flashes.
import * as THREE from 'three';
import { KEPT } from '../revive';

function radial(stops: [number, string][]) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const c = cv.getContext('2d', KEPT)!;
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [o, col] of stops) g.addColorStop(o, col);
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const glowTex = radial([[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,240,200,.9)'], [0.6, 'rgba(255,140,40,.35)'], [1, 'rgba(255,80,0,0)']]);
const smokeTex = radial([[0, 'rgba(90,90,90,.85)'], [0.5, 'rgba(60,60,60,.45)'], [1, 'rgba(40,40,40,0)']]);
const ringTex = (() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const c = cv.getContext('2d', KEPT)!;
  const g = c.createRadialGradient(64, 64, 40, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,200,120,0)'); g.addColorStop(0.7, 'rgba(255,220,160,.9)'); g.addColorStop(1, 'rgba(255,160,60,0)');
  c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
})();

interface P { obj: THREE.Object3D; mat: THREE.SpriteMaterial | THREE.MeshBasicMaterial; vel: THREE.Vector3; life: number; max: number; s0: number; s1: number; a0: number; drag: number }

export class Fx {
  group = new THREE.Group();
  private ps: P[] = [];
  constructor() { this.group.userData.glows = true; }
  private ringGeo = new THREE.PlaneGeometry(1, 1);

  private sprite(tex: THREE.Texture, color: number, additive: boolean) {
    const mat = new THREE.SpriteMaterial({ map: tex, color, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    const s = new THREE.Sprite(mat);
    this.group.add(s);
    return { s, mat };
  }
  private add(p: P) {
    if (this.ps.length > 600) { const old = this.ps.shift()!; this.kill(old); }
    this.ps.push(p);
  }
  private kill(p: P) { this.group.remove(p.obj); p.mat.dispose(); }

  /** Explosion at surface point `pos` (normal = pos direction). `k` scales the whole effect. */
  explode(pos: THREE.Vector3, k = 1) {
    const up = pos.clone().normalize();
    const flash = this.sprite(glowTex, 0xffffff, true);
    flash.s.position.copy(pos).addScaledVector(up, 0.004 * k);
    this.add({ obj: flash.s, mat: flash.mat, vel: new THREE.Vector3(), life: 0, max: 0.35, s0: 0.01 * k, s1: 0.06 * k, a0: 1, drag: 1 });
    for (let i = 0; i < 14; i++) {
      const f = this.sprite(glowTex, [0xffa040, 0xff6020, 0xffd070][i % 3], true);
      f.s.position.copy(pos).addScaledVector(up, 0.003 * k);
      const v = randomTangent(up).multiplyScalar((0.01 + Math.random() * 0.03) * k).addScaledVector(up, (0.01 + Math.random() * 0.03) * k);
      this.add({ obj: f.s, mat: f.mat, vel: v, life: 0, max: 0.5 + Math.random() * 0.5, s0: 0.012 * k, s1: 0.004 * k, a0: 1, drag: 0.92 });
    }
    for (let i = 0; i < 10; i++) {
      const sm = this.sprite(smokeTex, 0xffffff, false);
      sm.s.position.copy(pos).addScaledVector(randomTangent(up), Math.random() * 0.01 * k);
      const v = up.clone().multiplyScalar((0.004 + Math.random() * 0.01) * k).addScaledVector(randomTangent(up), 0.004 * k);
      this.add({ obj: sm.s, mat: sm.mat, vel: v, life: -Math.random() * 0.3, max: 2 + Math.random() * 1.5, s0: 0.01 * k, s1: 0.04 * k, a0: 0.75, drag: 0.98 });
    }
    this.shockwave(pos, 0.08 * k, 0.8);
  }

  shockwave(pos: THREE.Vector3, size: number, dur: number, color = 0xffffff) {
    const mat = new THREE.MeshBasicMaterial({ map: ringTex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const m = new THREE.Mesh(this.ringGeo, mat);  m.userData.glows = false;   // a shock wave, not a light
    const up = pos.clone().normalize();
    m.position.copy(up).multiplyScalar(1.0015);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), up);
    this.group.add(m);
    this.add({ obj: m, mat, vel: new THREE.Vector3(), life: 0, max: dur, s0: size * 0.1, s1: size, a0: 1, drag: 1 });
  }

  /** A missile blown up in the air: a white-hot ball, sparks on every side and burning pieces falling away. */
  burst(pos: THREE.Vector3, k = 1) {
    const up = pos.clone().normalize(), any = () => new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    const put = (tex: THREE.Texture, color: number, additive: boolean, vel: THREE.Vector3, life: number, max: number, s0: number, s1: number, a0: number, drag: number) => {
      const f = this.sprite(tex, color, additive); f.s.position.copy(pos);
      this.add({ obj: f.s, mat: f.mat, vel, life, max, s0: s0 * k, s1: s1 * k, a0, drag });
    };
    put(glowTex, 0xffffff, true, new THREE.Vector3(), 0, 0.45, 0.03, 0.13, 1, 1);
    put(glowTex, 0xffb050, true, new THREE.Vector3(), 0, 0.9, 0.02, 0.075, 1, 1);
    for (let i = 0; i < 20; i++) put(glowTex, [0xffffff, 0xffc060, 0xff7a30][i % 3], true, any().multiplyScalar((0.04 + Math.random() * 0.07) * k), 0, 0.45 + Math.random() * 0.45, 0.012, 0.003, 1, 0.93);
    for (let i = 0; i < 6; i++) put(glowTex, 0xff8a3c, true, any().multiplyScalar(0.02 * k).addScaledVector(up, -0.03 - Math.random() * 0.03), 0, 1.3 + Math.random() * 0.7, 0.009, 0.003, 0.95, 0.995);
    for (let i = 0; i < 9; i++) put(smokeTex, 0xffffff, false, any().multiplyScalar(0.012 * k), -Math.random() * 0.15, 1.6 + Math.random() * 1.1, 0.016, 0.05, 0.6, 0.97);
  }
  /** An interceptor that found nothing destroys itself. */
  fizzle(pos: THREE.Vector3) {
    this.flash(pos, 1.6, 0xffe6b0);
    for (let i = 0; i < 4; i++) this.smoke(pos, 0.35);
  }

  /** Small flash, e.g. gunfire. */
  flash(pos: THREE.Vector3, k = 1, color = 0xffe0a0) {
    const f = this.sprite(glowTex, color, true);
    f.s.position.copy(pos);
    this.add({ obj: f.s, mat: f.mat, vel: new THREE.Vector3(), life: 0, max: 0.18, s0: 0.006 * k, s1: 0.016 * k, a0: 1, drag: 1 });
  }

  /** Thin smoke column rising from a burning tile. */
  smoke(pos: THREE.Vector3, k = 1) {
    const up = pos.clone().normalize();
    const sm = this.sprite(smokeTex, 0xbbbbbb, false);
    sm.s.position.copy(pos).addScaledVector(randomTangent(up), Math.random() * 0.008 * k);
    this.add({ obj: sm.s, mat: sm.mat, vel: up.clone().multiplyScalar(0.006 * k), life: 0, max: 2.5, s0: 0.006 * k, s1: 0.03 * k, a0: 0.5, drag: 0.99 });
  }

  update(dt: number) {
    for (let i = this.ps.length - 1; i >= 0; i--) {
      const p = this.ps[i];
      p.life += dt;
      if (p.life < 0) { p.obj.visible = false; continue; }
      p.obj.visible = true;
      const f = p.life / p.max;
      if (f >= 1) { this.kill(p); this.ps.splice(i, 1); continue; }
      p.obj.position.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(Math.pow(p.drag, dt * 60));
      const sc = p.s0 + (p.s1 - p.s0) * (1 - Math.pow(1 - f, 2));
      p.obj.scale.set(sc, sc, sc);
      p.mat.opacity = p.a0 * (1 - f) * (f < 0.1 ? f / 0.1 : 1);
    }
  }
}

function randomTangent(up: THREE.Vector3) {
  const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
  return v.addScaledVector(up, -v.dot(up)).normalize();
}
