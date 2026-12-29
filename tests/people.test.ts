import { rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createAccounts } from '../src/server/accounts';
import { SKINS, facesOf, folkOf, mingle, skinOf } from '../src/shared/people';
import type { MigrationPolicy, Society } from '../src/shared/types';

const others = (mix: number, own = 2) => Array.from({ length: 6 }, (_, i) => facesOf({ own, mix }, String.fromCharCode(i)).slice(0, 4)).flat().filter((x) => x !== own).length / 24;
const after = (immigration: MigrationPolicy, turns: number, mix?: number) => { const q = { immigration, foreign: 0, mix } as Society; for (let i = 0; i < turns; i++) mingle(q); return q.mix!; };

describe('the faces of a nation', () => {
  it('takes only a skin there is', () => {
    expect([0, SKINS.length - 1].map(skinOf)).toEqual([0, SKINS.length - 1]);
    for (const x of [-1, SKINS.length, 1.5, '2', null, undefined, {}]) expect(skinOf(x)).toBeUndefined();
  });
  it('the general takes after the leader, and the ranks hold the share they should', () => {
    for (let own = 0; own < SKINS.length; own++) expect(facesOf({ own, mix: 0.9 }, 'x')[4]).toBe(own);
    expect(others(0)).toBe(0);
    for (const m of [0.05, 0.35, 0.8]) expect(others(m)).toBeCloseTo(m, 1);
    expect(new Set(facesOf({ own: 0, mix: 1 }, 'a')).size).toBeGreaterThan(2);
  });
  it('open borders mix the army little by little, closed ones make it alike again', () => {
    const one = after('open', 1, 0.35), eight = after('open', 8, 0.35);
    expect(one).toBeGreaterThan(0.35); expect(one).toBeLessThan(0.55); expect(eight).toBeGreaterThan(0.7);
    expect(after('closed', 12, eight)).toBeLessThan(0.1);
    expect(folkOf({ skin: 4, color: '#e02424', soc: { immigration: 'closed', foreign: 0.05 } as Society })).toEqual({ own: 4, mix: 0.05 });
    expect(folkOf({ color: '#e02424', soc: undefined }).own).toBeLessThan(SKINS.length);
  });
  const file = join(tmpdir(), `annex-skin-${process.pid}.json`);
  afterEach(() => rmSync(file, { force: true }));
  it('an account keeps the choice, and drops it again', () => {
    const a = createAccounts(file), r = a.register('Skin_Test', 'long enough', []); if (!r.ok) throw new Error(r.error);
    a.setSkin(r.token, 3); expect(createAccounts(file).me(r.token)).toMatchObject({ me: { skin: 3 } });
    a.setSkin(r.token, 99); const m = a.me(r.token); expect(m.ok && m.me.skin).toBe(undefined);
    expect(a.setSkin('nobody', 1).ok).toBe(false);
  });
});
