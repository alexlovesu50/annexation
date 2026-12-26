// Aircraft on the map fly as their situation asks: at peace they stand on the ground and now and then take off for a
// circuit and land again; near a hostile nation, or over foreign land, they keep a patrol in the air on that side; where
// a battle is fought they make attack runs over it.
import * as THREE from 'three';
import type { Room } from './layout';

export type Duty = 'home' | 'patrol' | 'attack';
export interface Flight {
  duty: Duty; big: boolean; ph: number; alt: number;
  /** Where it stands, the middle of its circuit and that circle's radius, on the territory laid flat. */
  x: number; y: number; cx: number; cy: number; r: number; turn: 1 | -1; from: number;
}
export interface Pose { x: number; y: number; h: number; hx: number; hy: number; bank: number; up: boolean; run: boolean }

/** The widest circuit through where it stands that keeps inside the frontier; `side` pulls it towards a neighbour. */
export function circuit(room: Pick<Room, 'edge'>, x: number, y: number, most: number, span: number, side?: { x: number; y: number }) {
  let best = { cx: x, cy: y, r: 0 }, score = 0;
  const l = side ? Math.hypot(side.x, side.y) || 1 : 1;
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8, dx = Math.cos(a), dy = Math.sin(a);
    for (let r = most; r > most * 0.2; r *= 0.85) {
      if (room.edge(x + dx * r, y + dy * r) < r + span) continue;
      const v = r * (1 + (side ? (0.7 * (dx * side.x + dy * side.y)) / l : 0));
      if (v > score) { score = v; best = { cx: x + dx * r, cy: y + dy * r, r }; }
      break;
    }
  }
  return best;
}

const ease = (q: number) => { const t = Math.max(0, Math.min(1, q)); return t * t * (3 - 2 * t); };

/** Where it is at a moment. */
export function pose(f: Flight, time: number): Pose {
  const speed = (f.big ? 0.0075 : 0.0125) * (f.duty === 'home' ? 0.85 : 1.15);
  if (f.duty === 'attack') {
    // a figure of eight that crosses the middle of the battle
    const a = time * (speed / f.r) * 0.8 + f.ph, x = f.cx + Math.sin(a) * f.r, y = f.cy + Math.sin(2 * a) * f.r * 0.45;
    const hx = Math.cos(a), hy = 0.9 * Math.cos(2 * a), bend = (-Math.sin(a) * hy * -1 + hx * -1.8 * Math.sin(2 * a)) / (hx * hx + hy * hy + 0.3);
    return { x, y, h: f.alt * (1 - 0.35 * Math.exp(-((x - f.cx) ** 2) / (f.r * f.r * 0.08))), hx, hy, bank: Math.max(-0.8, Math.min(0.8, bend * 0.5)), up: true, run: Math.hypot(x - f.cx, y - f.cy) < f.r * 0.25 };
  }
  const lap = (2 * Math.PI * f.r) / speed;
  let q = (time / lap + f.ph) % 1, air = 1;
  if (f.duty === 'home') {
    // two rounds, then a good while on the ground
    const rest = f.big ? 34 : 20, whole = lap * 2 + rest, at = (time + f.ph * whole) % whole;
    if (at > lap * 2) q = 0, air = 0;
    else { const s = at / (lap * 2), ramp = 0.1; const run = s < ramp ? (s * s) / (2 * ramp) : s > 1 - ramp ? 1 - ramp - ((1 - s) ** 2) / (2 * ramp) : s - ramp / 2; q = (run / (1 - ramp)) * 2; air = ease((s - 0.03) / 0.16) * ease((0.97 - s) / 0.16); }
  }
  const a = f.from + f.turn * q * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a);
  return { x: f.cx + c * f.r, y: f.cy + s * f.r, h: f.alt * air, hx: -s * f.turn, hy: c * f.turn, bank: f.turn * 0.5 * air, up: air > 0.02, run: false };
}
