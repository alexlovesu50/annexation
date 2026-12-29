import { describe, expect, it } from 'vitest';
import { applyAction, createGame, redactFor } from '../src/shared/engine';
import { botAction } from '../src/shared/bot';
import { STARTER_KITS } from '../src/shared/data';
import { budgetOf } from '../src/shared/engine/budget';
import { upkeepOf } from '../src/shared/engine/helpers';
import type { Action, GameState } from '../src/shared/types';

const must = (s: GameState, pid: string, a: Action) => { const r = applyAction(s, pid, a); if (!r.ok) throw new Error(`${a.t}: ${r.error}`); return r.state; };

/** AI nations play; at every turn's end what was expected is held against what came. */
function forecasts(seed: number, turns: number) {
  let s = createGame('g', 'p1', 'Host', seed);
  s.players[0].isBot = true;
  s = must(must(s, 'p1', { t: 'addBot' }), 'p1', { t: 'addBot' });
  s = must(must(s, 'p1', { t: 'updateSettings', settings: { kit: structuredClone(STARTER_KITS[0]) } }), 'p1', { t: 'startGame' });
  const seen: { turn: number; id: string; want: number; got: number; size: number }[] = [];
  for (let i = 0; i < 60000 && s.turn < turns && s.phase !== 'gameover'; i++) {
    let moved = false;
    for (const p of s.players) {
      if (!p.isBot) continue;
      const a = botAction(s, p.id); if (!a) continue;
      const r = applyAction(s, p.id, a); if (!r.ok) continue;
      if (r.state.turn > s.turn && s.turn >= 1) for (const q of s.players) {
        const now = r.state.players.find((x) => x.id === q.id)!;
        if (q.isIndependent || !q.alive || !now.alive) continue;
        const b = budgetOf(s, q.id);
        seen.push({ turn: s.turn, id: q.id, want: b.net, got: now.res.dev - q.res.dev - (now.upkeepPaid ? 0 : upkeepOf(r.state, q.id)), size: b.in });
      }
      s = r.state; moved = true; break;
    }
    if (!moved) break;
  }
  return { s, seen };
}

describe('the budget for the next turn', () => {
  it('comes close to what the next turn brings, and is the same behind the fog', () => {
    const { s, seen } = forecasts(11, 14);
    expect(seen.length).toBeGreaterThan(25);
    const off = seen.map((x) => Math.abs(x.want - x.got) / Math.max(20, x.size)).sort((a, b) => a - b);
    expect(off[off.length >> 1]).toBeLessThan(0.08);
    expect(off[Math.floor(off.length * 0.8)]).toBeLessThan(0.25);
    for (const p of s.players) if (p.alive && !p.isIndependent) expect(budgetOf(redactFor(s, p.id), p.id)).toEqual(budgetOf(s, p.id));
  });

  it('adds up, and its parts add up to their lines', () => {
    const { s } = forecasts(5, 6);
    for (const p of s.players.filter((x) => x.alive && !x.isIndependent)) {
      const b = budgetOf(s, p.id);
      expect(b.in - b.out).toBeCloseTo(b.net, 1);
      expect(b.income.reduce((a, x) => a + x.v, 0)).toBeCloseTo(b.in, 1);
      for (const x of [...b.income, ...b.spend]) if (x.parts) expect(Math.abs(x.parts.reduce((a, y) => a + y.v, 0) - x.v)).toBeLessThan(0.4);
      expect((b.spend.find((x) => x.id === 'army')?.v ?? 0) + (b.spend.find((x) => x.id === 'fuel')?.v ?? 0)).toBeCloseTo(upkeepOf(s, p.id), 0);
    }
  });
});
