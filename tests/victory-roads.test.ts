import { describe, expect, it } from 'vitest';
import { applyAction } from '../src/shared/engine';
import { finOf } from '../src/shared/engine/finance';
import { tally } from '../src/shared/engine/assembly';
import { greatPower, hegemony, HOLD_TURNS, trackVictory, victoryProgress } from '../src/shared/engine/victory';
import type { GameState, Proposal } from '../src/shared/types';
import { setupTwoPlayer } from './helpers';

function purchase(): GameState {
  let s = setupTwoPlayer();
  for (let g = 0; g < 6 && s.phase !== 'econ_purchase'; g++) for (const p of ['p1', 'p2']) if (s.phase !== 'econ_purchase') { const r = applyAction(s, p, { t: 'setReady', ready: true }); if (r.ok) s = r.state; }
  for (const p of s.players) { finOf(p).gdp = 100; finOf(p).prevGdp = 100; }
  return s;
}

describe('roads to victory need a world power', () => {
  it('economy: second place counts only within 30% of the first; military: first or allied with the first', () => {
    const s = purchase();
    const [a, b] = s.players;
    finOf(a).gdp = 100; finOf(b).gdp = 140;
    expect(greatPower(s, a).econOk).toBe(true);           // 29% behind the first
    finOf(b).gdp = 130;
    expect(greatPower(s, a).econRank).toBe(2);
    expect(greatPower(s, a).econOk).toBe(true);
    finOf(b).gdp = 150;
    expect(greatPower(s, a).econOk).toBe(false);
    for (const u of Object.values(s.units)) if (u.owner === a.id) delete s.units[u.id];
    expect(greatPower(s, a).milOk).toBe(false);
    s.treaties = [{ id: 't', kind: 'alliance', parties: [a.id, b.id], status: 'in_force' } as any];
    expect(greatPower(s, a).allied).toBe(true);
  });

  it('a culture victory reached without great-power standing stops at 95%; with it, it must be held', () => {
    const s = purchase();
    const [a, b] = s.players;
    s.players.push({ ...structuredClone(b), id: 'p3', name: 'Cy' });   // roads count with three nations or more
    a.culture = 5000; b.culture = 10;
    for (const u of Object.values(s.units)) if (u.owner === a.id) delete s.units[u.id];
    let c = victoryProgress(s, a).find((v) => v.id === 'culture')!;
    expect(c.value).toBe(0.95);
    expect(c.blocked).toBe(true);
    for (const u of Object.values(s.units)) if (u.owner !== a.id) u.owner = a.id;   // now the strongest
    finOf(a).gdp = 500;
    trackVictory(s);
    c = victoryProgress(s, a).find((v) => v.id === 'culture')!;
    expect(c.holding).toBe(1);
    expect(c.value).toBeLessThan(1);
    for (let i = 1; i < HOLD_TURNS; i++) trackVictory(s);
    expect(victoryProgress(s, a).find((v) => v.id === 'culture')!.value).toBe(1);
  });

  it('military supremacy needs battles fought and an 80% win rate', () => {
    const s = purchase();
    const [a, b] = s.players;
    s.players.push({ ...structuredClone(b), id: 'p3', name: 'Cy' });
    for (const u of Object.values(s.units)) u.owner = a.id;
    finOf(a).gdp = 500;
    const mil = () => victoryProgress(s, a).find((v) => v.id === 'military')!;
    expect(mil().value).toBe(0);
    a.record = { won: 7, lost: 3 };
    expect(mil().value).toBeLessThan(0.95);               // 70% won
    a.record = { won: 9, lost: 1 };
    expect(mil().value).toBe(0.95);                       // reached: now it must be held
  });

  it('the reserve currency passes only with every nation voting yes', () => {
    const s = purchase();
    const [a, b] = s.players;
    const p: Proposal = { id: 'r', kind: 'reserve_currency', by: a.id, target: a.id, turn: s.turn, votes: { [a.id]: 'yes', [b.id]: 'abstain' }, speeches: [] };
    expect(tally(s, p).passes).toBe(false);
    p.votes[b.id] = 'yes';
    expect(tally(s, p).passes).toBe(true);
    s.assembly = { proposals: [], history: [], active: [{ id: 'r', kind: 'reserve_currency', by: a.id, target: a.id, from: s.turn, until: s.turn + 12 }] };
    expect(hegemony(s, a).reserve).toBe(true);
    expect(hegemony(s, b).reserve).toBe(false);
  });
});
