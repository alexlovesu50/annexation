// The stock market by sector. Each nation's market is six sectors; a sector's price follows its earnings
// (what the sector actually produces, plus how fast the whole economy and its consumers grow) times a
// valuation the market is willing to pay (government investment building the sector's future, its technology
// lead or gap against rival nations, stability and interest rates). The national index is their weighted mix.
import { rand } from '../rng';
import { has, type TechId } from '../tech';
import type { GameState, Player, Sector, SectorState } from '../types';
import { UNITS } from '../data';
import { cityTotal, priceOf } from './helpers';

export const SECTORS: Sector[] = ['agri', 'energy', 'industry', 'defense', 'tech', 'consumer'];
export const SECTOR_NAME: Record<Sector, string> = { agri: 'Agri-food', energy: 'Energy', industry: 'Heavy industry', defense: 'Defense', tech: 'High tech', consumer: 'Consumer' };
export const SECTOR_ICON: Record<Sector, string> = { agri: '🌾', energy: '🛢', industry: '🏭', defense: '🛡', tech: '💻', consumer: '🛍' };
/** How strongly each sector rides the economy's growth (consumers spending). */
const BETA: Record<Sector, number> = { agri: 0.3, energy: 0.6, industry: 0.8, defense: 0.2, tech: 0.7, consumer: 1.1 };
/** Typical size of each sector's activity, to weigh them in the national index. */
const REF: Record<Sector, number> = { agri: 20, energy: 15, industry: 15, defense: 30, tech: 6, consumer: 40 };

/** Which research counts for which sector. */
const TECHS: Record<Sector, TechId[]> = {
  agri: ['green_revolution', 'public_health', 'vaccines'],
  energy: ['renewable_energy', 'industrialization'],
  industry: ['industrialization', 'metallurgy', 'composite_armor', 'naval_engineering', 'architecture'],
  defense: ['rocketry', 'guided_missiles', 'solid_rocket_motors', 'guidance_control', 'hit_to_kill', 'composite_armor', 'aegis', 'sm2', 'sm6', 'sm3'],
  tech: ['scientific_method', 'electromagnetism', 'radio', 'radar_theory', 'computing', 'phased_array', 'internet'],
  consumer: ['printing', 'fine_arts', 'broadcasting', 'banking', 'stock_exchange', 'central_bank', 'internet'],
};

/** A nation's technology in a sector (research, plus military tracks for defense and the space program for high tech). */
export function sectorTech(p: Player, sec: Sector) {
  let n = TECHS[sec].filter((t) => has(p, t)).length;
  if (sec === 'defense') n += Object.values(p.tech ?? {}).reduce((a, x) => a + (x ?? 0), 0) / 3;
  if (sec === 'tech') n += (p.space?.unlocked.length ?? (p.hasSpace ? 2 : 0)) * 0.7;
  if (sec === 'energy') n += p.hasEnrichTech ? 1 : 0;
  return n;
}
/** Lead (+) or gap (−) against the best rival in the sector, about −1..1. */
export function techGap(s: GameState, p: Player, sec: Sector) {
  const mine = sectorTech(p, sec);
  const best = Math.max(0, ...s.players.filter((q) => q.id !== p.id && q.alive && !q.isIndependent).map((q) => sectorTech(q, sec)));
  return (mine - best) / (2 + Math.max(mine, best));
}

const unitValue = (s: GameState, pid: string) => Object.values(s.units).reduce((a, u) => {
  if (u.owner !== pid) return a;
  const c = UNITS[u.type].cost; return a + c.dev + (c.iron + c.oil + c.grain) / 2;
}, 0);
const count = (s: GameState, pid: string, f: (ts: GameState['tiles'][number]) => number) => s.tiles.reduce((a, ts) => a + ((ts.cities[pid] ?? 0) > 0 ? f(ts) : 0), 0);
const marine = (s: GameState, pid: string, kind: string) => s.tiles.reduce((a, ts) => a + (ts.marine ?? []).filter((m) => m.owner === pid && m.kind === kind).length, 0);

/** What a sector produces this turn, and the capital (works, plants, forces) the government has put into it. */
export function sectorActivity(s: GameState, p: Player, sec: Sector): { out: number; cap: number } {
  const inc = p.fin?.lastIncome ?? { grain: 0, iron: 0, oil: 0, uranium: 0 };
  const cities = cityTotal(s, p.id);
  switch (sec) {
    case 'agri': return { out: (inc.grain + 2 * marine(s, p.id, 'fishery')) * (p.hunger ? 0.7 : 1), cap: count(s, p.id, (t) => t.sources.grain) + marine(s, p.id, 'fishery') + (has(p, 'green_revolution') ? 2 : 0) };
    case 'energy': return { out: inc.oil + 3 * inc.uranium + 3 * marine(s, p.id, 'rig'), cap: count(s, p.id, (t) => t.sources.oil + t.enrichment) + marine(s, p.id, 'rig') };
    case 'industry': return { out: inc.iron + 0.15 * cities, cap: count(s, p.id, (t) => t.sources.iron + (t.bunkers[p.id] ?? 0) + (t.airbases?.[p.id] ?? 0)) };
    case 'defense': {
      const v = unitValue(s, p.id), war = s.battles.some((b) => b.attacker === p.id || b.defender === p.id) || !!p.lastWarCost;
      return { out: v / 4 * (war ? 1.3 : 1), cap: v };
    }
    case 'tech': return { out: 1 + (p.research?.length ?? 0) * 0.6 + sectorTech(p, 'tech'), cap: (p.research?.length ?? 0) + Object.values(p.tech ?? {}).reduce((a, x) => a + (x ?? 0), 0) + (p.space?.unlocked.length ?? 0) * 2 };
    case 'consumer': return { out: Math.max(1, p.fin?.gdp ?? 0) * ((p.stability ?? 70) / 70) * (1 + 2 * (p.fin?.creditGrowth ?? 0)), cap: cities + count(s, p.id, (t) => t.cultural?.[p.id] ?? 0) };
  }
}

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const r2 = (x: number) => Math.round(x * 100) / 100;

/** One turn of a nation's sectors; returns the national index (their weighted mix). */
export function sectorTurn(s: GameState, p: Player, opts: { rate: number; neutral: number; inflation: number; lost: number }): number {
  const f = p.fin!;
  f.sectors ??= {};
  const gdpGrowth = f.prevGdp > 0 ? clamp((f.gdp - f.prevGdp) / f.prevGdp, -0.3, 0.3) : 0;
  let wsum = 0, isum = 0;
  for (const sec of SECTORS) {
    const act = sectorActivity(s, p, sec);
    const base = s.markets?.[p.id] ?? 100 * priceOf(p);   // a new sector starts where the national market stands
    const st: SectorState = f.sectors[sec] ?? { idx: base, earn: base, out: act.out, cap: act.cap };
    const outGrowth = st.out > 0 ? clamp((act.out - st.out) / st.out, -0.3, 0.3) : 0;
    const invest = clamp((act.cap - st.cap) / Math.max(2, st.cap), -0.5, 0.5);         // government building the sector up (or letting it run down)
    const gap = techGap(s, p, sec);
    // earnings: what the sector sells, what consumers spend, and prices
    st.earn = r2(Math.max(5, st.earn * (1 + 0.3 * outGrowth + BETA[sec] * gdpGrowth * 0.4 + opts.inflation / 400)));
    // valuation: the future the market prices in
    const mult = 1 + 0.35 * Math.tanh(2 * gap) + 0.3 * Math.tanh(3 * invest) + ((p.stability ?? 70) - 65) / 300 - 0.015 * (opts.rate - opts.neutral) - 0.006 * ((f.tax?.company ?? 20) - 20)   // profits after tax
      + (sec === 'defense' && act.out > st.out * 1.05 ? 0.05 : 0);
    const target = st.earn * mult;
    const noise = (rand(s) - 0.5) * 0.04;
    const before = st.idx;
    st.idx = r2(Math.max(5, st.idx + (target - st.idx) * 0.35 + st.idx * (noise - 0.04 * opts.lost)));
    st.drivers = { output: r2(outGrowth * 100), consumers: r2(BETA[sec] * gdpGrowth * 60), invest: r2(invest * 100), gap: r2(gap * 100), change: r2(((st.idx - before) / before) * 100) };
    st.out = act.out; st.cap = act.cap;
    st.hist = [...(st.hist ?? []), st.idx].slice(-30);
    f.sectors[sec] = st;
    const w = Math.sqrt(Math.max(0.05, act.out / REF[sec]));
    wsum += w; isum += w * st.idx;
  }
  return Math.round((isum / wsum) * 10) / 10;
}

/** Index of a market: a nation ("p2") or one of its sectors ("p2.tech"). */
export function sectorIndex(s: GameState, key: string) {
  const [nation, sec] = key.split('.');
  return s.players.find((x) => x.id === nation)?.fin?.sectors?.[sec as Sector]?.idx ?? null;
}
