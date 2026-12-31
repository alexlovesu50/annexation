// How an aircraft moves over a battlefield: it can only go where its nose points, comes round in a circle no smaller than
// it can fly, needs time to roll into a turn and out of it, leans into it as far as the turn is hard, and lifts or drops
// its nose to climb or dive. Pure sums, no drawing: tests/flyer.test.ts flies it.
// Lengths are kilometres of the field, times seconds of the film at normal speed.

/** How fast aircraft shot across the field before they were given room to fight, and what share of it each flies now. */
const BEFORE = 3.95;
export const PACE = { fighter: 0.42, bomber: 0.3 } as const;
export type Kind = keyof typeof PACE;
/** `v` speed, `radius` of its tightest circle, `snap` how quickly it gets into a turn, `climb`, `high` where it flies,
 *  `low` where it attacks. Bombers keep to a storey of their own above the fighters. */
export interface Craft { v: number; radius: number; snap: number; roll: number; climb: number; high: number; low: number }
export const CRAFT: Record<Kind, Craft> = {
  fighter: { v: BEFORE * PACE.fighter, radius: 0.9, snap: 6, roll: 6, climb: 0.75, high: 1.1, low: 0.42 },
  bomber: { v: BEFORE * PACE.bomber, radius: 1.75, snap: 0.75, roll: 2.2, climb: 0.2, high: 1.85, low: 1.85 },
};
/** What pulls it down, for how far it leans: the harder the turn, the steeper. */
const PULL = 1.1;
export const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
const near = (v: number, to: number, most: number) => v + Math.max(-most, Math.min(most, to - v));

export class Flyer {
  x = 0; y = 0; z = 0;
  /** Heading: it flies towards (cos h, sin h) on the field's x and z. Grows to the right. */
  h = 0;
  /** How fast it comes round, how fast it goes and climbs. */
  w = 0; v: number; vy = 0;
  /** How it lies in the air: right wing down, nose up. */
  bank = 0; nose = 0;
  readonly c: Craft;
  constructor(readonly kind: Kind) { this.c = CRAFT[kind]; this.v = this.c.v; }
  put(x: number, y: number, z: number, h: number) { Object.assign(this, { x, y, z, h: wrap(h), w: 0, v: this.c.v, vy: 0, bank: 0, nose: 0 }); return this; }
  off(x: number, z: number) { return wrap(Math.atan2(z - this.z, x - this.x) - this.h); }
  /** On towards a place. `pace`: 1 as it always flies; `keen`: how much tighter it can turn than others of its kind. */
  step(dt: number, x: number, y: number, z: number, pace = 1, keen = 1) {
    for (let left = dt; left > 1e-6; left -= 0.025) this.bit(Math.min(0.025, left), x, y, z, pace, keen);
  }
  private bit(dt: number, x: number, y: number, z: number, pace: number, keen: number) {
    const c = this.c, d = Math.hypot(x - this.x, z - this.z), off = this.off(x, z), most = (this.v / c.radius) * keen, snap = c.snap * keen;
    // a place inside its circle cannot be reached by turning: it flies on until there is room
    const inside = Math.abs(off) > 0.3 && d < 2 * (c.radius / keen) * Math.abs(Math.sin(off)) * 0.98;
    const wish = inside ? 0 : Math.sign(off) * Math.min(most, Math.sqrt(2 * snap * Math.abs(off)) * 0.75);
    this.w = near(this.w, wish, snap * dt); this.h = wrap(this.h + this.w * dt);
    this.v = near(this.v, c.v * pace, c.v * 0.6 * dt);
    this.vy = near(this.vy, Math.max(-c.climb * 1.4, Math.min(c.climb, (y - this.y) * 1.6)), c.climb * 3 * dt);
    this.x += Math.cos(this.h) * this.v * dt; this.z += Math.sin(this.h) * this.v * dt; this.y += this.vy * dt;
    const k = 1 - Math.exp(-c.roll * dt);
    this.bank += (Math.atan((this.w * this.v) / PULL) - this.bank) * k; this.nose += (Math.atan2(this.vy, this.v) - this.nose) * k;
  }
  /** Round a place, always the same way. */
  circle(dt: number, x: number, y: number, z: number, r: number, way: 1 | -1) {
    const a = Math.atan2(this.z - z, this.x - x) + way * 0.7; this.step(dt, x + Math.cos(a) * r, y, z + Math.sin(a) * r);
  }
}
/** How long a bomb falls from a height, and where it is a share of that time on: straight on, and ever faster down. */
export const BOMB_G = 3.2;
export const fallTime = (h: number) => Math.sqrt((2 * Math.max(0.01, h)) / BOMB_G);
export const falling = (from: number, to: number, k: number) => from + (to - from) * k * k;
