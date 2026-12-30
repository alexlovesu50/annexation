// Intelligence (design: espionage and cyber warfare). Agents are planted first; a network lets you watch a
// nation's forces, steal its technology, sabotage its mines or meddle in its elections. Cyber attacks (with
// Computing) hit banks, power grids and air defence radars. Every operation can be caught, and being caught
// costs far more goodwill than the operation was worth.
import { TILES } from '../map';
import { rand } from '../rng';
import { TECH, canResearch, has, learn } from '../tech';
import type { GameState, Intel, Player, SpyFinding, SpyOp } from '../types';
import { check, getPlayer, log, news, pay } from './helpers';
import { finOf, steady } from './finance';
import { societyOf } from './society';
import { adjustRelation } from './worldrules';

export const OPS: Record<SpyOp, { name: string; dev: number; base: number; net: number; cyber?: boolean; text: string }> = {
  network:    { name: 'Plant agents', dev: 5, base: 0.65, net: 0, text: 'Build up an agent network (up to 3). Every other spy operation needs one.' },
  watch:      { name: 'Watch their forces', dev: 3, base: 0.75, net: 1, text: 'See their units and cities through the fog of war for two turns.' },
  steal_tech: { name: 'Steal a technology', dev: 8, base: 0.4, net: 1, text: 'Take one technology they have that you could research next.' },
  hinder:     { name: 'Hinder research and launches', dev: 8, base: 0.45, net: 1, text: 'Every project in their laboratories falls back two turns, and their rockets are 25 points less likely to work until the end of next turn.' },
  sabotage:   { name: 'Sabotage', dev: 6, base: 0.5, net: 1, text: 'Wreck one of their oil wells or mines (or cost them 2 money).' },
  meddle:     { name: 'Meddle in politics', dev: 6, base: 0.45, net: 2, text: 'Approval of their government falls by 10 (twice that just before an election).' },
  cyber_bank: { name: 'Hack their banks', dev: 7, base: 0.5, net: 0, cyber: true, text: 'Their stock market falls 8%, their currency 3%, and more households fall behind.' },
  cyber_grid: { name: 'Black out the grid', dev: 7, base: 0.5, net: 0, cyber: true, text: 'Their next money income is 15% lower.' },
  cyber_air:  { name: 'Blind their radars', dev: 7, base: 0.45, net: 0, cyber: true, text: 'Their radars see nothing during this turn\'s military phase.' },
};
export const OPS_PER_TURN = 2;
export const cyberCost = (level: number) => ({ dev: 8 * (level + 1), iron: 1 });

export function intelOf(p: Player): Intel {
  p.intel ??= { nets: {}, cyber: 0 };
  return p.intel;
}
const counter = (t: Player) => 0.08 * (t.intel?.cyber ?? 0) + ((t.soc?.press ?? 70) < 30 ? 0.1 : 0);

/** Chance the operation works (before you try it). */
export function opChance(p: Player, t: Player, op: SpyOp) {
  const spec = OPS[op];
  const net = p.intel?.nets[t.id] ?? 0;
  let c = spec.base - counter(t);
  if (spec.cyber) c += (has(p, 'internet') ? 0.1 : 0) + 0.05 * (p.intel?.cyber ?? 0) - 0.07 * (t.intel?.cyber ?? 0);
  else if (op !== 'network') c += 0.1 * (net - 1);
  return Math.max(0.05, Math.min(0.9, c));
}
/** Why an operation cannot be tried now, or null. */
export function opBlock(s: GameState, p: Player, t: Player, op: SpyOp): string | null {
  const spec = OPS[op];
  if (!spec) return 'Unknown operation';
  const i = p.intel;
  if ((i?.opsTurn === s.turn ? i.opsCount ?? 0 : 0) >= OPS_PER_TURN) return `At most ${OPS_PER_TURN} operations a turn`;
  if (spec.cyber && !has(p, 'computing')) return 'Requires Computing';
  if ((i?.nets[t.id] ?? 0) < spec.net) return spec.net > 1 ? `Needs an agent network of ${spec.net} there` : 'Plant agents there first';
  if (op === 'network' && (i?.nets[t.id] ?? 0) >= 3) return 'Your network there is complete';
  if (op === 'steal_tech' && !stealable(p, t).length) return 'They know nothing you could use yet';
  return null;
}
const stealable = (p: Player, t: Player) => TECH.filter((x) => x.id !== 'enrichment' && has(t, x.id) && canResearch(p, x.id)).map((x) => x.id);

export function spyOp(s: GameState, pid: string, nation: string, op: SpyOp) {
  check(s.phase === 'econ_purchase', 'Operations are ordered in the purchasing step');
  check(nation !== pid, 'Choose another nation');
  const p = getPlayer(s, pid), t = getPlayer(s, nation);
  check(t.alive && !t.isIndependent, 'That nation is gone');
  const block = opBlock(s, p, t, op);
  check(!block, block ?? '');
  const spec = OPS[op];
  pay(p, { dev: spec.dev }, spec.name.toLowerCase());
  const i = intelOf(p);
  if (i.opsTurn !== s.turn) { i.opsTurn = s.turn; i.opsCount = 0; }
  i.opsCount = (i.opsCount ?? 0) + 1;
  const ok = rand(s) < opChance(p, t, op);
  const caught = rand(s) < (ok ? (op === 'network' || op === 'watch' ? 0.1 : 0.2) : 0.4) + counter(t) / 2;
  const got: SpyFinding = {};
  if (ok) apply(s, p, t, op, got);
  else if (!spec.cyber && op !== 'network' && i.nets[t.id]) i.nets[t.id]--;   // a failed operation burns agents
  (i.ops ??= []).push({ turn: s.turn, op, target: t.id, ok, caught, ...(Object.keys(got).length ? { got } : {}) });
  if (i.ops.length > 30) i.ops.splice(0, i.ops.length - 30);
  if (caught) {
    adjustRelation(s, pid, nation, op === 'meddle' || spec.cyber ? -30 : -20, 'spy');
    if (!spec.cyber) i.nets[t.id] = Math.max(0, (i.nets[t.id] ?? 0) - 1);
    steady(t, 2, 'rally');                         // the country rallies
    const ti = intelOf(t);
    (ti.ops ??= []).push({ turn: s.turn, op, target: t.id, ok, caught: true, by: pid });
    log(s, `🕵 ${t.name} caught ${p.name} ${spec.cyber ? 'behind a cyber attack' : 'spying'} (${spec.name.toLowerCase()}).`);
    news(s, { kind: spec.cyber ? 'cyber_caught' : 'spy_caught', a: pid, b: nation, tone: -2, tag: op });
  } else if (ok && spec.cyber) {
    log(s, `💻 ${t.name} was hit by a cyber attack (${spec.name.toLowerCase()}). Nobody claimed it.`);
    news(s, { kind: 'cyber', a: nation, tone: -1, tag: op });
  }
  return { ok, caught };
}

function apply(s: GameState, p: Player, t: Player, op: SpyOp, got: SpyFinding) {
  const i = intelOf(p);
  switch (op) {
    case 'network': i.nets[t.id] = Math.min(3, (i.nets[t.id] ?? 0) + 1); break;
    case 'watch': {
      (i.watch ??= {})[t.id] = s.turn + 1;
      // the report stays on file after the agents stop watching
      const where = new Map<number, number>();
      got.units = {};
      for (const u of Object.values(s.units)) if (u.owner === t.id) { got.units[u.type] = (got.units[u.type] ?? 0) + 1; where.set(u.tile, (where.get(u.tile) ?? 0) + 1); }
      got.where = [...where].sort((a, b) => b[1] - a[1]).slice(0, 5);
      break;
    }
    case 'steal_tech': {
      const list = stealable(p, t);
      const id = list[Math.floor(rand(s) * list.length)];
      learn(p, id);
      got.tech = id;
      news(s, { kind: 'tech_theft', a: t.id, tone: -1, tag: id });
      break;
    }
    case 'hinder': {
      const at = (t.projects ?? []).filter((x) => x.started >= 0);
      for (const x of at) x.started = Math.min(s.turn, x.started + 2);
      intelOf(t).sabotaged = s.turn + 1;
      got.n = at.length;
      log(s, `💥 Broken instruments and lost data set back the laboratories and rockets of ${t.name}.`);
      break;
    }
    case 'sabotage': {
      const tiles = s.tiles.map((ts, k) => ({ ts, k })).filter(({ ts }) => (ts.cities[t.id] ?? 0) > 0 && (ts.sources.oil + ts.sources.iron) > 0);
      const hit = tiles[Math.floor(rand(s) * tiles.length)];
      if (hit) { const src = hit.ts.sources.oil > 0 ? 'oil' : 'iron'; hit.ts.sources[src]--; got.tile = hit.k; got.src = src; news(s, { kind: 'sabotage', a: t.id, tone: -1, tile: hit.k, tag: src }); log(s, `💥 An explosion wrecked ${src === 'oil' ? 'an oil well' : 'a mine'} in ${TILES[hit.k].name}.`); }
      else t.pendingDevLoss += 2;
      break;
    }
    case 'meddle': { const q = societyOf(t); got.n = q.nextElection - s.turn <= 2 ? 20 : 10; q.approval = Math.max(0, q.approval - got.n); break; }
    case 'cyber_bank': {
      const f = finOf(t);
      if (s.markets?.[t.id]) s.markets[t.id] = Math.round(s.markets[t.id] * 0.92 * 10) / 10;
      f.currency = Math.round(f.currency * 0.97 * 10) / 10;
      f.delinq = (f.delinq ?? 0.6) + 1;
      break;
    }
    case 'cyber_grid': intelOf(t).gridDown = true; break;
    case 'cyber_air': intelOf(t).airDown = s.turn; break;
  }
}

export function cyberDefense(s: GameState, pid: string) {
  check(s.phase === 'econ_purchase', 'Cyber defence is built in the purchasing step');
  const p = getPlayer(s, pid), i = intelOf(p);
  check(has(p, 'computing'), 'Requires Computing');
  check(i.cyber < 3, 'Your cyber defence is at its best');
  pay(p, cyberCost(i.cyber), 'cyber defence');
  i.cyber++;
  log(s, `🛡 ${p.name} strengthened its cyber defence (level ${i.cyber}).`);
}

/** Nations whose forces `pid` can see this turn thanks to its agents. */
export const watched = (s: GameState, pid: string) =>
  Object.entries(s.players.find((x) => x.id === pid)?.intel?.watch ?? {}).filter(([, until]) => until >= s.turn).map(([id]) => id);
