// What the aircraft over a battle on land or at sea do while a round plays out. The round itself is decided already (its
// events say who strikes whom and when); here each pilot flies so that he is where he has to be at that moment:
//  · bombers come in level, slowly and dead straight over their target, let go before it and turn home in a wide circle;
//  · fighters dive on a ship or a post, fire, break away in a climbing turn and come round again;
//  · against aircraft they work their way behind the other one, fire a short burst, break off and return.
// Between rounds everybody circles over the own side. No drawing here: see flights.ts; tests/flyer.test.ts flies it.
import type { WAir, WEvent, WSide } from '../shared/wego/sim';
import { CRAFT, Flyer, fallTime, type Kind } from './flyer';

export interface Spot { x: number; z: number }
interface Job extends Spot { at: number; k: 'duel' | 'strike'; b?: string; n: number; hit?: boolean; dry?: boolean; run?: boolean; shot?: boolean; done?: boolean }
export interface Plane { id: string; owner: string; side: WSide; kind: Kind; f: Flyer; i: number; jobs: Job[]; down?: { at: number; by: string; sent?: boolean }; gone: boolean; away?: { t: number; x: number; z: number; y: number }; burst: number; hold: Spot; /** Its own height within the storey of its kind, so that no two meet. */ up: number }
/** What a pilot does that others see. `secs`: until it strikes. */
export interface Acts {
  tracer(p: Plane, at: Plane | Spot, hits: boolean): void;
  missile(p: Plane, at: Plane | Spot, secs: number, n: number): void;
  bombs(p: Plane, at: Spot, secs: number, n: number): void;
  /** Fire from below that will bring it down. */
  flak(p: Plane, by: string, secs: number): void;
  fall(p: Plane, by: string): void;
  dodge(p: Plane): void;
}
export interface Field { size: number; /** Seconds of the film in a step of the round. */ sec: number; home: (side: WSide) => Spot; world: (x: number, y: number) => Spot; at: (id: string, step: number) => Spot | null; ground: (x: number, z: number) => number }
const LIMIT = 9;   // it need not come from further away than this
const isPlane = (x: Plane | Spot): x is Plane => 'f' in x;

export class Sorties {
  readonly planes = new Map<string, Plane>();
  constructor(private field: Field) {}
  /** Those who are there now; newcomers join the circle. */
  roster(air: WAir[]) {
    for (const a of air) if (!this.planes.has(a.id) && (a.type === 'fighter' || a.type === 'bomber')) {
      const i = [...this.planes.values()].filter((p) => p.side === a.side).length, h = this.field.home(a.side), out = this.field.size * 0.24, off = ((i % 3) - 1) * 1.5;
      const p: Plane = { id: a.id, owner: a.owner, side: a.side, kind: a.type, f: new Flyer(a.type), i, jobs: [], gone: !a.alive, burst: 0, up: ((this.planes.size * 0.618) % 1 - 0.5) * 0.42 + (a.side === 'A' ? 0.12 : -0.12), hold: { x: h.x * out - h.z * off, z: h.z * out + h.x * off } };
      this.planes.set(a.id, p); this.park(p);
    }
  }
  private ring(p: Plane) { return p.kind === 'bomber' ? 2.3 : 1.35 + (p.i % 3) * 0.2; }
  private park(p: Plane) { const a = p.i * 2.1 + (p.side === 'A' ? 0 : 1), r = this.ring(p), x = p.hold.x + Math.cos(a) * r, z = p.hold.z + Math.sin(a) * r; p.f.put(x, this.field.ground(x, z) + p.f.c.high + p.up, z, a + Math.PI / 2); }
  /** Out of the round and back to the circle: it was skipped, or is over. */
  settle(air: WAir[], jump: boolean) { for (const p of this.planes.values()) { p.gone = !air.find((a) => a.id === p.id)?.alive; p.jobs = []; p.down = p.away = undefined; if (jump) this.park(p); } }

  /** A round begins: everybody gets his work, and starts from where he can do it in time. */
  begin(events: WEvent[], alive: (id: string) => boolean) {
    const { field } = this, put = new Set<string>(), all = [...this.planes.values()];
    for (const p of all) {
      const mine = events.filter((e) => e.a === p.id), shot = events.find((e) => e.k === 'shotdown' && e.b === p.id);
      p.gone = !alive(p.id) && !shot; p.away = undefined; p.burst = 0; p.down = shot && { at: shot.s, by: shot.a! };
      p.jobs = mine.flatMap((e): Job[] => (e.k === 'duel' ? [{ at: e.s, k: 'duel', b: e.b, n: 1, hit: !!e.n, x: 0, z: 0 }] : e.k === 'strike' ? [{ at: e.s, k: 'strike', b: e.b, n: e.n ?? 1, ...field.world(e.x!, e.y!) }] : [])).sort((a, b) => a.at - b.at);
      // brought down before he could strike: on his way to it
      if (p.down && !p.jobs.some((j) => j.at === p.down!.at)) { const to = field.at(p.down.by, p.down.at) ?? { x: 0, z: 0 }; p.jobs = [...p.jobs.filter((j) => j.at < p.down!.at), { at: p.down.at + (p.kind === 'bomber' ? 5 : 1), k: 'strike', n: 0, dry: true, ...to }]; }
    }
    const from = (p: Plane, to: Spot, secs: number, turn: number, aside: number) => {
      const h = field.home(p.side), a = Math.atan2(-h.z, -h.x) + turn, d = Math.min(LIMIT, p.f.c.v * secs), x = to.x - Math.cos(a) * d - Math.sin(a) * aside, z = to.z - Math.sin(a) * d + Math.cos(a) * aside;
      p.f.put(x, field.ground(x, z) + p.f.c.high + p.up, z, a); put.add(p.id);
    };
    for (const p of all) if (p.kind === 'bomber' && p.jobs.length) from(p, p.jobs[0], p.jobs[0].at * field.sec, (p.i % 2 ? 1 : -1) * 0.22, 0);
    for (const p of all) if (p.kind === 'fighter' && p.jobs[0]?.k === 'strike') from(p, p.jobs[0], p.jobs[0].at * field.sec, (((p.i * 7) % 5) - 2) * 0.26, 0);
    // after another aircraft: from behind and to one side of it, or head on when both are after each other
    for (let round = 0; round < 2; round++) for (const p of all) {
      const t = p.jobs[0]?.k === 'duel' && !put.has(p.id) ? this.planes.get(p.jobs[0].b!) : undefined; if (!t) continue;
      if (put.has(t.id)) { const a = t.f.h, side = p.i % 2 ? 1 : -1; p.f.put(t.f.x - Math.cos(a) * 1.7 - Math.sin(a) * 1.25 * side, t.f.y - 0.35, t.f.z - Math.sin(a) * 1.7 + Math.cos(a) * 1.25 * side, a - 0.35 * side); put.add(p.id); }
      else if (round) { const h = field.home(p.side), k = field.size * 0.17, x = h.x * k - h.z * 0.35, z = h.z * k + h.x * 0.35; p.f.put(x, field.ground(x, z) + p.f.c.high + p.up, z, Math.atan2(-h.z, -h.x)); put.add(p.id); }
    }
  }

  /** `t`: step of the round now, or null between rounds; `dt`: seconds of the film since. */
  step(t: number | null, dt: number, acts: Acts) {
    if (dt <= 0) return;
    for (const p of this.planes.values()) {
      if (p.gone) continue;
      const left = t !== null && p.down ? (p.down.at - t) * this.field.sec : Infinity;
      if (left <= 0.9 && !p.down!.sent) { p.down!.sent = true; if (!this.planes.has(p.down!.by)) acts.flak(p, p.down!.by, Math.max(0.15, left)); }
      if (left <= 0) { p.gone = true; acts.fall(p, p.down!.by); continue; }
      const job = t === null ? undefined : p.jobs.find((j) => !j.done);
      if (p.kind === 'bomber') this.bomber(p, job, t, dt, acts); else this.fighter(p, job, t, dt, acts);
    }
  }
  private rest(p: Plane, dt: number) { p.f.circle(dt, p.hold.x, this.field.ground(p.f.x, p.f.z) + p.f.c.high + p.up, p.hold.z, this.ring(p), p.i % 2 ? -1 : 1); }

  private bomber(p: Plane, job: Job | undefined, t: number | null, dt: number, acts: Acts) {
    const f = p.f; if (!job) { this.rest(p, dt); return; }
    const left = (job.at - t!) * this.field.sec, fall = fallTime(f.y - this.field.ground(job.x, job.z));
    if (!job.shot && !job.dry && left <= fall) for (const j of p.jobs) if (j.at === job.at) { j.shot = true; acts.bombs(p, j, Math.max(0.2, left), j.n); }
    if (left < -0.35) { for (const j of p.jobs) if (j.at === job.at) j.done = true; return; }
    // on and on in one line, past the target
    const a = Math.atan2(job.z - f.z, job.x - f.x), near = Math.hypot(job.x - f.x, job.z - f.z) < 1.6 || job.run; if (near) job.run = true;
    const h = near ? f.h : a; f.step(dt, f.x + Math.cos(h) * 4, this.field.ground(f.x, f.z) * 0.5 + this.field.ground(job.x, job.z) * 0.5 + f.c.high + p.up, f.z + Math.sin(h) * 4);
  }

  private fighter(p: Plane, job: Job | undefined, t: number | null, dt: number, acts: Acts) {
    const f = p.f, c = f.c, g = this.field.ground(f.x, f.z);
    if (p.away) { p.away.t -= dt; f.step(dt, p.away.x, p.away.y, p.away.z, 1.05); if (p.away.t <= 0) p.away = undefined; return; }
    if (!job) { this.rest(p, dt); return; }
    const left = (job.at - t!) * this.field.sec, mark = job.k === 'duel' ? this.planes.get(job.b!) : undefined;
    const leave = (t0: number, turn: number, up: number) => {
      job.done = true; const next = p.jobs.find((j) => !j.done), side = (next && next.k === 'strike' ? Math.sign(f.off(next.x, next.z)) : 0) || (p.i % 2 ? 1 : -1), a = f.h + side * turn;
      p.away = { t: t0, x: f.x + Math.cos(a) * 5, z: f.z + Math.sin(a) * 5, y: g + c.high + p.up + up };
    };
    const burst = (at: Plane | Spot, hits: boolean) => { for (p.burst += dt; p.burst > 0.075; p.burst -= 0.075) acts.tracer(p, at, hits); };
    if (job.k === 'duel') {
      if (!mark) { job.done = true; return; }
      const m = mark.f, d = Math.hypot(m.x - f.x, m.z - f.z), off = Math.abs(f.off(m.x, m.z)), behind = left > 1 ? 0.55 : 0.1;
      f.step(dt, m.x - Math.cos(m.h) * behind, m.y - 0.06 + p.up * 0.4, m.z - Math.sin(m.h) * behind, d > 1.1 ? 1.2 : d < 0.55 ? 0.72 : 1, job.hit ? 1.35 : 1);
      if (left < 0.95 && left > 0.12 && off < 0.6 && d < 2.2 && !mark.gone) burst(mark, !!job.hit);
      if (left < 0.65 && !job.shot) { job.shot = true; if (job.hit) acts.missile(p, mark, Math.max(0.2, left), 1); else acts.dodge(mark); }
      if (left <= 0 || d < 0.22) leave(0.8, 1.25, 0.3);
      return;
    }
    const d = Math.hypot(job.x - f.x, job.z - f.z), off = Math.abs(f.off(job.x, job.z)), gt = this.field.ground(job.x, job.z);
    // too early: wide round the target, high up, until it is time to go in
    if (!job.run && left > (d - 0.8) / c.v + (off * c.radius * 0.6) / c.v + 0.75) { f.circle(dt, job.x, g + c.high + p.up, job.z, 2.1, p.i % 2 ? -1 : 1); return; }
    job.run = true;
    f.step(dt, job.x, (d > 1.7 ? g + c.high * 0.85 + p.up : Math.max(g, gt) + c.low + p.up * 0.5), job.z, Math.max(0.8, Math.min(1.25, (d - 0.7) / (c.v * Math.max(0.15, left - 0.35)))), 1.15);
    if (!job.dry) {
      // his nose on it: a burst, then the missiles
      if (left < 1.3 && left > 0.1 && off < 0.6) burst(job, true);
      if (!job.shot && ((left <= 0.7 && off < 0.4) || left <= 0.38)) { job.shot = true; acts.missile(p, job, Math.max(0.2, left), job.n); }
    }
    if (left <= 0.1) leave(0.75, 1.5, 0.15);
  }
}
export const place = (p: Plane | Spot, ground: (x: number, z: number) => number) => (isPlane(p) ? { x: p.f.x, y: p.f.y, z: p.f.z } : { x: p.x, y: ground(p.x, p.z) + 0.05, z: p.z });
export { isPlane, CRAFT };
