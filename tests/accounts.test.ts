import { describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FOUNDERS } from '../src/shared/character';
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

  it('numbers the first hundred people for good, those from before the badge in the order they came', () => {
    const f = file(), a = createAccounts(f);
    const no = (x: ReturnType<typeof a.register>) => (x.ok ? x.me.founder : 'failed');
    const one = a.register('first_1', 'password1', []);
    expect([no(one), no(a.register('second_2', 'password1', []))]).toEqual([1, 2]);
    expect(one.ok && a.founderOf(a.keyOf(one.token) ?? undefined)).toBe(1);
    // a number goes with its account and is not handed out again
    if (one.ok) a.remove(one.token, 'password1', 'ip');
    expect(no(a.register('third_3', 'password1', []))).toBe(3);
    // accounts opened before there was a badge
    const old = JSON.parse(readFileSync(f, 'utf8')); delete old.founders;
    for (const u of Object.values(old.users) as { founder?: number; created: number; name: string }[]) { delete u.founder; u.created = u.name === 'third_3' ? 1 : 2; }
    writeFileSync(f, JSON.stringify(old));
    const b = createAccounts(f);
    expect(no(b.login('third_3', 'password1', [], 'ip'))).toBe(1);
    expect(no(b.login('second_2', 'password1', [], 'ip'))).toBe(2);
    // the hundredth is the last
    const full = JSON.parse(readFileSync(f, 'utf8')); full.founders = FOUNDERS - 1; writeFileSync(f, JSON.stringify(full));
    const c = createAccounts(f);
    expect([no(c.register('hundred', 'password1', [])), no(c.register('late_one', 'password1', []))]).toEqual([FOUNDERS, undefined]);
  });

  it('gives the honorary badge to the IDs on the list only, however they are written', () => {
    const a = createAccounts(file());
    const yes = a.register('EasyGoin', 'password1', []), no = a.register('easygoing', 'password1', []);
    expect([yes.ok && yes.me.honor, no.ok && no.me.honor]).toEqual([true, undefined]);
    expect(yes.ok && a.honorOf(a.keyOf(yes.token) ?? undefined)).toBe(true);
    expect(a.honorOf('nobody')).toBeUndefined();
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
