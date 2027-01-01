// What the men of an infantry squad do: a state machine for each man, with nothing of how he is drawn. The battle gives
// the squad its orders (`Drive`) and what befalls it (`fire`, `shock`); every man takes them up after a moment of his
// own, walks to his place in the formation and passes from stance to stance. poses.ts turns the numbers kept here into
// the joints of a body, crew.ts puts the bodies on the screen.
// Lengths are in the units of the field; `tall` is the height of a man in them. Headings: 0 looks along +x, +90° along +z.

export type Tactic = 'march' | 'alert' | 'cover' | 'charge' | 'combat' | 'suppressed' | 'run' | 'down';
/** How low a man is. Between two of them he is on his way: 0.5 is half way down to the knee. */
export const STAND = 0, KNEEL = 1, LOW = 2, PRONE = 3;
/** No legs go round faster than this, in strides a second. */
const MOST = 2.7;
/** Seconds from one stance to the next. */
const STEP_DOWN = [0.42, 0.3, 0.5], STEP_UP = [0.5, 0.34, 0.6];
/** Nobody reacts at once: each man takes this long, a different time for every order. */
export const REACT: readonly [number, number] = [0.05, 0.25];
/** Cover lower than this (in heights of a man) has to be lain behind; over anything higher he fires from a low crouch. */
export const LIE_BELOW = 0.36;
/** After the last shot a man stays ready to fire for so long. */
const COMBAT_S = 2.6;
/** A burst: how many rounds, and the seconds between them. */
const BURST: readonly [number, number] = [3, 5], BETWEEN = 0.095;

export interface Drive {
  x: number; z: number; heading: number;
  /** What the squad is told to do; the rest follows from what happens to it. */
  move: 'hold' | 'march' | 'creep' | 'charge' | 'run';
  /** Height of the parapet, wall or bank it lies behind, in heights of a man. */
  cover: number;
  /** It dug in: the bank in front of it is its own work and is drawn. */
  dug?: boolean;
  pinned: boolean;
  /** No enemy about: most stand with the rifle low. */
  ease?: boolean;
  /** Little room: whoever holds a place stands in a knot. */
  close?: boolean;
  /** How many are still on their feet. */
  men: number;
}
type Order = Pick<Drive, 'move' | 'cover' | 'pinned' | 'ease'>;

export interface Man {
  /** Which of the squad, and a number of his own that sets him apart from the others. */
  i: number; own: number;
  x: number; z: number; vx: number; vz: number; heading: number;
  tactic: Tactic; order: Order; next: { at: number; order: Order } | null;
  /** Blends, each on its way to where the state wants it. */
  stance: number; walk: number; run: number; stoop: number; aim: number; pin: number; fall: number;
  /** Where he is in his stride (0…1), and how long the stride is, in heights. */
  phase: number; stride: number;
  /** Looking about: where his eyes are, where they go next, and when. */
  look: number; lookTo: number; lookAt: number; /** the trunk and the rifle, which follow the head late */ trail: number;
  /** Shots to come, when the next is due, the kick of the last, and until when he counts as fighting. */
  rounds: number; shotAt: number; kick: number; hot: number; target: number | null;
  shaken: number; breath: number;
  /** Fell before this film began: not to be seen. */
  gone: boolean;
}

/** How tall a man is against the others: five in a hundred more or less. */
export const sizeOf = (m: Pick<Man, 'own'>) => 0.95 + 0.1 * ((m.own * 7.31) % 1);
/** Repeatable chance, so that two screens show the same men. */
const chance = (n: number) => { let t = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); t = Math.imul(t ^ (t >>> 12), 0x297a2d39); return ((t ^ (t >>> 15)) >>> 0) / 4294967296; };
const near = (from: number, to: number, by: number) => (from < to ? Math.min(to, from + by) : Math.max(to, from - by));
const TAU = Math.PI * 2, turnTo = (from: number, to: number) => { const d = (((to - from) % TAU) + TAU + Math.PI) % TAU - Math.PI; return d; };

/** Places in the formation, in heights of a man: ahead of the squad's middle, and to its right. */
export const FORMATION: Record<Drive['move'] | 'close', readonly (readonly [number, number])[]> = {
  march: [[0.75, -0.3], [0.25, 0.34], [-0.3, -0.32], [-0.8, 0.3]],       // two files, staggered
  creep: [[0.55, 0], [0, -0.62], [0, 0.62], [-0.55, 0.12]],              // a diamond
  charge: [[0.3, -0.34], [0.12, 0.42], [-0.08, -1.05], [-0.22, 1.12]],   // a loose line
  hold: [[0.1, -0.34], [0.1, 0.34], [-0.04, -1.02], [-0.04, 1.02]],      // a firing line
  close: [[0.4, -0.12], [0.02, 0.4], [-0.22, -0.36], [-0.4, 0.14]],
  run: [[0.5, -0.2], [0.05, 0.5], [-0.35, -0.55], [-0.8, 0.15]],
};

export class Squad {
  readonly men: Man[];
  now = 0;
  private said = ''; private last: Drive | null = null; private count = 0;
  /** Told of every shot, for the flash at the muzzle. */
  onShot?: (m: Man) => void;

  constructor(readonly tall: number, private seed: number, size = 4) {
    const order: Order = { move: 'hold', cover: 0, pinned: false };
    this.men = Array.from({ length: size }, (_, i) => { const own = chance(seed * 31 + i * 7 + 1); return {
      i, own, x: 0, z: 0, vx: 0, vz: 0, heading: 0, tactic: 'alert', order, next: null, stance: KNEEL, walk: 0, run: 0, stoop: 0, aim: 1, pin: 0, fall: 0,
      phase: own, stride: 0.5, look: 0, lookTo: 0, lookAt: own * 3, trail: 0, rounds: 0, shotAt: 0, kick: 0, hot: -9, target: null, shaken: 0, breath: own * TAU, gone: false,
    }; });
  }
  private dice() { return chance(this.seed + ++this.count * 101); }
  private delay() { return REACT[0] + this.dice() * (REACT[1] - REACT[0]); }

  /** The squad opens fire towards `heading`; every man lets go a burst when he is ready. */
  fire(heading: number) {
    for (const m of this.men) if (m.fall === 0 && m.tactic !== 'down' && m.pin < 0.5) {
      m.target = heading; m.rounds = BURST[0] + Math.floor(this.dice() * (BURST[1] - BURST[0] + 1));
      m.shotAt = this.now + this.delay() + (m.i % 2) * 0.22 + this.dice() * 0.2; m.hot = m.shotAt + m.rounds * BETWEEN + COMBAT_S;
    }
  }
  /** Something hits or bursts close by (0…1): heads go down for a while. */
  shock(power: number) { for (const m of this.men) m.shaken = Math.max(m.shaken, this.now + this.delay() + 0.5 + power * (1 + this.dice())); }

  /** Everybody at once to his place, as when a film is started again. */
  settle(d: Drive) {
    const order: Order = { move: d.move, cover: d.cover, pinned: d.pinned, ease: d.ease };
    this.said = JSON.stringify(order); this.last = { ...d };
    for (const m of this.men) {
      const [x, z] = this.place(m, d, d.move);
      Object.assign(m, { x, z, vx: 0, vz: 0, heading: d.heading, order, next: null, rounds: 0, kick: 0, hot: -9, shaken: 0, target: null, fall: m.i < d.men ? 0 : 1, gone: m.i >= d.men, pin: d.pinned ? 1 : 0 });
      m.tactic = this.decide(m, d, 0); m.stance = this.stanceFor(m); m.walk = m.tactic === 'march' ? 1 : 0; m.run = m.tactic === 'charge' || m.tactic === 'run' ? 1 : 0;
      m.stoop = m.order.move === 'creep' ? 1 : 0; m.aim = m.walk || m.run || (order.ease && m.stance === STAND) ? 0 : 1;
    }
  }
  /** The ground was counted anew under its feet: nobody has moved. */
  rebase() { this.last = null; this.kept = true; }
  private kept = false;
  private place(m: Man, d: Drive, move: Drive['move']): [number, number] {
    const spots = FORMATION[d.close && move === 'hold' ? 'close' : move], [a, r] = spots[m.i % spots.length], row = Math.floor(m.i / spots.length) * 1.7, way = d.heading + (spots === FORMATION.close ? (this.seed % 63) / 10 : 0), c = Math.cos(way), s = Math.sin(way);   // no two knots alike
    const loose = (m.own - 0.5) * 0.12, ahead = (a - row + loose) * this.tall, right = (r + loose) * this.tall;
    return [d.x + c * ahead - s * right, d.z + s * ahead + c * right];
  }

  /** The table of states: the first line that holds is the one. `off`: how far he is from his place, in heights. */
  private decide(m: Man, d: Drive, off: number): Tactic {
    if (m.i >= d.men) return 'down';
    if (m.order.move === 'run') return 'run';
    if (m.order.pinned || (m.shaken > this.now && m.order.move === 'hold')) return 'suppressed';   // under way they only duck
    if (m.order.move === 'charge') return 'charge';
    if (m.order.move !== 'hold' || off > (m.stance > 0.4 ? 0.5 : 0.09)) return 'march';   // not back on his feet for a hand's breadth
    if (m.hot > this.now) return 'combat';
    return m.order.cover > 0 ? 'cover' : 'alert';
  }
  private stanceFor(m: Man): number {
    const behind = m.order.cover > 0 ? (m.order.cover < LIE_BELOW ? PRONE : LOW) : KNEEL;
    switch (m.tactic) {
      case 'march': case 'charge': case 'run': return STAND;
      case 'suppressed': return m.order.cover >= LIE_BELOW ? LOW : PRONE;
      case 'down': return m.stance;
      case 'combat': return m.order.cover > 0 ? behind : Math.max(STAND, Math.round(m.stance));   // he fires as he is
      default: return m.order.ease && m.i % 4 !== 1 ? STAND : behind;
    }
  }

  update(dt: number, d: Drive) {
    this.now += dt;
    if (this.kept) { this.kept = false; this.last = { ...d }; }
    if (!this.last || Math.hypot(d.x - this.last.x, d.z - this.last.z) > this.tall * 6) { this.settle(d); return; }
    const order: Order = { move: d.move, cover: d.cover, pinned: d.pinned, ease: d.ease }, key = JSON.stringify(order);
    if (key !== this.said) { this.said = key; for (const m of this.men) m.next = { at: this.now + this.delay(), order }; }
    const vx = dt > 0 ? (d.x - this.last.x) / dt : 0, vz = dt > 0 ? (d.z - this.last.z) / dt : 0; this.last = { ...d };
    for (const m of this.men) this.step(m, dt, d, vx, vz);
  }

  private step(m: Man, dt: number, d: Drive, vx: number, vz: number) {
    const T = this.tall, now = this.now;
    if (m.next && now >= m.next.at) { m.order = m.next.order; m.next = null; }
    const [px, pz] = this.place(m, d, m.order.move), dx = px - m.x, dz = pz - m.z, off = Math.hypot(dx, dz) / T;
    m.tactic = this.decide(m, d, off);
    const goal = this.stanceFor(m), up = m.stance > goal, at = Math.min(2, Math.max(0, Math.ceil(m.stance + (up ? 0 : 1e-6)) - 1));
    m.stance = near(m.stance, goal, dt / (up ? STEP_UP : STEP_DOWN)[at] * (m.tactic === 'suppressed' ? 1.5 : 1));

    // he keeps to his place like a man on a loose rope: with the squad's speed, and a little faster when behind
    const going = m.tactic === 'march' || m.tactic === 'charge' || m.tactic === 'run', feet = going ? Math.max(0, 1 - m.stance * 1.8) : 0, squad = Math.hypot(vx, vz);
    let wx = (vx + dx * 2.2) * feet, wz = (vz + dz * 2.2) * feet; const most = Math.max(squad * 1.6, T * 1.1), w = Math.hypot(wx, wz);
    if (w > most) { wx *= most / w; wz *= most / w; }
    const grip = 1 - Math.exp(-dt * (going ? 7 : 12)); m.vx += (wx - m.vx) * grip; m.vz += (wz - m.vz) * grip;
    m.x += m.vx * dt; m.z += m.vz * dt;
    const pace = Math.hypot(m.vx, m.vz) / T;                                              // heights a second
    const moving = pace > 0.06, run = (m.tactic === 'charge' || m.tactic === 'run') && moving;
    m.walk = near(m.walk, moving ? 1 : 0, dt / 0.25); m.run = near(m.run, run ? 1 : 0, dt / 0.35); m.stoop = near(m.stoop, going && (m.order.move === 'creep' || m.shaken > now) ? 1 : 0, dt / 0.4);
    // a longer stride, and more of them, the faster he goes: the feet cover just the ground that he does
    m.stride += ((m.run > 0.5 ? 1.05 + 0.3 * Math.min(2, pace) : 0.42 + 0.3 * Math.min(1, pace)) - m.stride) * grip; m.phase = (((m.phase + Math.min(MOST * dt, (pace * dt) / m.stride) * (Math.cos(turnTo(m.heading, Math.atan2(m.vz, m.vx))) < -0.3 ? -1 : 1)) % 1) + 1) % 1;   // or backwards, if he steps back

    // ways to look: where he goes, whom he fires at, or his own part of the front
    const sector = (m.i % 4 < 2 ? 0.1 : 0.32) * (m.i % 2 ? 1 : -1), want = moving && m.hot < now && squad > 0.01 * T ? Math.atan2(m.vz, m.vx) : m.target !== null && m.hot > now ? m.target : d.heading + (going ? 0 : sector);
    m.heading += Math.max(-dt * 5, Math.min(dt * 5, turnTo(m.heading, want)));
    if (now >= m.lookAt) { m.lookTo = m.tactic === 'alert' || m.tactic === 'cover' || m.tactic === 'march' ? (this.dice() - 0.5) * 1.5 : 0; m.lookAt = now + 1.2 + this.dice() * 2.8; }
    if (m.tactic === 'combat' || m.tactic === 'charge' || m.tactic === 'suppressed') m.lookTo = 0;
    m.look += (m.lookTo - m.look) * (1 - Math.exp(-dt * 3.4)); m.trail += (m.look - m.trail) * (1 - Math.exp(-dt * 1.5));

    m.aim = near(m.aim, (going && (m.hot < now || m.tactic === 'charge')) || (m.tactic === 'alert' && m.order.ease && goal === STAND) ? 0 : 1, dt / 0.3);   // a charging man fires from the hip
    m.pin = near(m.pin, m.tactic === 'suppressed' ? 1 : 0, dt / (m.pin > 0.5 && m.tactic !== 'suppressed' ? 0.6 : 0.28));
    m.fall = near(m.fall, m.tactic === 'down' ? 1 : 0, dt / 0.7);
    m.breath += dt * (1.75 + m.run * 3 + m.pin * 2.2) * (0.9 + 0.2 * m.own);   // three and a half seconds for a breath, each at his own pace
    m.kick *= Math.exp(-dt * 13);
    if (m.rounds > 0 && now >= m.shotAt) {
      if (m.tactic === 'suppressed' || m.tactic === 'down') m.rounds = 0;
      else { m.rounds--; m.shotAt = now + BETWEEN * (0.85 + this.dice() * 0.3); m.kick = 1; this.onShot?.(m); }
    }
  }
}
