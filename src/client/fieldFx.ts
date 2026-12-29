// Flashes, tracers, rings and floating words over a battlefield, for battles on the ground, at sea and in the air.
import * as THREE from 'three';
import { KEPT } from './revive';
import type { FieldScene } from './fieldScene';

export interface Fx { o: THREE.Object3D; ttl: number; life: number; tick?: (k: number) => void; end?: () => void }

/** Everything short-lived hangs in `fxG`; `step` moves it on. */
export function fieldFx(toWorld: FieldScene['toWorld'], fxG: THREE.Group) {
  let fx: Fx[] = [];
  const glow = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d', KEPT)!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const puff = (pos: THREE.Vector3, col: number, size: number, life: number, grow = 1.5, add = true, rise = 0) => {
    const m = new THREE.SpriteMaterial({ map: glow, color: col, transparent: true, depthWrite: false, fog: !add, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
    const sp = new THREE.Sprite(m); sp.position.copy(pos); sp.scale.setScalar(size);
    fxG.add(sp);
    const y0 = pos.y;
    fx.push({ o: sp, ttl: life, life, tick: (k) => { sp.scale.setScalar(size * (1 + (1 - k) * grow)); m.opacity = k * (add ? 1 : 0.7); sp.position.y = y0 + (1 - k) * rise; } });
  };
  const tracer = (a: THREE.Vector3, c: THREE.Vector3, col: number) => {
    const geo = new THREE.BufferGeometry().setFromPoints([a, c]);
    const m = new THREE.LineBasicMaterial({ color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const l = new THREE.Line(geo, m); fxG.add(l);
    fx.push({ o: l, ttl: 0.3, life: 0.3, tick: (k) => { m.opacity = k; } });
  };
  /** A ring on the ground showing the area a barrage or bomb run covers, flashing out then fading. */
  const ring = (x: number, y: number, r: number, col: number, life = 2.2) => {
    const g = new THREE.RingGeometry(r / 1000 - 0.012, r / 1000, 48); g.rotateX(-Math.PI / 2);
    const m = new THREE.MeshBasicMaterial({ color: col, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide });
    const fill = new THREE.Mesh(new THREE.CircleGeometry(r / 1000, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.2, depthWrite: false, depthTest: false }));
    const grp = new THREE.Group(); grp.add(new THREE.Mesh(g, m), fill); grp.position.copy(toWorld(x, y, 0.05)); grp.renderOrder = 6; fxG.add(grp);
    fx.push({ o: grp, ttl: life, life, tick: (k) => { const sc = k > 0.85 ? 0.3 + (1 - k) / 0.15 * 0.7 : 1; grp.scale.setScalar(sc); m.opacity = Math.min(1, k * 1.6); (fill.material as THREE.MeshBasicMaterial).opacity = 0.22 * k; } });
  };
  /** Floating text over a unit or a spot: what a strike or barrage did ("-1", "MISS"). */
  const tag = (pos: THREE.Vector3, text: string, col: string, life = 1.8, big = 1) => {
    const c = document.createElement('canvas'); c.width = 320; c.height = 80;
    const x = c.getContext('2d', KEPT)!;
    x.font = '900 50px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineJoin = 'round'; x.lineWidth = 10; x.strokeStyle = 'rgba(0,0,0,.8)'; x.strokeText(text, 160, 42); x.fillStyle = col; x.fillText(text, 160, 42);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, sizeAttenuation: false, fog: false });
    const w0 = 0.17 * big, h0 = 0.0425 * big;
    const sp = new THREE.Sprite(m); sp.scale.set(w0, h0, 1); sp.renderOrder = 12;
    const done = () => { tex.dispose(); m.dispose(); };
    const y0 = pos.y + 0.34; sp.position.copy(pos); sp.position.y = y0; fxG.add(sp);
    // pops in a little too big, settles, floats up and fades
    fx.push({ o: sp, ttl: life, life, tick: (k) => {
      const a = 1 - k, pop = a < 0.1 ? 0.5 + a / 0.1 * 0.8 : a < 0.2 ? 1.3 - (a - 0.1) / 0.1 * 0.3 : 1;
      sp.scale.set(w0 * pop, h0 * pop, 1); sp.position.y = y0 + a * 0.3; m.opacity = Math.min(1, k * 3);
    }, end: done });
  };
  const step = (dt: number) => {
    const was = fx; fx = [];   // an effect may start others
    const left = was.filter((e) => {
      e.ttl -= dt;
      if (e.ttl <= 0) { fxG.remove(e.o); e.end?.(); return false; }
      e.tick?.(e.ttl / e.life);
      return true;
    });
    fx = [...left, ...fx];
  };
  return { glow, puff, tracer, ring, tag, step, add: (e: Fx) => { fx.push(e); } };
}
