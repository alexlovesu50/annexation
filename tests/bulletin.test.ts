import { describe, expect, it } from 'vitest';
import { applyAction } from '../src/shared/engine';
import { missileAlarm } from '../src/shared/engine/arsenal';
import { newest, noticesOf } from '../src/client/notices';
import type { GameState } from '../src/shared/types';
import { setupTwoPlayer } from './helpers';

/** What p2 is told after p1 did something: the engine's own words, read as the screen reads them. */
const told = (s: GameState, me: string) => noticesOf(s.chat, { id: me, name: s.players.find((p) => p.id === me)!.name })
  .filter((n) => n.threat).map((n) => ({ ...n.threat!, ...(n.tile !== undefined ? { tile: n.tile } : {}) }));

describe('a rival\'s steps towards the bomb come up by themselves', () => {
  const start = () => {
    const s = setupTwoPlayer(), p = s.players[0];
    s.phase = 'econ_purchase'; p.hasEnrichTech = true; p.res = { dev: 5000, grain: 500, iron: 500, oil: 500, uranium: 50 };
    return s;
  };
  it('an enrichment center, with the place', () => {
    const s = start(), p = s.players[0], r = applyAction(s, 'p1', { t: 'buy', item: 'enrichment', tile: p.capitalTile! } as never);
    expect(r.ok && told(r.state, 'p2')).toEqual([{ k: 'center', who: p.name, tile: p.capitalTile }]);
    expect(r.ok && told(r.state, 'p1')).toEqual([]);            // one's own work is no threat
  });
  it('a nuclear test, whether it worked or not', () => {
    const r = applyAction(start(), 'p1', { t: 'testNuke' } as never), list = r.ok ? told(r.state, 'p2') : [];
    expect(list.length).toBeGreaterThan(0); expect(['test', 'dud']).toContain(list[0].k); expect(list[0].tile).toBeTypeOf('number');
  });
  it('a new missile, told to everyone even when it reaches nobody', () => {
    const s = start(); s.players[0].alarmed = {}; s.players[1].alarmed = {}; s.players[0].research = ['srbm'] as never;
    missileAlarm(s);
    expect(told(s, 'p2')).toEqual([{ k: 'missile', who: s.players[0].name, kind: 'SRBM' }]);
  });
  it('several of a kind are one line', () => {
    let s = start(); const t = s.players[0].capitalTile!;
    for (let i = 0; i < 2; i++) { const r = applyAction(s, 'p1', { t: 'buy', item: 'enrichment', tile: t } as never); if (r.ok) s = r.state; }
    const list = noticesOf(s.chat, { id: 'p2', name: s.players[1].name }).filter((n) => n.threat);
    expect(newest(list)).toHaveLength(1); expect(newest(list)[0].id).toBe(list.at(-1)!.id);
  });
});
