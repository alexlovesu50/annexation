import { describe, expect, it } from 'vitest';
import { circuit, pose, type Flight } from '../src/client/globe/flight';
import { roomOf } from '../src/client/globe/layout';

const room = roomOf([[[0, 0], [0.2, 0], [0.2, 0.14], [0, 0.14]]]), home = { x: 0.06, y: 0.07 };
const plane = (o: Partial<Flight> = {}): Flight => { const c = circuit(room, home.x, home.y, 0.03, 0.005); return { duty: 'home', big: false, ph: 0, alt: 0.01, ...home, ...c, turn: 1, from: Math.atan2(home.y - c.cy, home.x - c.cx), ...o }; };
const every = (f: Flight, seconds: number, see: (p: ReturnType<typeof pose>, t: number) => void) => { for (let t = 0; t < seconds; t += 0.05) see(pose(f, t), t); };

describe('aircraft on the map', () => {
  it('stands, takes off, flies its rounds and lands where it stood, without a jump', () => {
    const f = plane(); let rested = 0, flown = 0, last = pose(f, 0);
    every(f, 120, (p) => {
      if (p.up) flown++; else { rested++; expect(Math.hypot(p.x - home.x, p.y - home.y)).toBeLessThan(0.004); }
      expect(Math.hypot(p.x - last.x, p.y - last.y)).toBeLessThan(0.0015); expect(Math.abs(p.h - last.h)).toBeLessThan(0.001); last = p;
    });
    expect(rested).toBeGreaterThan(100); expect(flown).toBeGreaterThan(100);
  });
  it('keeps inside the frontier and flies nose first', () => {
    for (const duty of ['home', 'patrol'] as const) { const f = plane({ duty }); every(f, 60, (p, t) => {
      expect(room.edge(p.x, p.y)).toBeGreaterThan(0.004);
      const q = pose(f, t + 0.01), dx = q.x - p.x, dy = q.y - p.y; if (Math.hypot(dx, dy) > 1e-5) expect((dx * p.hx + dy * p.hy) / Math.hypot(dx, dy)).toBeGreaterThan(0.98);
    }); }
  });
  it('patrols without landing, on the side of the hostile neighbour', () => {
    const east = circuit(room, 0.1, 0.07, 0.03, 0.005, { x: 1, y: 0 }), west = circuit(room, 0.1, 0.07, 0.03, 0.005, { x: -1, y: 0 });
    expect(east.cx).toBeGreaterThan(0.1); expect(west.cx).toBeLessThan(0.1);
    every(plane({ duty: 'patrol' }), 60, (p) => expect(p.up).toBe(true));
  });
  it('makes runs over the battle', () => {
    let runs = 0; every(plane({ duty: 'attack', cx: 0.1, cy: 0.07, r: 0.04 }), 60, (p) => { if (p.run) runs++; }); expect(runs).toBeGreaterThan(20);
  });
});
