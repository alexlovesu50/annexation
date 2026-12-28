import { describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAccounts } from '../src/server/accounts';
import { createReports, isOperator, keyTrouble, reportFrom } from '../src/server/reports';
import { addPlayer, applyAction, createGame, redactFor } from '../src/shared/engine';
import { FORMER, erasePerson, hideBlocked } from '../src/shared/engine/people';
import { botAction } from '../src/shared/bot';
import type { Action, GameState } from '../src/shared/types';
import { setupTwoPlayer } from './helpers';

const tmp = (f: string) => join(mkdtempSync(join(tmpdir(), 'annex-')), f);
const must = (s: GameState, pid: string, a: Action) => { const r = applyAction(s, pid, a); if (!r.ok) throw new Error(r.error); return r.state; };

describe('deleting an account', () => {
  it('needs the password, then removes everything and signs every device out', () => {
    const file = tmp('accounts.json'), acc = createAccounts(file);
    const games = [{ roomId: 'ROOM', token: 'seat', playerId: 'p1', at: 1 }];
    const a = acc.register('Tester1', 'test-pass-1', games), b = acc.login('tester1', 'test-pass-1', [], 'x');
    if (!a.ok || !b.ok) throw new Error('setup');
    expect(acc.remove(a.token, 'wrong-pass', 'x')).toEqual({ ok: false, error: 'Wrong password' });
    expect(acc.remove('0'.repeat(64), 'test-pass-1', 'x').ok).toBe(false);
    expect(acc.me(a.token).ok).toBe(true);
    expect(acc.remove(a.token, 'test-pass-1', 'x')).toMatchObject({ ok: true, games });
    expect([acc.me(a.token).ok, acc.me(b.token).ok, acc.login('tester1', 'test-pass-1', [], 'x').ok]).toEqual([false, false, false]);
    expect(readFileSync(file, 'utf8')).not.toMatch(/tester1/i);
    expect(acc.register('Tester1', 'other-pass-2', []).ok).toBe(true);   // the ID is free again
  });
  it('locks after many wrong passwords', () => {
    const acc = createAccounts(tmp('accounts.json')), a = acc.register('Tester1', 'test-pass-1', []);
    if (!a.ok) throw new Error('setup');
    for (let i = 0; i < 8; i++) acc.remove(a.token, 'nope-nope', 'x');
    expect(acc.remove(a.token, 'test-pass-1', 'x')).toMatchObject({ ok: false, error: expect.stringContaining('Too many') });
  });
});

describe('taking a person out of a game', () => {
  it('hands a running game to the AI and clears name, words and signatures', () => {
    let s = setupTwoPlayer();
    s.players[0].name = 'Annabel'; s.hostId = 'p1';
    s = must(s, 'p1', { t: 'chat', text: 'my secret', to: null });
    s.log.push('Annabel took a city.');
    s.treaties = [{ id: 't1', kind: 'peace', parties: ['p1', 'p2'], by: 'p1', turn: 1, status: 'draft', signatures: [{ by: 'p1', turn: 1, method: 'typed', text: 'Annabel Real' }] }];
    expect(erasePerson(s, 'p1')).toBe(true);
    expect(JSON.stringify(s)).not.toMatch(/Annabel|my secret/);
    expect(s.players[0]).toMatchObject({ name: FORMER, isBot: true });
    expect(s.hostId).toBe('p2');
    expect(() => botAction(s, 'p1')).not.toThrow();
  });
  it('leaves the lobby, and says so when nobody else is left', () => {
    const s = createGame('R', 'p1', 'Annabel');
    expect(erasePerson(structuredClone(s), 'p1')).toBe(false);
    addPlayer(s, 'p2', 'Ben');
    expect(erasePerson(s, 'p1')).toBe(true);
    expect(s.players.map((p) => [p.id, p.seat])).toEqual([['p2', 0]]);
    expect(s.hostId).toBe('p2');
    const solo = setupTwoPlayer(); solo.players[1].isBot = true;
    expect(erasePerson(solo, 'p1')).toBe(false);
  });
});

describe('report and block', () => {
  it('hides a blocked person only from the one who blocked them', () => {
    let s = setupTwoPlayer();
    s = must(s, 'p2', { t: 'chat', text: 'rude', to: null });
    s = must(s, 'p1', { t: 'chat', text: 'mine', to: null });
    const seen = (x: GameState) => x.chat.filter((m) => m.from !== 'system').map((m) => m.text);
    expect(seen(hideBlocked(redactFor(s, 'p1'), ['p2']))).toEqual(['mine']);
    expect(seen(hideBlocked(redactFor(s, 'p2'), undefined))).toEqual(['rude', 'mine']);
    expect(seen(s)).toEqual(['rude', 'mine']);
  });
  it('quotes the server\'s copy, and never what the reporter could not see', () => {
    let s = setupTwoPlayer();
    s = must(s, 'p2', { t: 'chat', text: 'rude', to: null });
    const id = s.chat.at(-1)!.id;
    s.chat.push({ id: id + 1, from: 'p2', to: ['p2', 'p3'], text: 'private to p3', at: 0 });
    const r = reportFrom(s, 'p1', { about: 'p2', reason: 'abuse', note: 'x'.repeat(999), messageId: id, message: 'made up' })!;
    expect(r).toMatchObject({ message: 'rude', recent: ['rude'], reason: 'abuse' });
    expect(r.note).toHaveLength(300);
    expect(reportFrom(s, 'p1', { about: 'p2', reason: 'abuse', messageId: id + 1 })!.message).toBeUndefined();
    for (const bad of [{ about: 'p1', reason: 'abuse' }, { about: 'zz', reason: 'abuse' }, { about: 'p2', reason: 'nope' }, {}]) expect(reportFrom(s, 'p1', bad)).toBeNull();
  });
  it('keeps reports on disk for 90 days', () => {
    const file = tmp('reports.json'), base = { room: 'R', by: 'A', about: 'B', reason: 'spam', note: '', recent: [] };
    const r = createReports(file);
    r.add(base, 0); r.add({ ...base, about: 'C' }, 80 * 86_400_000);
    expect(existsSync(file)).toBe(true);
    r.prune(91 * 86_400_000);
    expect(createReports(file).list().map((x) => x.about)).toEqual(['C']);
    r.remove(r.list()[0].id);
    expect(createReports(file).list()).toEqual([]);
  });
  it('opens the list only with a real key', () => {
    const key = 'k'.repeat(20);
    expect([isOperator(key, key), isOperator('x', key), isOperator('', ''), isOperator(undefined, undefined), isOperator('short', 'short'), isOperator({}, key)]).toEqual([true, false, false, false, false, false]);
    expect(isOperator(key + ' ', ` ${key}\n`)).toBe(true);                    // pasted with a space or a line end
    expect([keyTrouble(undefined), keyTrouble('  '), keyTrouble('short'), keyTrouble('short'.padEnd(30)), keyTrouble(key)]).toEqual(['unset', 'unset', 'short', 'short', undefined]);
  });
});
