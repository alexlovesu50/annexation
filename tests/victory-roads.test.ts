import { describe, expect, it } from 'vitest';
import { applyAction } from '../src/shared/engine';
import { finOf, yieldParts } from '../src/shared/engine/finance';
import { resolveAssembly, tally, worldTurn } from '../src/shared/engine/assembly';
import { rememberAttack } from '../src/shared/engine/paths';
import { accordOf } from '../src/shared/engine/worldrules';
import { judgeResolution } from '../src/shared/bot/diplomacy';
import { greatPower, hegemony, HOLD_TURNS, standing, trackVictory, victoryProgress } from '../src/shared/engine/victory';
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
    for (const u of Object.values(s.units)) if (u.owner === b.id) s.units[u.id + 'c'] = { ...structuredClone(u), id: u.id + 'c', owner: 'p3' }; // third in arms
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

  it('economic hegemony: a yield within a point of the lowest counts, ties at the floor included', () => {
    const s = purchase(), [a, b] = s.players;
    s.players.push({ ...structuredClone(b), id: 'p3', name: 'p3' });
    const low = (...y: (number | undefined)[]) => { s.players.forEach((p, i) => { finOf(p).lastYield = y[i]; }); return s.players.map((p) => hegemony(s, p).lowestYield); };
    expect(low(0.3, 0.3, 0.3)).toEqual([true, true, true]);
    expect(low(1.3, 0.3, 1.4)).toEqual([true, true, false]);
    expect(low(5, 2, 3.1)).toEqual([false, true, false]);
    expect(low(undefined, undefined, undefined)).toEqual([false, false, false]);   // before the first yields are known
    expect(hegemony(s, a).all).toBe(false);
  });

  it('economic hegemony: bonds with two thirds of the others, and the second army will do', () => {
    const s = purchase(), [a, b] = s.players;
    for (const id of ['p3', 'p4']) s.players.push({ ...structuredClone(b), id, name: id });
    const bond = (held: Record<string, number>) => { finOf(a).bonds = [{ id: 'x', held } as any]; return hegemony(s, a); };
    expect(bond({ [b.id]: 5 })).toMatchObject({ holders: 1, need: 2, held: false });
    expect(bond({ [b.id]: 5, p3: 5 })).toMatchObject({ holders: 2, need: 2, held: true });
    finOf(a).gdp = 500; finOf(a).bonds = [];
    const ranked = (n: number) => { s.units = {}; ['p1', b.id, 'p3', 'p4'].forEach((id, i) => { for (let k = 0; k < (id === a.id ? n : 6 - i * 2); k++) s.units[id + k] = { id: id + k, owner: id, type: 'infantry', tile: 0 } as any; }); return greatPower(s, a).milRank; };
    expect(ranked(3)).toBe(2);
    expect(standing(s, a, 'econ')).toBe(true); expect(standing(s, a, 'science')).toBe(false);
    expect(ranked(1)).toBe(3);
    expect(standing(s, a, 'econ')).toBe(false);
  });

  it('those who vote for a reserve currency share what its issuer promised, borrow cheaper, and are not to be attacked', () => {
    const s = purchase(), [a, b] = s.players;
    for (const id of ['p3', 'p4']) s.players.push({ ...structuredClone(b), id, name: id });
    s.turn = 4;
    const table = (extra: object) => applyAction(s, a.id, { t: 'propose', kind: 'reserve_currency', target: a.id, ...extra });
    expect(table({ share: 0.5 }).ok).toBe(false); expect(table({ share: -0.02 }).ok).toBe(false);
    expect(table({ target: b.id, share: 0.04 }).ok).toBe(false);   // nobody promises another's money
    const r = table({ share: 0.04 }); if (!r.ok) throw new Error(r.error);
    const t = r.state, m = t.assembly!.proposals[0]; expect(m.share).toBe(0.04);
    Object.assign(m.votes, { [b.id]: 'yes', p3: 'yes', p4: 'no' });
    const [h, x, y, z] = t.players, before = yieldParts(t, x).fair, other = yieldParts(t, z).fair;
    resolveAssembly(t);
    expect(accordOf(t)).toMatchObject({ target: h.id, share: 0.04, members: [x.id, 'p3'] });
    expect(yieldParts(t, x).fair).toBeLessThan(before); expect(yieldParts(t, z).fair).toBe(other);
    for (const q of t.players) q.res.dev = 100;
    worldTurn(t);
    const [ph, px, py, pz] = t.players.map((q) => q.res.dev);
    expect(px).toBe(py); expect(px).toBeGreaterThan(pz); expect(ph).toBeLessThan(pz);
    expect(px - pz).toBeCloseTo((pz - ph) / 2, 0);
    // attacking the issuer costs a member its place; the issuer attacking a member ends it all
    rememberAttack(t, 'p3', h.id);
    expect(accordOf(t)!.members).toEqual([x.id]);
    rememberAttack(t, h.id, z.id); expect(accordOf(t)).toBeDefined();   // not a member
    rememberAttack(t, h.id, x.id); expect(accordOf(t)).toBeUndefined();
  });
  it('an AI is likelier to vote for a rival\'s money that pays', () => {
    const s = purchase(), [a, b] = s.players; b.isBot = true;
    const v = (share: number) => judgeResolution(s, b, { kind: 'reserve_currency', by: a.id, target: a.id, share, votes: {} });
    expect(v(0.02)).toBeGreaterThan(v(0)); expect(v(0.04)).toBeGreaterThan(v(0.02));
  });

  it('military supremacy needs battles fought and an 80% win rate', () => {
    const s = purchase();
    const [a, b] = s.players;
    s.players.push({ ...structuredClone(b), id: 'p3', name: 'Cy' });
    for (const u of Object.values(s.units)) u.owner = a.id;
    finOf(a).gdp = 500;
    const mil = () => victoryProgress(s, a).find((v) => v.id === 'military')!;
    expect(mil().value).toBe(0);
    a.record = { won: 9, lost: 3 };
    expect(mil().value).toBeLessThan(0.95);               // 70% won
    a.record = { won: 11, lost: 1 };
    expect(mil().value).toBe(0.95);                       // reached: now it must be held
  });

  it('a currency accord needs two thirds of the votes, and one nation alone cannot stop it', () => {
    const s = purchase();
    const [a, b] = s.players;
    const p: Proposal = { id: 'r', kind: 'reserve_currency', by: a.id, target: a.id, turn: s.turn, votes: { [a.id]: 'yes', [b.id]: 'abstain' }, speeches: [] };
    expect(tally(s, p).passes).toBe(false);
    p.votes[b.id] = 'yes';
    expect(tally(s, p).passes).toBe(true);
    for (const id of ['p3', 'p4']) s.players.push({ ...structuredClone(b), id, name: id });
    Object.assign(p.votes, { p3: 'yes', p4: 'no' });
    expect(tally(s, p).passes).toBe(true);
    p.votes.p3 = 'no';
    expect(tally(s, p).passes).toBe(false);
    s.assembly = { proposals: [], history: [], active: [{ id: 'r', kind: 'reserve_currency', by: a.id, target: a.id, from: s.turn, until: s.turn + 12 }] };
    expect(hegemony(s, a).reserve).toBe(false);   // an accord only helps: the world's money is not voted
    s.reserve = { share: { [a.id]: 60, [b.id]: 40 }, holder: a.id };
    expect(hegemony(s, a).reserve).toBe(true);
    expect(hegemony(s, b).reserve).toBe(false);
  });
});

describe('security council, diplomacy and the press', () => {
  it('a permanent member can veto a new seat; two thirds are needed otherwise', () => {
    const s = purchase();
    const [a, b] = s.players;
    s.assembly = { proposals: [], history: [], active: [], council: [a.id] };
    const p: Proposal = { id: 'r', kind: 'council_seat', by: b.id, target: b.id, turn: s.turn, votes: { [b.id]: 'yes', [a.id]: 'no' }, speeches: [] };
    const t = tally(s, p);
    expect(t.passes).toBe(false);
    expect(t.vetoedBy).toEqual([a.id]);
    p.votes[a.id] = 'abstain';
    expect(tally(s, p).passes).toBe(false);              // b alone is short of two thirds
    p.votes[a.id] = 'yes';
    expect(tally(s, p).passes).toBe(true);
  });

  it('diplomacy lists every condition', async () => {
    const { diploMarks } = await import('../src/shared/engine/victory');
    const { societyOf } = await import('../src/shared/engine/society');
    const s = purchase();
    const [a] = s.players;
    s.assembly = { proposals: [], history: [], active: [], council: [a.id] };
    societyOf(a).press = 95; a.stability = 80;
    a.works = Array.from({ length: 5 }, (_, i) => ({ id: 'w' + i, kind: 'architecture' as const, title: 'L', turn: 1 }));
    const d = diploMarks(s, a);
    expect(d.list.map((x) => x.id)).toEqual(['council', 'hostile', 'culture', 'military', 'landmarks', 'press', 'stability']);
    expect(d.list.filter((x) => ['council', 'landmarks', 'press', 'stability', 'culture', 'military'].includes(x.id)).every((x) => x.ok)).toBe(true);
    s.relations = { ...(s.relations ?? {}), [[a.id, s.players[1].id].sort().join('|')]: -60 };
    expect(diploMarks(s, a).list.find((x) => x.id === 'hostile')!.ok).toBe(false);
  });

  it('a press crackdown hurts by how big the cut is', async () => {
    const { societyOf } = await import('../src/shared/engine/society');
    let s = purchase();
    const pid = s.players[0].id;
    societyOf(s.players[0]).press = 70; s.players[0].stability = 60;
    let r = applyAction(s, pid, { t: 'setPress', level: 65 }); s = r.state;
    const small = 60 - s.players[0].stability!;
    s.players[0].stability = 60; societyOf(s.players[0]).repress = 0; societyOf(s.players[0]).press = 70;
    r = applyAction(s, pid, { t: 'setPress', level: 30 }); s = r.state;
    const big = 60 - s.players[0].stability!;
    expect(big).toBeGreaterThan(small);
    expect(societyOf(s.players[0]).repress).toBe(40);
  });
});
