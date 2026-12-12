import { describe, expect, it } from 'vitest';
import { TILES } from '../src/shared/map';
import { bearing } from '../src/shared/engine/airdefense';
import { DIG_MAX, angleDiff, battleExposure, digIn, exposureOf, isShielded, placeOnArrival } from '../src/shared/engine/deploy';
import { allLegalMoves, applyTMove } from '../src/shared/engine/tactical';
import type { Battle, GameState, Unit } from '../src/shared/types';

const unit = (over: Partial<Unit>): Unit => ({ id: 'u' + Math.random(), type: 'infantry', owner: 'd', tile: 0, moveUsed: 0, moveBonus: 0, ...over });
const land = TILES.findIndex((t) => t.kind === 'land' && t.neighbors.length >= 3);
const [n1] = TILES[land].neighbors;

describe('positions, facing and entrenchment', () => {
  it('angle maths and exposure bands', () => {
    expect(angleDiff(350, 10)).toBe(20);
    expect(angleDiff(0, 180)).toBe(180);
    expect(exposureOf(unit({ facing: 90 }), 100)).toBe('front');
    expect(exposureOf(unit({ facing: 0 }), 90)).toBe('flank');
    expect(exposureOf(unit({ facing: 0 }), 180)).toBe('rear');
    // fully entrenched units hold all-round positions
    expect(exposureOf(unit({ facing: 0, stance: 'entrenched', dig: 3 }), 180)).toBe('front');
  });

  it('arriving units stand at the border they crossed, facing onward, not dug in', () => {
    const u = unit({ tile: land, dig: 2 });
    placeOnArrival(u, n1, land);
    expect(u.dig).toBe(0);
    expect(angleDiff(u.facing!, bearing(n1, land))).toBeLessThan(1);
    expect(u.pos!.u).toBeGreaterThanOrEqual(0);
    expect(u.pos!.v).toBeLessThanOrEqual(1);
  });

  it('units dig in turn by turn up to their stance cap', () => {
    const s = { units: {} } as unknown as GameState;
    const a = unit({ id: 'a', tile: land, facing: 0, stance: 'entrenched' });
    const b = unit({ id: 'b', tile: land, facing: 0, stance: 'mobile' });
    const c = unit({ id: 'c', tile: land, facing: 0, stance: 'defend', moveUsed: 2, enteredFrom: n1, dig: 1 });
    s.units = { a, b, c };
    for (let i = 0; i < 5; i++) { digIn(s); c.moveUsed = 0; c.enteredFrom = undefined; }
    expect(a.dig).toBe(DIG_MAX.entrenched);
    expect(b.dig).toBe(0);
    expect(c.dig).toBe(DIG_MAX.defend);
    expect(isShielded(a) && isShielded(c) && !isShielded(b)).toBe(true);
  });

  it('a battle reads the majority of defenders facing away as a rear attack', () => {
    const from = bearing(land, n1);
    const atk = unit({ id: 'x', owner: 'a', tile: land, enteredFrom: n1 });
    const d1 = unit({ id: 'd1', tile: land, facing: (from + 180) % 360 });
    const d2 = unit({ id: 'd2', tile: land, facing: (from + 170) % 360 });
    const d3 = unit({ id: 'd3', tile: land, facing: from });
    const s = { units: { x: atk, d1, d2, d3 } } as unknown as GameState;
    const b = { tile: land, domain: 'land', attacker: 'a', defender: 'd', force: { a: ['x'], d: ['d1', 'd2', 'd3'] } } as unknown as Battle;
    expect(battleExposure(s, b).kind).toBe('rear');
    d2.facing = from;
    expect(battleExposure(s, b).kind).toBe('front');
  });

  it('a dug-in piece survives the first capture and keeps its square', () => {
    const b = {
      turn: 'A', movesLeft: 1, pieces: [
        { id: 'A1', type: 'tank', side: 'A', owner: 'a', r: 3, c: 3 },
        { id: 'D1', type: 'infantry', side: 'D', owner: 'd', r: 4, c: 3, shield: true },
      ],
    } as unknown as Battle;
    const mv = allLegalMoves(b, 'A').find((m) => m.kills.includes('D1'))!;
    expect(mv).toBeTruthy();
    const kills = applyTMove(b, mv);
    expect(kills).toEqual([]);
    expect(b.pieces.find((p) => p.id === 'D1')).toMatchObject({ r: 4, c: 3, shield: false });
    expect(b.pieces.find((p) => p.id === 'A1')).not.toMatchObject({ r: 4, c: 3 });
    // the second hit kills it
    b.turn = 'A';
    const again = allLegalMoves(b, 'A').find((m) => m.kills.includes('D1'))!;
    expect(applyTMove(b, again)).toEqual(['D1']);
  });
});
