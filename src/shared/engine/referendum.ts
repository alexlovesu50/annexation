// Peaceful annexation: a territory next to yours may vote to join you. Whether people say yes depends on
// how close you are, how warmly your peoples regard each other, your cultural pull, how much better off
// they would be, and how unsettled their own country is. Independent territories decide for themselves;
// another nation's territory votes only if its government allows the referendum.
import { TILES, isLand } from '../map';
import { rand } from '../rng';
import type { GameState, Player, Referendum } from '../types';
import { news } from './helpers';
import { capitalLocation, check, contested, getPlayer, log, newId, pay, systemChat } from './helpers';
import { finOf, stabilityOf, steady } from './finance';
import { adjustRelation, influenceOf, relationOf } from './worldrules';

export const REFERENDUM_COST = { dev: 10 };
export const REFERENDUM_CULTURE = 15;
export const REFERENDUM_COOLDOWN = 8;

export interface Factor { key: 'base' | 'border' | 'relations' | 'culture' | 'economy' | 'food' | 'unrest' | 'independent'; icon: string; label: string; v: number }

const cities = (s: GameState, pid: string) => s.tiles.reduce((a, t) => a + (t.cities[pid] ?? 0), 0);
const prosperity = (s: GameState, p: Player) => (finOf(p).gdp ?? 0) / Math.max(1, cities(s, p.id));

/** The biggest owner of cities in the territory (the government that would lose it). */
export function referendumOwner(s: GameState, tile: number): string | null {
  let best: string | null = null, n = 0;
  for (const [o, c] of Object.entries(s.tiles[tile].cities)) if (c > n) { n = c; best = o; }
  return best;
}

/** Why a referendum here is not possible for `by` (null when it is). */
export function referendumBlock(s: GameState, by: string, tile: number): string | null {
  if (!TILES[tile] || !isLand(tile)) return 'Pick a land territory';
  const owner = referendumOwner(s, tile);
  if (!owner) return 'Nobody lives there yet';
  if (owner === by) return 'Already yours';
  if (!TILES[tile].neighbors.some((n) => (s.tiles[n].cities[by] ?? 0) > 0)) return 'Only a territory bordering your cities can vote to join you';
  const o = getPlayer(s, owner);
  if (!o.isIndependent && o.capitalTile === tile) return 'A capital does not vote itself away';
  if (contested(s, tile) || s.battles.some((b) => b.tile === tile && b.stage !== 'done')) return 'Not while it is fought over';
  if (relationOf(s, by, owner) <= -20) return `Feelings between your peoples run too bad (${relationOf(s, by, owner)})`;
  if ((s.referendumCooldown?.[tile] ?? -99) > s.turn) return `They voted recently; the next vote can come in turn ${s.referendumCooldown![tile]}`;
  if ((s.referendums ?? []).some((r) => r.tile === tile)) return 'A referendum is already under way there';
  return null;
}

/** Expected share of yes votes, and what drives it. */
export function referendumOdds(s: GameState, by: string, tile: number): { yes: number; factors: Factor[] } {
  const me = getPlayer(s, by), owner = getPlayer(s, referendumOwner(s, tile) ?? by);
  const nb = TILES[tile].neighbors.filter(isLand);
  const border = nb.filter((n) => (s.tiles[n].cities[by] ?? 0) > 0).length / Math.max(1, nb.length);
  const infA = influenceOf(me), infB = influenceOf(owner);
  const pA = prosperity(s, me), pB = prosperity(s, owner);
  const hungryThem = owner.hunger ? 1 : 0, hungryMe = me.hunger ? 1 : 0;
  const f: Factor[] = [
    { key: 'base', icon: '🗳', label: 'Most people prefer things as they are', v: -0.08 },
    { key: 'border', icon: '🗺', label: 'Close ties across the border', v: 0.15 * border },
    { key: 'relations', icon: '🤝', label: 'How your peoples feel about each other', v: 0.2 * (relationOf(s, by, owner.id) / 100) },
    { key: 'culture', icon: '🎭', label: 'Your cultural pull', v: 0.22 * ((infA - infB) / (infA + infB + 20)) },
    { key: 'economy', icon: '💰', label: 'Better off with you', v: 0.22 * ((pA - pB) / Math.max(1, pA, pB)) },
    { key: 'food', icon: '🌾', label: 'Food on the table', v: 0.08 * (hungryThem - hungryMe) },
    { key: 'unrest', icon: '🔥', label: 'Unrest at home', v: owner.isIndependent ? 0 : 0.25 * ((60 - stabilityOf(owner)) / 100) },
    { key: 'independent', icon: '🏳', label: 'A small state looking for a home', v: owner.isIndependent ? 0.08 : 0 },
  ];
  const yes = Math.max(0.05, Math.min(0.95, 0.5 + f.reduce((a, x) => a + x.v, 0)));
  return { yes, factors: f.filter((x) => Math.abs(x.v) >= 0.005) };
}

/** Call a referendum (purchase phase). An independent territory votes next turn; a nation must first allow it. */
export function callReferendum(s: GameState, by: string, tile: number) {
  check(s.phase === 'econ_purchase', 'Referendums are called in the purchase phase');
  const p = getPlayer(s, by);
  const why = referendumBlock(s, by, tile);
  check(!why, why ?? '');
  check((p.culture ?? 0) >= REFERENDUM_CULTURE, `A campaign needs ${REFERENDUM_CULTURE} culture (you have ${Math.floor(p.culture ?? 0)})`);
  check(!(s.referendums ?? []).some((r) => r.by === by && r.turn === s.turn), 'One referendum a turn');
  pay(p, REFERENDUM_COST, 'a referendum campaign');
  p.culture = (p.culture ?? 0) - REFERENDUM_CULTURE;
  const owner = getPlayer(s, referendumOwner(s, tile)!);
  const r: Referendum = { id: newId(s, 'ref'), tile, by, owner: owner.id, turn: s.turn, status: owner.isIndependent ? 'campaign' : 'asked' };
  (s.referendums ??= []).push(r);
  if (owner.isIndependent) log(s, `🗳 ${p.name} called a referendum in ${TILES[tile].name}: will it join ${p.name}? The vote is next turn.`);
  else {
    log(s, `🗳 ${p.name} asks ${owner.name} to let ${TILES[tile].name} vote on joining ${p.name}.`);
    systemChat(s, `🗳 ${p.name} asks you to allow a referendum in ${TILES[tile].name}.`, [owner.id]);
  }
}

/** The government of the territory allows or refuses the vote. */
export function answerReferendum(s: GameState, pid: string, id: string, allow: boolean) {
  const r = (s.referendums ?? []).find((x) => x.id === id);
  check(r && r.owner === pid && r.status === 'asked', 'No such request');
  const p = getPlayer(s, pid), by = getPlayer(s, r!.by);
  if (allow) {
    r!.status = 'campaign';
    log(s, `🗳 ${p.name} allows a referendum in ${TILES[r!.tile].name}. The vote is at the start of next turn.`);
    adjustRelation(s, pid, r!.by, 3, 'referendum');
  } else {
    s.referendums = s.referendums!.filter((x) => x.id !== id);
    (s.referendumCooldown ??= {})[r!.tile] = s.turn + 4;
    adjustRelation(s, pid, r!.by, -5, 'referendum');
    log(s, `🗳 ${p.name} refused to let ${TILES[r!.tile].name} vote on joining ${by.name}.`);
  }
}

/** Votes are counted at the start of the economic phase. Unanswered requests lapse. */
export function referendumTurn(s: GameState) {
  const list = s.referendums ?? [];
  s.referendums = [];
  for (const r of list) {
    if (r.turn >= s.turn) { s.referendums.push(r); continue; }          // called this turn: wait
    if (r.status === 'asked') { (s.referendumCooldown ??= {})[r.tile] = s.turn + 2; log(s, `🗳 The request for a referendum in ${TILES[r.tile].name} lapsed unanswered.`); continue; }
    const by = s.players.find((x) => x.id === r.by), owner = s.players.find((x) => x.id === r.owner);
    if (!by?.alive || !owner || referendumOwner(s, r.tile) !== r.owner || contested(s, r.tile)) continue;
    const { yes } = referendumOdds(s, r.by, r.tile);
    const result = Math.max(0.02, Math.min(0.98, yes + (rand(s) - 0.5) * 0.12));
    const pctStr = `${Math.round(result * 100)}%`;
    (s.referendumCooldown ??= {})[r.tile] = s.turn + REFERENDUM_COOLDOWN;
    if (result < 0.5) {
      log(s, `🗳 ${TILES[r.tile].name} voted to stay with ${owner.name}: ${pctStr} yes.`);
      systemChat(s, `🗳 ${TILES[r.tile].name} voted NO to joining ${by.name} (${pctStr} yes).`);
      if (!owner.isIndependent) adjustRelation(s, r.by, r.owner, -3, 'referendum');
      continue;
    }
    transferTerritory(s, r.tile, r.owner, r.by);
    steady(by, 3, 'referendum');
    if (!owner.isIndependent) { adjustRelation(s, r.by, r.owner, -10, 'referendum'); steady(owner, -4, 'referendum'); }
    news(s, { kind: 'referendum', a: r.by, b: r.owner, tile: r.tile, n: Math.round(result * 100), tone: 1 });
    log(s, `🗳 ${TILES[r.tile].name} voted to join ${by.name}: ${pctStr} yes. Its cities are now ${by.name}'s.`);
    systemChat(s, `🗳 ${TILES[r.tile].name} voted YES (${pctStr}) and joined ${by.name} peacefully.`);
  }
}

/** Hand a territory over peacefully: cities, works and facilities; the old government's troops withdraw home
 *  (an independent's troops join the new government). */
export function transferTerritory(s: GameState, tile: number, from: string, to: string) {
  const ts = s.tiles[tile];
  const move = (rec: Record<string, number> | undefined) => { if (!rec?.[from]) return; rec[to] = (rec[to] ?? 0) + rec[from]; delete rec[from]; };
  move(ts.cities); move(ts.bunkers); move(ts.airbases); move(ts.cultural);
  for (const r of ts.radars ?? []) if (r.owner === from) r.owner = to;
  const old = getPlayer(s, from);
  const home = old.isIndependent ? null : capitalLocation(s, old);
  for (const u of Object.values(s.units)) {
    if (u.owner !== from || u.tile !== tile || u.carriedBy) continue;
    if (old.isIndependent) u.owner = to;
    else if (home !== null && home !== tile) { u.tile = home; u.moveUsed = 0; }
    else delete s.units[u.id];
  }
  if (old.isIndependent && old.indepHome === tile) {
    old.allegiance ??= {}; old.allegiance[to] = 'allied';
    old.capitalTile = null; old.alive = false;
    log(s, `${old.name} has joined ${getPlayer(s, to).name}.`);
  }
}
