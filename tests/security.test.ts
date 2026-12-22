import { describe, expect, it } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAccounts } from '../src/server/accounts';
import { clientIp, createBudget, createLimiter, createOn, roomCode, seatOf } from '../src/server/guard';
import { addPlayer, applyAction, createGame, redactFor, removePerson } from '../src/shared/engine';
import { setupTwoPlayer } from './helpers';

describe('server guards', () => {
  it('takes only real seat tokens', () => {
    const tokens = { abc: 'p1' };
    expect(seatOf(tokens, 'abc')).toBe('p1');
    for (const t of ['constructor', '__proto__', 'toString', 'nope', undefined, null, 5, {}]) expect(seatOf(tokens, t)).toBeUndefined();
  });
  it('survives any payload, a missing callback and errors inside a handler', () => {
    const on: Record<string, (...a: unknown[]) => void> = {};
    let calls = 0;
    const listen = createOn({ on: (e: string, f: (...a: unknown[]) => void) => { on[e] = f; } } as never, () => true);
    listen('x', 1, (a, ack) => { calls++; ack({ ok: true, n: (a.deep as { er: string }).er }); });
    for (const args of [[], [null], [5], ['s', 3], [{}], [{ deep: null }]]) expect(() => on.x(...args)).not.toThrow();
    let got: unknown; on.x(undefined, (r: unknown) => { got = r; });
    expect(got).toMatchObject({ ok: false });
    expect(calls).toBe(7);
  });
  it('limits floods but refills', () => {
    const l = createLimiter(2, 1000);
    expect([l.take('a', 0), l.take('a', 1), l.take('a', 2), l.take('b', 2), l.take('a', 1500)]).toEqual([true, true, false, true, true]);
    const b = createBudget(10, 2), t = Date.now() + 5;
    expect([b(1, t), b(1, t), b(1, t), b(1, t + 200)]).toEqual([true, true, false, true]);
  });
  it('refuses even a right room code after too many wrong ones, and makes codes hard to guess', () => {
    const l = createLimiter(2, 1000);
    expect(l.spent('a', 0)).toBe(false);
    l.take('a', 0); l.take('a', 1);
    expect([l.spent('a', 2), l.spent('b', 2), l.spent('a', 1500)]).toEqual([true, false, false]);
    const codes = new Set(Array.from({ length: 500 }, roomCode));
    expect(codes.size).toBe(500);
    for (const c of codes) expect(c).toMatch(/^[2-9A-HJKMNP-Z]{8}$/);
  });
  it('is not fooled by a made-up forwarded address', () => {
    expect(clientIp({ 'x-forwarded-for': '6.6.6.6, 9.9.9.9' }, 'z')).toBe('9.9.9.9');
    expect(clientIp({ 'cf-connecting-ip': '1.2.3.4', 'x-forwarded-for': '6.6.6.6' }, 'z')).toBe('1.2.3.4');
  });
});

describe('accounts under attack', () => {
  const make = () => createAccounts(join(mkdtempSync(join(tmpdir(), 'annex-sec-')), 'accounts.json'));
  it('treats built-in object words as ordinary unknown IDs', () => {
    const a = make();
    for (const id of ['constructor', '__proto__', 'valueof']) expect(a.login(id, 'longenough', [], id).ok).toBe(false);
    expect(a.register('constructor', 'longenough', []).ok).toBe(true);
    expect(a.login('constructor', 'longenough', [], 'x').ok).toBe(true);
  });
  it('a stranger guessing locks out themselves, not the owner', () => {
    const a = make();
    a.register('owner', 'longenough', []);
    for (let i = 0; i < 9; i++) a.login('owner', 'wrong-guess', [], 'stranger');
    expect(a.login('owner', 'longenough', [], 'stranger').ok).toBe(false);
    expect(a.login('owner', 'longenough', [], 'home').ok).toBe(true);
  });
});

describe('what players are sent', () => {
  it('hides the dice, spying, laboratories and AI conversations of others', () => {
    const s = structuredClone(setupTwoPlayer());
    for (const p of s.players) {
      p.projects = [{ tech: 'banking', started: 1 }];
      p.intel = { nets: { p1: 2 }, cyber: 1, ops: [{ turn: 1, op: 'watch', target: 'p1', ok: true, caught: false }], watch: { p1: 9 } };
      p.botMemory = { grudges: { p1: 1 }, proposed: {}, turnSeen: 1, cities: 1, stability: 1, talk: { p1: { n: 1 } } };
    }
    const v = redactFor(s, 'p1'), me = v.players.find((p) => p.id === 'p1')!, you = v.players.find((p) => p.id === 'p2')!;
    expect(v.rngState).toBe(0);
    expect(me.projects).toHaveLength(1);
    expect(me.intel!.ops).toHaveLength(1);
    expect(you.projects).toBeUndefined();
    expect(you.intel).toMatchObject({ nets: {}, cyber: 1 });
    expect(you.intel!.ops ?? you.intel!.watch).toBeUndefined();
    expect(you.botMemory!.talk).toBeUndefined();
    expect(you.botMemory!.grudges).toEqual({ p1: 1 });
    expect(s.players.every((p) => p.projects && p.intel!.ops)).toBe(true);   // the real game is untouched
  });
  it('only the host can send a person out, only from the lobby, and never themselves', () => {
    const s = createGame('T', 'p1', 'A', 1); addPlayer(s, 'p2', 'B'); addPlayer(s, 'p3', 'C');
    expect(() => removePerson(s, 'p2', 'p3')).toThrow();
    for (const id of ['p1', 'nobody', undefined, null, {}]) expect(() => removePerson(s, 'p1', id)).toThrow();
    removePerson(s, 'p1', 'p2');
    expect(s.players.map((p) => [p.id, p.seat])).toEqual([['p1', 0], ['p3', 1]]);
    s.phase = 'econ_purchase';
    expect(() => removePerson(s, 'p1', 'p3')).toThrow(/started/);
  });
  it('someone without a seat sees no hidden forces', () => {
    const s = setupTwoPlayer();
    const n = Object.values(s.units).length;
    expect(n).toBeGreaterThan(0);
    expect(Object.values(redactFor(s, 'nobody').units).length).toBe(0);
  });
  it('a host cannot send a starter kit that hangs the server', () => {
    const s = createGame('T', 'p1', 'A', 1); addPlayer(s, 'p2', 'B');
    const r = applyAction(s, 'p1', { t: 'updateSettings', settings: { kit: { name: 'x', units: { tank: 1e12, junk: 5 }, tier3: Infinity, tier2: 1e12, tier1: 'x', res: { grain: -5, iron: NaN, oil: 3.7, dev: 1e99 } } } } as never);
    expect(r.ok).toBe(true);
    const k = r.state.settings.kit;
    expect(k).toMatchObject({ units: { tank: 200 }, tier2: 300, tier1: 0, res: { grain: 0, iron: 0, oil: 3, dev: 9999 } });
    expect(k.tier3).toBeLessThanOrEqual(300);
    expect('junk' in k.units).toBe(false);
    for (const bad of [null, 5, { kit: 5 }, { kit: {} }]) expect(applyAction(s, 'p1', { t: 'updateSettings', settings: bad } as never).ok).toBe(false);
  });
});
