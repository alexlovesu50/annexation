import { describe, expect, it } from 'vitest';
import { applyAction } from '../src/shared/engine';
import { TECH, TECH_BY_ID, TECH_FIELDS, canResearch, fieldOf, has, learn, mendResearch, researchCost, techCount, type TechId } from '../src/shared/tech';
import type { GameState } from '../src/shared/types';
import { setupTwoPlayer } from './helpers';

const me = (s: GameState) => s.players.find((p) => p.id === 'p1')!;

describe('one tree for civil and military technology', () => {
  it('puts every technology on exactly one card', () => {
    const on = TECH_FIELDS.flatMap((f) => f.lines.flatMap((l) => l.steps));
    expect([...on].sort()).toEqual(TECH.map((t) => t.id).sort());
    expect(new Set(on).size).toBe(on.length);
    for (const f of TECH_FIELDS) for (const l of f.lines) for (const id of l.steps) expect(fieldOf(id)).toBe(f.id);
  });
  it('never asks for a later step before an earlier one, and can be finished from nothing', () => {
    const p = me(setupTwoPlayer());
    Object.assign(p, { research: [], tech: {}, projects: [], hasEnrichTech: false });
    const place = new Map(TECH_FIELDS.flatMap((f) => f.lines.flatMap((l) => l.steps.map((id, i) => [id, { l: l.id, i }] as const))));
    for (const t of TECH) for (const r of t.requires) {
      expect(TECH_BY_ID[r], `${t.id} needs ${r}`).toBeTruthy();
      const a = place.get(t.id)!, b = place.get(r)!;
      if (a.l === b.l) expect(b.i, `${t.id} needs ${r}`).toBeLessThan(a.i);
    }
    for (let i = 0; i < TECH.length; i++) learn(p, TECH.find((t) => canResearch(p, t.id))!.id);
    expect(techCount(p)).toBe(TECH.length);
    expect(p.tech).toEqual({ radar: 5, sam: 3, avionics: 3, ecm: 3, stealth: 2 });
    expect(p.hasEnrichTech).toBe(true);
  });
  it('steps of a military line come in order', () => {
    const p = me(setupTwoPlayer());
    Object.assign(p, { research: TECH.filter((t) => !t.tier).map((t) => t.id), tech: { radar: 1 }, projects: [] });
    expect(has(p, 'radar_1')).toBe(true);
    expect(canResearch(p, 'radar_2')).toBe(true);
    expect(canResearch(p, 'radar_3')).toBe(false);
  });
  it('carries games saved under the old rules over', () => {
    const s = setupTwoPlayer(), p = me(s);
    Object.assign(p, { research: ['electromagnetism', 'radar_theory', 'phased_array'] as unknown as TechId[], tech: { sam: 2 }, projects: [{ tech: 'phased_array' as TechId, started: 1 }, { tech: 'radio', started: 1 }] });
    mendResearch(s); mendResearch(s);
    expect(p.research).toEqual(['electromagnetism']);
    expect(p.tech).toEqual({ sam: 2, radar: 3 });
    expect(p.projects!.map((x) => x.tech)).toEqual(['radio']);
  });
  it('enrichment is a technology: cheaper once others have it, and the treaty forbids it', () => {
    const s = setupTwoPlayer(), p = me(s);
    p.res = { dev: 400, grain: 50, iron: 100, oil: 100, uranium: 0 };
    Object.assign(p, { research: ['electromagnetism', 'metallurgy'], projects: [] });
    const first = researchCost(s, p, 'enrichment').dev;
    expect(applyAction(s, 'p1', { t: 'research', tech: 'enrichment' }).ok).toBe(true);
    expect(researchCost({ ...s, enrichTechBuyers: ['p2'] } as GameState, p, 'enrichment').dev).toBeLessThan(first);
    const banned = structuredClone(s);
    me(banned).projects = [];
    banned.assembly = { ...banned.assembly, active: [{ kind: 'nuclear_test_ban', until: 99 }] } as unknown as GameState['assembly'];
    expect(applyAction(banned, 'p1', { t: 'research', tech: 'enrichment' })).toMatchObject({ ok: false, error: 'The Non-Proliferation Treaty forbids enrichment' });
  });
});
