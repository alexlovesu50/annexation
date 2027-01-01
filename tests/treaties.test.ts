import { describe, expect, it } from 'vitest';
import { applyAction } from '../src/shared/engine';
import { TILES } from '../src/shared/map';
import type { Action, GameState, SignatureInput } from '../src/shared/types';
import { allied, bound, relationOf } from '../src/shared/engine/worldrules';
import { observedTiles } from '../src/shared/engine/space';
import { treatyTurn } from '../src/shared/engine/treaties';
import { aiSignature, handSignature, judgeTreaty } from '../src/shared/bot/treaties';
import { setupTwoPlayer } from './helpers';

const must = (s: GameState, pid: string, a: Action) => { const r = applyAction(s, pid, a); if (!r.ok) throw new Error(`${a.t}: ${r.error}`); return r.state; };
const hand: SignatureInput = { method: 'drawn', strokes: [[100, 600, 200, 400, 300, 650, 400, 420]] };
const typed: SignatureInput = { method: 'typed', text: 'Bob' };

describe('treaties', () => {
  it('a draft is signed by every party, then binds them', () => {
    let s = setupTwoPlayer();
    expect(applyAction(s, 'p1', { t: 'proposeTreaty', kind: 'non_aggression', with: ['p2'], signature: { method: 'drawn', strokes: [[1, 1]] } }).ok).toBe(false);  // too short
    s = must(s, 'p1', { t: 'proposeTreaty', kind: 'non_aggression', with: ['p2'], signature: hand });
    const id = s.treaties![0].id;
    expect(bound(s, 'p1', 'p2')).toBe(false);
    expect(applyAction(s, 'p1', { t: 'signTreaty', treatyId: id, signature: hand }).ok).toBe(false);   // already signed
    s = must(s, 'p2', { t: 'signTreaty', treatyId: id, signature: typed });
    expect(s.treaties![0].status).toBe('in_force');
    expect(s.treaties![0].until).toBe(s.turn + 12);
    expect(bound(s, 'p1', 'p2')).toBe(true);
    expect(relationOf(s, 'p1', 'p2')).toBeGreaterThan(0);
    // attacking a treaty partner is refused until the treaty is renounced
    s = must(s, 'p1', { t: 'setReady', ready: true }); s = must(s, 'p2', { t: 'setReady', ready: true });
    expect(s.phase).toBe('mil_move');
    const mover = 'p1' as string, other = mover === 'p1' ? 'p2' : 'p1';
    const mine = Object.values(s.units).find((u) => u.owner === mover && u.type === 'infantry')!;
    const nb = TILES[mine.tile].neighbors.find((n) => TILES[n].kind === 'land')!;
    s.units[Object.values(s.units).find((u) => u.owner === other && u.type === 'infantry')!.id].tile = nb;
    const r = applyAction(s, mover, { t: 'move', unitIds: [mine.id], dest: nb });
    expect(r.ok).toBe(false);
    expect(r.ok ? '' : r.error).toMatch(/treaty/);
    s = must(s, mover, { t: 'renounceTreaty', treatyId: id });
    expect(bound(s, 'p1', 'p2')).toBe(false);
    expect(relationOf(s, 'p1', 'p2')).toBeLessThan(0);
    expect(applyAction(s, mover, { t: 'move', unitIds: [mine.id], dest: nb }).ok).toBe(true);
  });

  it('allies share vision and territory; treaties expire', () => {
    let s = setupTwoPlayer();
    const before = observedTiles(s, 'p1').size;
    s = must(s, 'p1', { t: 'proposeTreaty', kind: 'alliance', with: ['p2'], signature: hand });
    s = must(s, 'p2', { t: 'signTreaty', treatyId: s.treaties![0].id, signature: typed });
    expect(allied(s, 'p1', 'p2')).toBe(true);
    expect(observedTiles(s, 'p1').size).toBeGreaterThan(before);
    s.turn += 21;
    treatyTurn(s);
    expect(allied(s, 'p1', 'p2')).toBe(false);
    expect(s.treaties![0].ended?.how).toBe('expired');
  });

  it('declined drafts end; AIs sign by their own hand', () => {
    let s = setupTwoPlayer();
    s = must(s, 'p1', { t: 'proposeTreaty', kind: 'cooperation', with: ['p2'], signature: typed });
    s = must(s, 'p2', { t: 'declineTreaty', treatyId: s.treaties![0].id });
    expect(s.treaties![0].status).toBe('ended');
    const sig = handSignature('Boreas');
    expect(sig).toEqual(handSignature('Boreas'));
    expect(sig.flat().every((v) => v >= 0 && v <= 1000 && Number.isInteger(v))).toBe(true);
    const p2 = s.players[1];
    p2.botStyle = 'neutral';
    s = must(s, 'p1', { t: 'proposeTreaty', kind: 'non_aggression', with: ['p2'], signature: typed });
    const t = s.treaties!.find((x) => x.status === 'draft')!;
    expect(judgeTreaty(s, p2, t)).toBe(true);
    s = must(s, 'p2', { t: 'signTreaty', treatyId: t.id, signature: aiSignature(p2) });
    expect(bound(s, 'p1', 'p2')).toBe(true);
  });
});
