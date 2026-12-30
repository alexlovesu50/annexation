// Intelligence (design: espionage and cyber warfare). Agents are planted first; a network lets you watch a
// nation's forces, steal its technology, sabotage its mines or meddle in its elections. Cyber attacks (with
// Computing) hit banks, power grids and air defence radars. Every operation can be caught, and being caught
// costs far more goodwill than the operation was worth. An operation can be prepared for a turn or two: it works more often,
// but the other side may see signs of it and set its guards, or uncover it. Agents are lost only when they are caught.
import { TILES } from '../map';
import { rand } from '../rng';
import { TECH, TECH_BY_ID, canResearch, has, learn } from '../tech';
import type { GameState, GuardPlace, Intel, Player, SpyFinding, SpyOp, SpyPlan, SpyStyle } from '../types';
import { check, getPlayer, log, news, pay, systemChat } from './helpers';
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
/** Operations a turn, and as many can be prepared at the same time: computers sift what agents send home. */
export const opsPerTurn = (p: Player) => 2 + (has(p, 'computing') ? 1 : 0);
/** What each turn of preparation adds to the chance, up to the last. */
export const PREP = [0, 0.15, 0.25];
export const STYLES: SpyStyle[] = ['quiet', 'normal', 'bold'];
/** Quiet work does half as much and is traced half as often; bold work does half as much again and is easily traced. */
export const STYLE: Record<SpyStyle, { k: number; caught: number }> = { quiet: { k: 0.5, caught: 0.5 }, normal: { k: 1, caught: 1 }, bold: { k: 1.5, caught: 1.6 } };
/** These two have nothing to do more or less of. */
export const hasStyle = (op: SpyOp) => op !== 'network' && op !== 'cyber_air';
export const canPrepare = (op: SpyOp) => op !== 'network';
export const GUARDS: GuardPlace[] = ['labs', 'industry', 'banks', 'state'];
/** Where an operation strikes: what the guards of that place can stop. */
export const PLACE: Record<SpyOp, GuardPlace | null> = { network: null, watch: 'state', steal_tech: 'labs', hinder: 'labs', sabotage: 'industry', meddle: 'state', cyber_bank: 'banks', cyber_grid: 'industry', cyber_air: 'state' };
export const GUARD_CUT = 0.15;
const guarded = (t: Player, op: SpyOp) => !!t.intel?.guard && t.intel.guard.place === PLACE[op];
export const cyberCost = (level: number) => ({ dev: 8 * (level + 1), iron: 1 });

export function intelOf(p: Player): Intel {
  p.intel ??= { nets: {}, cyber: 0 };
  return p.intel;
}
const counter = (t: Player) => 0.08 * (t.intel?.cyber ?? 0) + ((t.soc?.press ?? 70) < 30 ? 0.1 : 0);

/** Chance the operation works (before you try it) after `prep` turns of preparation. Guards are secret: whoever asks for
 *  another nation sees the chance without them. */
export function opChance(p: Player, t: Player, op: SpyOp, prep = 0) {
  const spec = OPS[op];
  const net = p.intel?.nets[t.id] ?? 0;
  let c = spec.base - counter(t);
  if (spec.cyber) c += (has(p, 'internet') ? 0.1 : 0) + 0.05 * (p.intel?.cyber ?? 0) - 0.07 * (t.intel?.cyber ?? 0);
  else if (op !== 'network') c += 0.1 * (net - 1);
  c += PREP[Math.max(0, Math.min(PREP.length - 1, prep))] - (guarded(t, op) ? GUARD_CUT : 0);
  return Math.max(0.05, Math.min(0.9, c));
}
/** Chance of being traced: `ok` when it works. */
export const caughtChance = (t: Player, op: SpyOp, ok: boolean, style: SpyStyle = 'normal') =>
  Math.min(0.95, (ok ? (op === 'network' || op === 'watch' ? 0.1 : 0.2) : 0.4) * STYLE[style].caught + counter(t) / 2 + (guarded(t, op) ? 0.15 : 0));
export const prepOf = (s: GameState, x: SpyPlan) => Math.min(PREP.length - 1, s.turn - x.since);
/** Why an operation cannot be tried now, or null. `later`: it is only prepared, or was paid for when it was. */
export function opBlock(s: GameState, p: Player, t: Player, op: SpyOp, later: 'prepare' | null = null): string | null {
  const spec = OPS[op];
  if (!spec) return 'Unknown operation';
  const i = p.intel;
  const most = opsPerTurn(p);
  if (later) {
    if (!canPrepare(op)) return 'This needs no preparation';
    if (i?.plans?.some((x) => x.op === op && x.target === t.id)) return 'Already being prepared';
    if ((i?.plans?.length ?? 0) >= most) return `At most ${most} operations can be prepared at once`;
  } else if ((i?.opsTurn === s.turn ? i.opsCount ?? 0 : 0) >= most) return `At most ${most} operations a turn`;
  if (spec.cyber && !has(p, 'computing')) return 'Requires Computing';
  if ((i?.nets[t.id] ?? 0) < spec.net) return spec.net > 1 ? `Needs an agent network of ${spec.net} there` : 'Plant agents there first';
  if (op === 'network' && (i?.nets[t.id] ?? 0) >= 3) return 'Your network there is complete';
  if (op === 'steal_tech' && !stealable(p, t).length) return 'They know nothing you could use yet';
  return null;
}
export const stealable = (p: Player, t: Player) => TECH.filter((x) => x.id !== 'enrichment' && has(t, x.id) && canResearch(p, x.id)).map((x) => x.id);

export function spyOp(s: GameState, pid: string, nation: string, op: SpyOp, style: SpyStyle = 'normal', plan?: SpyPlan) {
  check(s.phase === 'econ_purchase', 'Operations are ordered in the purchasing step');
  check(nation !== pid, 'Choose another nation');
  const p = getPlayer(s, pid), t = getPlayer(s, nation);
  check(t.alive && !t.isIndependent, 'That nation is gone');
  const block = opBlock(s, p, t, op);
  check(!block, block ?? '');
  check(STYLES.includes(style), 'Unknown way');
  if (!hasStyle(op)) style = 'normal';
  const spec = OPS[op];
  if (!plan) pay(p, { dev: spec.dev }, spec.name.toLowerCase());
  const i = intelOf(p);
  if (i.opsTurn !== s.turn) { i.opsTurn = s.turn; i.opsCount = 0; }
  i.opsCount = (i.opsCount ?? 0) + 1;
  const ok = rand(s) < opChance(p, t, op, plan ? prepOf(s, plan) : 0);
  const caught = rand(s) < caughtChance(t, op, ok, style);
  const got: SpyFinding = {};
  if (ok) apply(s, p, t, op, got, STYLE[style].k);
  (i.ops ??= []).push({ turn: s.turn, op, target: t.id, ok, caught, ...(style !== 'normal' && { style }), ...(Object.keys(got).length ? { got } : {}) });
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

/** Begin to prepare an operation: it is paid for now and can be carried out from next turn on. */
export function prepareOp(s: GameState, pid: string, nation: string, op: SpyOp, style: SpyStyle = 'normal') {
  check(s.phase === 'econ_purchase', 'Operations are ordered in the purchasing step');
  check(nation !== pid, 'Choose another nation');
  const p = getPlayer(s, pid), t = getPlayer(s, nation);
  check(t.alive && !t.isIndependent, 'That nation is gone');
  const block = opBlock(s, p, t, op, 'prepare');
  check(!block, block ?? '');
  check(STYLES.includes(style), 'Unknown way');
  pay(p, { dev: OPS[op].dev }, OPS[op].name.toLowerCase());
  const i = intelOf(p), taken = (i.plans ?? []).map((x) => x.id);
  let n = 1;
  while (taken.includes('s' + n)) n++;
  (i.plans ??= []).push({ id: 's' + n, op, target: nation, since: s.turn, style: hasStyle(op) ? style : 'normal' });
}
export function runOp(s: GameState, pid: string, id: string) {
  const i = intelOf(getPlayer(s, pid)), x = i.plans?.find((y) => y.id === id);
  check(x, 'That operation is no longer being prepared');
  check(s.turn > x!.since, 'It is ready from next turn on');
  spyOp(s, pid, x!.target, x!.op, x!.style, x);
  i.plans = i.plans!.filter((y) => y.id !== id);
}
export function dropOp(s: GameState, pid: string, id: string) {
  const i = intelOf(getPlayer(s, pid));
  check(i.plans?.some((y) => y.id === id), 'That operation is no longer being prepared');
  i.plans = i.plans!.filter((y) => y.id !== id);
}
export function setGuard(s: GameState, pid: string, place: GuardPlace) {
  check(s.phase === 'econ_purchase', 'Only in the purchasing step of the economy phase');
  check(GUARDS.includes(place), 'Unknown place');
  intelOf(getPlayer(s, pid)).guard = { place, turn: s.turn };
}
export const HINT = (cyber: number) => 0.2 + 0.15 * cyber;
export const PLACE_NAME: Record<GuardPlace, string> = { labs: 'laboratories and launch pad', industry: 'mines, wells and power grid', banks: 'banks', state: 'government and army' };
/** At the start of a turn: whatever is being prepared may leave signs, or be uncovered altogether. */
export function spyTurn(s: GameState) {
  for (const p of s.players) {
    const i = p.intel;
    if (!i?.plans?.length) continue;
    i.plans = i.plans.filter((x) => {
      const t = s.players.find((y) => y.id === x.target);
      if (!p.alive || !t?.alive) return false;
      const cyber = t.intel?.cyber ?? 0, place = PLACE[x.op]!;
      if (rand(s) < 0.02 + 0.02 * cyber + (guarded(t, x.op) ? 0.1 : 0)) {
        if (!OPS[x.op].cyber) i.nets[t.id] = Math.max(0, (i.nets[t.id] ?? 0) - 1);
        adjustRelation(s, p.id, t.id, -10, 'spy');
        (i.ops ??= []).push({ turn: s.turn, op: x.op, target: t.id, ok: false, caught: true, foiled: true });
        (intelOf(t).ops ??= []).push({ turn: s.turn, op: x.op, target: t.id, ok: false, caught: true, by: p.id, foiled: true });
        systemChat(s, `🕵 ${t.name} uncovered our operation while it was being prepared (${OPS[x.op].name.toLowerCase()}).`, [p.id]);
        systemChat(s, `🕵 We uncovered an operation of ${p.name} before it began (${OPS[x.op].name.toLowerCase()}).`, [t.id]);
        return false;
      }
      if (rand(s) < HINT(cyber)) {
        const ti = intelOf(t);
        if (!ti.hints?.some((h) => h.turn === s.turn && h.place === place)) {
          (ti.hints ??= []).push({ turn: s.turn, place });
          ti.hints = ti.hints.slice(-6);
          systemChat(s, `🕵 Somebody has an eye on our ${PLACE_NAME[place]}.`, [t.id]);
        }
      }
      return true;
    });
  }
}

function apply(s: GameState, p: Player, t: Player, op: SpyOp, got: SpyFinding, k = 1) {
  const i = intelOf(p);
  switch (op) {
    case 'network': i.nets[t.id] = Math.min(3, (i.nets[t.id] ?? 0) + 1); break;
    case 'watch': {
      (i.watch ??= {})[t.id] = s.turn + (k < 1 ? 0 : k > 1 ? 2 : 1);
      // the report stays on file after the agents stop watching
      const where = new Map<number, number>();
      got.units = {};
      for (const u of Object.values(s.units)) if (u.owner === t.id) { got.units[u.type] = (got.units[u.type] ?? 0) + 1; where.set(u.tile, (where.get(u.tile) ?? 0) + 1); }
      got.where = [...where].sort((a, b) => b[1] - a[1]).slice(0, 5);
      break;
    }
    case 'steal_tech': {
      // quiet hands take what lies around, bold ones the best there is
      const list = stealable(p, t).sort((a, b) => TECH_BY_ID[a].cost.dev! - TECH_BY_ID[b].cost.dev!);
      const id = k < 1 ? list[0] : k > 1 ? list[list.length - 1] : list[Math.floor(rand(s) * list.length)];
      learn(p, id);
      got.tech = id;
      news(s, { kind: 'tech_theft', a: t.id, tone: -1, tag: id });
      break;
    }
    case 'hinder': {
      const at = (t.projects ?? []).filter((x) => x.started >= 0);
      for (const x of at) x.started = Math.min(s.turn, x.started + (k < 1 ? 1 : k > 1 ? 3 : 2));
      intelOf(t).sabotaged = s.turn + 1;
      intelOf(t).sabCut = k < 1 ? 0.15 : k > 1 ? 0.35 : 0.25;
      got.k = k;
      got.n = at.length;
      log(s, `💥 Broken instruments and lost data set back the laboratories and rockets of ${t.name}.`);
      break;
    }
    case 'sabotage': {
      const tiles = s.tiles.map((ts, k) => ({ ts, k })).filter(({ ts }) => (ts.cities[t.id] ?? 0) > 0 && (ts.sources.oil + ts.sources.iron) > 0);
      if (k < 1) { t.pendingDevLoss += 2; break; }        // small faults that look like wear
      const hit = tiles[Math.floor(rand(s) * tiles.length)];
      if (hit) { const src = hit.ts.sources.oil > 0 ? 'oil' : 'iron'; const n = k > 1 ? Math.min(2, hit.ts.sources[src]) : 1; hit.ts.sources[src] -= n; got.n = n; got.tile = hit.k; got.src = src; news(s, { kind: 'sabotage', a: t.id, tone: -1, tile: hit.k, tag: src }); log(s, `💥 An explosion wrecked ${src === 'oil' ? 'an oil well' : 'a mine'} in ${TILES[hit.k].name}.`); }
      else t.pendingDevLoss += 2;
      break;
    }
    case 'meddle': { const q = societyOf(t); got.n = (q.nextElection - s.turn <= 2 ? 20 : 10) * k; q.approval = Math.max(0, q.approval - got.n); break; }
    case 'cyber_bank': {
      const f = finOf(t);
      if (s.markets?.[t.id]) s.markets[t.id] = Math.round(s.markets[t.id] * (1 - 0.08 * k) * 10) / 10;
      f.currency = Math.round(f.currency * (1 - 0.03 * k) * 10) / 10;
      f.delinq = (f.delinq ?? 0.6) + k;
      got.k = k;
      break;
    }
    case 'cyber_grid': intelOf(t).gridDown = 0.15 * k; got.k = k; break;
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
