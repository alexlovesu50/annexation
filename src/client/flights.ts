// The aircraft over a battle on land or at sea, drawn: their models, the lines behind their wings, their mark on the
// ground, and what they fire and drop. Where each one flies is worked out in sorties.ts.
import * as THREE from 'three';
import type { WAir, WEvent, WSide } from '../shared/wego/sim';
import { Contrails } from './contrail';
import { Tracers, airMark, wreck } from './airFx';
import { falling } from './flyer';
import { Sorties, isPlane, place, type Acts, type Field, type Plane, type Spot } from './sorties';
import type { fieldFx } from './fieldFx';
import type { Daylight, Vapour } from './globe/vapour';
import { PALE } from './globe/vapour';
import { missile } from './globe/missiles';

export interface FlightsOf extends Field {
  scene: THREE.Scene; fxG: THREE.Group; fx: ReturnType<typeof fieldFx>; vapour: Vapour; light: () => Daylight; lite: boolean;
  wet: (x: number, z: number) => boolean; make: (type: 'fighter' | 'bomber', owner: string) => THREE.Object3D; colour: (owner: string) => string;
  /** A unit on the field that fires at them, now. */
  gun: (id: string) => { at: THREE.Vector3; owner: string; missile: boolean } | null;
  /** Something goes off on the ground. */
  shake: (x: number, z: number, r: number) => void;
}
const SCALE = 0.4, UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
interface Seen { g: THREE.Group; model: THREE.Object3D; mark: ReturnType<typeof airMark>; tips: number; tint: THREE.Color }

export class Flights {
  private air: Sorties; private seen = new Map<string, Seen>(); private trails: Contrails; private guns = new Tracers(); private group = new THREE.Group(); private l = new THREE.Vector3(); private r = new THREE.Vector3(); private playing = false; private last = 0;
  constructor(private o: FlightsOf) {
    this.air = new Sorties(o); this.trails = new Contrails(o.lite, o.light, () => o.scene.fog);
    o.scene.add(this.group, this.trails.mesh); o.fxG.add(this.guns.mesh);
  }
  private see(p: Plane) {
    let s = this.seen.get(p.id); if (s) return s;
    const g = new THREE.Group(), model = this.o.make(p.kind, p.owner), tint = new THREE.Color(0xffffff).lerp(new THREE.Color(this.o.colour(p.owner)), 0.42), big = p.kind === 'bomber';
    this.dress(model); g.add(model); const mark = airMark(big, big ? 0.62 : 0.36, this.o.colour(p.owner)); this.group.add(g, mark.g);
    const box = new THREE.Box3().setFromObject(model); this.seen.set(p.id, (s = { g, model, mark, tint, tips: Math.min(box.max.z, -box.min.z) * (big ? 0.42 : 0.94) })); return s;
  }
  private dress(m: THREE.Object3D) { m.scale.setScalar(SCALE); m.rotation.order = 'YZX'; m.traverse((q) => { q.castShadow = false; }); }   // only the mark right below it: a shadow thrown aside by a low sun would show another place
  /** The real models have arrived. */
  redo() { for (const p of this.air.planes.values()) { const s = this.seen.get(p.id); if (!s) continue; const m = this.o.make(p.kind, p.owner); this.dress(m); m.rotation.copy(s.model.rotation); s.g.remove(s.model); s.g.add(m); s.model = m; } }

  begin(events: WEvent[], air: WAir[]) { this.air.roster(air); this.air.begin(events, (id) => !!air.find((a) => a.id === id)?.alive); this.trails.clear(); this.guns.clear(); this.playing = true; this.last = 0; }
  /** `t`: step of the round, null between rounds; `dt`: seconds since the last picture, `fast` how much faster the film runs. */
  update(t: number | null, dt: number, fast: number, air: WAir[]) {
    this.air.roster(air); if (!this.air.planes.size) return;
    const secs = Math.min(0.2, dt * (t === null ? 1 : fast));
    if (t === null && this.playing) { this.air.settle(air, this.last < 36); this.playing = false; }
    if (t !== null) this.last = t;
    this.air.step(t, secs, this.acts);
    for (const p of this.air.planes.values()) {
      const s = this.see(p), f = p.f; s.g.visible = s.mark.g.visible = !p.gone; if (p.gone) continue;
      s.g.position.set(f.x, f.y, f.z); s.model.rotation.set(f.bank, -f.h, f.nose, 'YZX');
      const gy = this.o.ground(f.x, f.z); s.mark.lay(f.x, gy + 0.02, f.z, f.h, f.y - gy);
      // wing tips: across the heading, up and down with the bank
      const c = Math.cos(f.bank) * s.tips, d = Math.sin(f.bank) * s.tips, sx = -Math.sin(f.h), sz = Math.cos(f.h), bx = f.x - Math.cos(f.h) * 0.09, bz = f.z - Math.sin(f.h) * 0.09, hard = Math.min(1, Math.abs(f.bank) / 1.1);
      this.l.set(bx - sx * c, f.y + d, bz - sz * c); this.r.set(bx + sx * c, f.y - d, bz + sz * c);
      if (p.kind === 'bomber') this.trails.lay(p.id, this.l, this.r, 0.75, s.tint, 0.016, 5.5); else this.trails.lay(p.id, this.l, this.r, 0.4 + 0.6 * hard, s.tint, 0.0085, 3.6);
    }
    this.trails.update(secs); this.guns.update(secs);
  }

  private at(p: Plane | Spot) { const q = place(p, this.o.ground); return new THREE.Vector3(q.x, q.y, q.z); }
  private near(v: THREE.Vector3, r: number) { return v.add(new THREE.Vector3().randomDirection().multiplyScalar(r * Math.random())); }
  /** A missile on its flame from `from` to wherever `to` is, trailing smoke; it goes off after `secs`. */
  private fly(shape: 'guard' | 'skimmer', owner: string, from: THREE.Vector3, first: THREE.Vector3, to: () => THREE.Vector3, secs: number, end: (p: THREE.Vector3) => void) {
    const { fx, fxG, vapour } = this.o, o = new THREE.Group(), m = new THREE.SpriteMaterial({ map: fx.glow, color: 0xffb060, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), flame = new THREE.Sprite(m);
    flame.position.x = -0.6; o.add(missile(shape, this.o.colour(owner)), flame); o.scale.setScalar(0.15); o.position.copy(from); fxG.add(o);
    const bend = from.clone().addScaledVector(first, from.distanceTo(to()) * 0.45), last = from.clone(), way = new THREE.Vector3(), now = new THREE.Vector3();
    fx.add({ o, ttl: secs, life: secs, tick: (k) => {
      const f = 1 - k, b = to(); now.copy(from).multiplyScalar(k * k).addScaledVector(bend, 2 * k * f).addScaledVector(b, f * f);
      way.copy(now).sub(o.position); if (way.lengthSq() > 1e-7) o.quaternion.setFromUnitVectors(X, way.normalize());
      o.position.copy(now); flame.scale.setScalar(0.5 + Math.random() * 0.3);
      for (let n = 0; n < 5 && last.distanceTo(now) > 0.055; n++) { last.addScaledVector(way.copy(now).sub(last).normalize(), 0.055); vapour.smoke(last, UP, 0.055, PALE, 1.1, 0.5); }
    }, end: () => { m.dispose(); end(to()); } });
  }
  private acts: Acts = {
    tracer: (p, at, hits) => {
      const { vapour, wet } = this.o, a = this.at(p), c = this.at(at), way = new THREE.Vector3(Math.cos(p.f.h), 0, Math.sin(p.f.h)); a.addScaledVector(way, 0.17).y -= 0.01;
      if (isPlane(at)) { c.addScaledVector(new THREE.Vector3(Math.cos(at.f.h), 0, Math.sin(at.f.h)), at.f.v * a.distanceTo(c) / 7); this.near(c, hits ? 0.05 : 0.16); c.add(c.clone().sub(a).multiplyScalar(0.35)); this.guns.shoot(a, c); }
      else { this.near(c, 0.13); c.y = this.o.ground(c.x, c.z) + 0.01; this.guns.shoot(a, c, 7, Math.random() < 0.5 ? (q) => vapour.hit(q, UP, 0.045, wet(q.x, q.z)) : undefined); }
      if (Math.random() < 0.5) vapour.flash(a, 0.055);
    },
    missile: (p, at, secs, n) => {
      const way = new THREE.Vector3(Math.cos(p.f.h), -0.12, Math.sin(p.f.h)).normalize(), { vapour, fx, wet } = this.o, big = !isPlane(at);
      const one = (k: number) => this.fly(big ? 'skimmer' : 'guard', p.owner, this.at(p).add(new THREE.Vector3(0, -0.04, 0)), way, () => this.at(at).add(new THREE.Vector3(k * 0.05, 0, k * 0.04)), secs, (q) => { if (big) { fx.puff(q, 0xff8a3c, 0.3, 0.5, 1); vapour.blast(q, UP, 0.17, 0.7, wet(q.x, q.z)); this.o.shake(q.x, q.z, 0.35); } });
      one(0); if (big && wet(at.x, at.z)) one(1); void n;
    },
    bombs: (p, at, secs, n) => {
      const { fx, fxG, vapour, wet } = this.o, many = n * 3, run = new THREE.Vector3(Math.cos(p.f.h), 0, Math.sin(p.f.h)), from0 = this.at(p), to0 = this.at(at), sea = wet(at.x, at.z);
      for (let k = 0; k < many; k++) {
        const i = k - (many - 1) / 2, late = Math.max(0, k * 0.07), o = missile('bomb', this.o.colour(p.owner)).clone(); o.scale.setScalar(0.15); o.visible = false; fxG.add(o);
        const from = from0.clone().addScaledVector(run, p.f.v * late), to = to0.clone().addScaledVector(run, i * 0.085).add(new THREE.Vector3((Math.random() - 0.5) * 0.12, 0, (Math.random() - 0.5) * 0.12)); from.y -= 0.05; to.y = this.o.ground(to.x, to.z);
        const life = secs + late, way = new THREE.Vector3(), was = from.clone(), now = new THREE.Vector3();
        fx.add({ o, ttl: life, life, tick: (q) => {
          const t = (1 - q) * life - late; if (t < 0) return; o.visible = true; const f = Math.min(1, t / secs);
          now.lerpVectors(from, to, f); now.y = falling(from.y, to.y, f); way.copy(now).sub(was); if (way.lengthSq() > 1e-8) o.quaternion.setFromUnitVectors(X, way.normalize()); was.copy(now); o.position.copy(now);
        }, end: () => {
          fx.puff(to, 0xff8a3c, 0.3, 0.5, 1);
          if (sea) { vapour.fountain(to, UP, 0.17, 0.75); if (k % 2 === 0) vapour.blast(to, UP, 0.16, 0.6, true); } else vapour.blast(to, UP, 0.24, 0.85);
          this.o.shake(to.x, to.z, 0.4);
        } });
      }
    },
    flak: (p, by, secs) => {
      const gun = this.o.gun(by); if (!gun) return; const { fx, vapour } = this.o;
      if (gun.missile) { fx.puff(gun.at, 0xffd9a0, 0.3, 0.4, 1); vapour.muzzle(gun.at, UP, UP, 0.12); this.fly('guard', gun.owner, gun.at, UP, () => this.at(p), secs, () => {}); return; }
      for (let k = 0; k < 14; k++) fx.add({ o: new THREE.Object3D(), ttl: 0.02 + (k / 14) * secs, life: 1, end: () => { this.guns.shoot(gun.at, this.near(this.at(p), 0.12), 9); vapour.flash(gun.at, 0.07); } });
    },
    fall: (p) => {
      const { fx, vapour } = this.o, f = p.f, s = this.see(p), o = this.o.make(p.kind, p.owner), at = this.at(p), big = p.kind === 'bomber'; this.dress(o); o.position.copy(at); o.rotation.copy(s.model.rotation);
      fx.puff(at, 0xff8a3c, 0.45, 0.6, 1); vapour.burst(at, UP, big ? 0.28 : 0.2);
      wreck(o, new THREE.Vector3(Math.cos(f.h), 0.03, Math.sin(f.h)).multiplyScalar(f.v * 0.8), big, { fxG: this.o.fxG, add: fx.add, puff: fx.puff, vapour, ground: this.o.ground, wet: this.o.wet, pull: 1.1, size: 0.7 });
    },
    dodge: (p) => { const c = this.at(p); for (let k = 0; k < 5; k++) this.o.fx.puff(this.near(c.clone().add(new THREE.Vector3(0, -0.04 - k * 0.025, 0)), 0.1), 0xfff0c0, 0.07, 0.6 + k * 0.08, 0.3); },
  };
  dispose() { this.trails.dispose(); for (const s of this.seen.values()) s.mark.end(); this.guns.mesh.dispose(); }
}
export type { WSide };
