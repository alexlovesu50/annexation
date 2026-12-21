import { describe, expect, it } from 'vitest';
import { addUnit, payUpkeep, upkeepBill } from '../src/shared/engine/helpers';
import { setupTwoPlayer } from './helpers';

describe('fuel upkeep', () => {
  it('burns oil first, then imports what is missing for development', () => {
    const s = setupTwoPlayer();
    const p = s.players[0];
    for (const u of Object.values(s.units)) if (u.owner === p.id) delete s.units[u.id];
    for (let i = 0; i < 5; i++) addUnit(s, 'tank', p.id, p.capitalTile!);   // 1.5 oil of fuel
    addUnit(s, 'infantry', p.id, p.capitalTile!);                           // no fuel
    p.res.oil = 10; p.res.dev = 100;
    let b = upkeepBill(s, p.id);
    expect(b.fuel).toBeCloseTo(1.5);
    expect(b.short).toBe(0);
    const dev0 = p.res.dev;
    expect(payUpkeep(s, p)).toBe(true);
    expect(p.res.oil).toBeCloseTo(8.5);
    expect(p.res.dev).toBeCloseTo(dev0 - b.pay);
    // out of oil: the fuel is imported and paid in development
    p.res.oil = 0.5; p.upkeepPaid = false;
    b = upkeepBill(s, p.id);
    expect(b.short).toBeCloseTo(1);
    expect(b.importDev).toBeGreaterThan(0);
    expect(b.dev).toBeCloseTo(b.pay + b.importDev);
    expect(payUpkeep(s, p)).toBe(true);
    expect(p.res.oil).toBeCloseTo(0);
  });
});
