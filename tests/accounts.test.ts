import { describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAccounts } from '../src/server/accounts';

const file = () => join(mkdtempSync(join(tmpdir(), 'annex-acc-')), 'accounts.json');
const g = (roomId: string, at = 1) => ({ roomId, token: 't' + roomId, playerId: 'p1', at });

describe('accounts', () => {
  it('registers, signs in from another device, and merges that device\'s games', () => {
    const f = file();
    const a = createAccounts(f);
    const r = a.register('Tester_1', 'correct horse', [g('AAA111')]);
    expect(r.ok).toBe(true);
    expect(a.register('tester_1', 'whatever12', []).ok).toBe(false);           // IDs ignore case
    const l = a.login('TESTER_1', 'correct horse', [g('BBB222', 5)], 'ip');
    expect(l.ok && l.me.games.map((x) => x.roomId)).toEqual(['BBB222', 'AAA111']);
    expect(l.ok && a.me(l.token).ok).toBe(true);
    // passwords and session tokens are never stored as they are
    const raw = readFileSync(f, 'utf8');
    expect(raw).not.toContain('correct horse');
    expect(l.ok && raw.includes(l.token!)).toBe(false);
    // a restarted server still knows the account and the session
    const b = createAccounts(f);
    expect(l.ok && b.me(l.token).ok).toBe(true);
  });

  it('rejects bad IDs, short passwords and wrong passwords, and locks out guessing', () => {
    const a = createAccounts(file());
    expect(a.register('ab', 'longenough', []).ok).toBe(false);
    expect(a.register('good_id', 'short', []).ok).toBe(false);
    expect(a.register('good_id', 'longenough', []).ok).toBe(true);
    for (let i = 0; i < 8; i++) expect(a.login('good_id', 'wrong-password', [], 'ip').ok).toBe(false);
    const r = a.login('good_id', 'longenough', [], 'ip');
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/Too many/);
  });

  it('keeps the games list in step and forgets a session on sign-out', () => {
    const a = createAccounts(file());
    const r = a.register('player', 'password1', []);
    if (!r.ok) throw new Error();
    a.setGames(r.token, [g('CCC333'), { roomId: 1, token: 2 }]);              // junk entries are dropped
    const m = a.me(r.token);
    expect(m.ok && m.me.games.map((x) => x.roomId)).toEqual(['CCC333']);
    a.logout(r.token);
    expect(a.me(r.token).ok).toBe(false);
    expect(a.setGames(r.token, []).ok).toBe(false);
  });
});
