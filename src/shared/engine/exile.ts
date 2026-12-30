// A nation that has lost its capital is not finished. Its leader chooses: a temporary capital in what is left of the
// country, at once but shaken, or a government abroad that gathers strength first. Abroad it has no army to move and no
// treasury to spend, only backing: goodwill, contacts and people at home who have not given up. Backing buys unrest in
// the occupied homeland, a campaign against the occupier, intelligence for the host, and at last the way home.
// It lasts while at least two other nations still play: with one left the war is over.
import { TILES, isLand } from '../map';
import type { Exile, ExileOp, GameState, Player } from '../types';
import { finOf, stabilityOf, steady } from './finance';
import { activeHumans, addUnit, capitalLocation, check, cityOwners, getPlayer, log, money, news, ownCities, priceOf, systemChat, unitsAt } from './helpers';
import { placeNew } from './deploy';
import { pickHost } from './fall';
import { transferTerritory } from './referendum';
import { electionEvery, societyOf } from './society';
import { adjustRelation, alliesOf, allied, relationOf } from './worldrules';

export const BACKING_MAX = 12;
export const EXILE_COST = { resist: 2, voice: 2, intel: 1 } as const;
/** Turns abroad before a government may come home. */
export const EXILE_MIN = 3;
export const returnCost = (e: Exile) => Math.min(BACKING_MAX, 6 + 3 * (e.returns ?? 0));
/** Unrest at which a territory rises; soldiers of the occupier in it make it harder. */
export const unrestNeed = (s: GameState, tile: number, by: string) => Math.min(5, 3 + (garrison(s, tile, by) ? 1 : 0) + (garrison(s, tile, by) > 3 ? 1 : 0));
const LANDFORCE = new Set(['infantry', 'mech', 'tank', 'artillery', 'aaa', 'sam', 'general']);
const garrison = (s: GameState, tile: number, by: string) => unitsAt(s, tile).filter((u) => u.owner !== by && !u.carriedBy && LANDFORCE.has(u.type) && !allied(s, by, u.owner)).length;

/** Who holds a territory of the homeland: the nation with the most cities there besides the exiles themselves. */
export function occupierOf(s: GameState, tile: number, pid: string): Player | null {
  const o = cityOwners(s, tile).filter((x) => x !== pid).sort((a, b) => (s.tiles[tile].cities[b] ?? 0) - (s.tiles[tile].cities[a] ?? 0))[0];
  return s.players.find((p) => p.id === o) ?? null;
}
/** Where the government could stand again: two cities of its own and no foreign soldiers. */
export const footholds = (s: GameState, p: Player) => s.tiles.map((_, t) => t).filter((t) => isLand(t) && ownCities(s, t, p.id) >= 2 && !garrison(s, t, p.id));

/** Where a temporary capital could stand: any city left without foreign soldiers. */
export const refuges = (s: GameState, p: Player) => s.tiles.map((_, t) => t).filter((t) => isLand(t) && ownCities(s, t, p.id) >= 1 && !garrison(s, t, p.id)).sort((a, b) => ownCities(s, b, p.id) - ownCities(s, a, p.id));
/** What a hurried move of the capital costs. */
export const INTERIM = { stability: 15, approval: 10 };

/** Backing that comes in each turn, and from where. */
export function backing(s: GameState, p: Player) {
  const e = p.exile!, host = e.host, r = host ? relationOf(s, p.id, host) : -100;
  const held = s.tiles.reduce((n, _, t) => n + ownCities(s, t, p.id), 0);
  return { base: 2, host: (r >= 20 ? 1 : 0) + (host && alliesOf(s, p.id).includes(host) ? 1 : 0), land: Math.min(2, Math.ceil(held / 4)) };
}

/** Once a turn: backing comes in, hosts that fell are replaced, unrest cools a little where nobody feeds it. */
export function exileTurn(s: GameState) {
  for (const p of activeHumans(s)) p.peak = Math.max(p.peak ?? 0, s.tiles.reduce((n, _, t) => n + ownCities(s, t, p.id), 0));
  for (const p of s.players) {
    const e = p.exile;
    if (!e) continue;
    if (!s.players.find((x) => x.id === e.host)?.alive) pickHost(s, p);
    if (e.fresh && (s.turn > e.since + 1 || !refuges(s, p).length)) e.fresh = undefined;   // the moment has passed
    const b = backing(s, p);
    e.power = Math.min(BACKING_MAX, e.power + b.base + b.host + b.land);
    for (const t of Object.keys(e.unrest)) if (!occupierOf(s, +t, p.id)) delete e.unrest[+t];
    e.done = undefined;
  }
}

/** What keeps an exiled government from doing something now, or null. */
export function exileBlock(s: GameState, p: Player, op: ExileOp, tile?: number, nation?: string): string | null {
  const e = p.exile;
  if (!e || p.alive) return 'You are not in exile';
  if (op === 'watch') return null;
  if (op === 'host') {
    const h = s.players.find((x) => x.id === nation);
    return !h?.alive || h.isIndependent || h.id === p.id || h.id === e.by ? 'That nation will not take you in' : relationOf(s, p.id, h.id) < -20 && !allied(s, p.id, h.id) ? 'Relations with them are too poor' : null;
  }
  if (s.phase !== 'econ_purchase') return 'Only in the Buy step';
  if (op === 'abroad') return null;
  if (op === 'interim') return !e.fresh ? 'The government has already left the country' : tile === undefined || !refuges(s, p).includes(tile) ? 'Needs a city of yours without foreign soldiers' : null;
  if (op === 'home') {
    if (s.turn < e.since + EXILE_MIN) return `Too soon: from turn ${e.since + EXILE_MIN}`;
    if (tile === undefined || !footholds(s, p).includes(tile)) return 'Needs two of your cities and no foreign soldiers there';
    return e.power < returnCost(e) ? 'Not enough backing' : null;
  }
  if (e.done?.includes(op) && op !== 'resist') return 'Already done this turn';
  if (op === 'intel' && !e.host) return 'You have no host nation';
  if (op === 'voice' && !target(s, p, nation)) return 'Pick another nation';
  if (op === 'resist') {
    if (tile === undefined || !e.home.includes(tile) || !occupierOf(s, tile, p.id)) return 'Not an occupied part of your homeland';
    if (e.done?.includes(`resist:${tile}`)) return 'Already done this turn';
  }
  return e.power < EXILE_COST[op] ? 'Not enough backing' : null;
}
const target = (s: GameState, p: Player, nation?: string) => s.players.find((x) => x.id === (nation ?? p.exile?.by) && x.alive && !x.isIndependent && x.id !== p.id);

export function exileAct(s: GameState, pid: string, op: ExileOp, tile?: number, nation?: string) {
  const p = getPlayer(s, pid), no = exileBlock(s, p, op, tile, nation);
  check(!no, no ?? '');
  const e = p.exile!;
  if (op === 'watch') { e.quiet = e.quiet ? undefined : true; return; }
  if (op === 'host') { e.host = nation; log(s, `${p.name}'s government in exile moved to ${getPlayer(s, nation!).name}.`); return; }
  if (op === 'interim') return interim(s, p, tile!);
  e.fresh = undefined;
  if (op === 'abroad') return;
  if (op === 'home') return comeHome(s, p, tile!);
  e.power -= EXILE_COST[op];
  (e.done ??= []).push(op === 'resist' ? `resist:${tile}` : op);
  if (op === 'resist') return resist(s, p, tile!);
  if (op === 'intel') {
    e.intel = s.turn;
    adjustRelation(s, pid, e.host!, 6, 'exile');
    log(s, `${p.name}'s people at home report what they see to ${getPlayer(s, e.host!).name}.`);
    systemChat(s, `📡 ${p.name}'s exiles showed you what stands in their homeland this turn.`, [e.host!]);
    return;
  }
  // a campaign abroad
  const o = target(s, p, nation)!;
  for (const x of activeHumans(s)) if (x.id !== o.id) { adjustRelation(s, x.id, o.id, -4, 'exile'); adjustRelation(s, x.id, pid, 2, 'exile'); }
  steady(o, -2, 'exile');
  societyOf(o).weariness = Math.min(100, societyOf(o).weariness + 4);
  news(s, { kind: 'exile_voice', a: pid, b: o.id, tone: 0 });
  systemChat(s, `📣 ${p.name}'s exiles accuse ${o.name} before the world.`);
}

function resist(s: GameState, p: Player, tile: number) {
  const e = p.exile!, o = occupierOf(s, tile, p.id)!, where = TILES[tile].name, n = (e.unrest[tile] ?? 0) + 1;
  if (n < unrestNeed(s, tile, p.id)) {
    e.unrest[tile] = n;
    if (!o.isIndependent) o.pendingDevLoss += 1;
    log(s, `Strikes and sabotage in ${where}: ${p.name}'s people resist ${o.name}.`);
    if (!o.isIndependent) systemChat(s, `✊ Sabotage in ${where}: the people of ${p.name} resist you. Soldiers there make a rising harder.`, [o.id]);
    return;
  }
  delete e.unrest[tile];
  const ts = s.tiles[tile], held = ts.cities[o.id] ?? 0;
  if (garrison(s, tile, p.id)) {
    // soldiers put it down, at a price
    if (!o.isIndependent) { o.pendingDevLoss += Math.min(6, held); steady(o, -4, 'exile'); adjustRelation(s, o.id, p.id, -5, 'exile'); }
    news(s, { kind: 'uprising', a: p.id, b: o.id, tile, tone: -1, tag: 'crushed' });
    log(s, `${where} rose for ${p.name}; the garrison of ${o.name} put it down.`);
    systemChat(s, `✊ ${where} rose for ${p.name}. Soldiers put the rising down.`);
    return;
  }
  const free = Math.max(Math.min(2, held), Math.ceil(held / 2));
  ts.cities[o.id] = held - free; if (!ts.cities[o.id]) delete ts.cities[o.id];
  ts.cities[p.id] = (ts.cities[p.id] ?? 0) + free;
  for (let i = 0; i < 2; i++) placeNew(s, addUnit(s, 'infantry', p.id, tile));
  if (!o.isIndependent) steady(o, -3, 'exile');
  news(s, { kind: 'uprising', a: p.id, b: o.id, tile, tone: 1, n: free });
  log(s, `${where} rose against ${o.name}: ${free} ${free === 1 ? 'city' : 'cities'} fly the flag of ${p.name} again.`);
  systemChat(s, `✊ ${where} rose against ${o.name} and flies the flag of ${p.name} again.`);
}

/** On its feet again, in the middle of a Buy step. */
function seat(p: Player, tile: number) {
  p.alive = true; p.capitalTile = tile; p.capitalGeneral = null; p.exile = undefined; p.peak = undefined;
  p.upkeepPaid = true; p.ready = false; p.pendingDevLoss = 0; p.doneMoving = false;
}
function interim(s: GameState, p: Player, tile: number) {
  const by = p.exile!.by, q = societyOf(p);
  seat(p, tile);
  steady(p, -INTERIM.stability, 'exile'); q.approval = Math.max(0, q.approval - INTERIM.approval);
  if (s.markets) s.markets[p.id] = Math.max(35, s.markets[p.id] ?? 0);
  news(s, { kind: 'interim', a: p.id, b: by, tile, tone: 1 });
  log(s, `${p.name} fights on: ${TILES[tile].name} is its temporary capital.`);
  systemChat(s, `🏳 ${p.name} fights on from a temporary capital in ${TILES[tile].name}.`, null, tile);
}

function comeHome(s: GameState, p: Player, tile: number) {
  const e = p.exile!, where = TILES[tile].name, f = finOf(p), q = societyOf(p);
  seat(p, tile); p.returns = (e.returns ?? 0) + 1; p.warDebt = undefined;
  const men = unitsAt(s, tile, p.id).filter((u) => u.type === 'infantry').length;
  for (let i = men; i < 4; i++) placeNew(s, addUnit(s, 'infantry', p.id, tile));
  p.res.dev = Math.max(p.res.dev, money(12 * priceOf(p)));
  p.res.grain = Math.max(p.res.grain, 14); p.res.iron = Math.max(p.res.iron, 8); p.res.oil = Math.max(p.res.oil, 8);
  f.bonds = [];   // the debts were the old state's
  p.stability = Math.max(60, stabilityOf(p));
  q.approval = Math.max(65, q.approval); q.weariness = Math.min(20, q.weariness); q.nextElection = s.turn + electionEvery(s);
  if (s.markets) s.markets[p.id] = Math.max(60, s.markets[p.id] ?? 0);
  for (const o of activeHumans(s)) if (o.id !== p.id && o.id !== e.by) adjustRelation(s, p.id, o.id, 6, 'exile');
  news(s, { kind: 'exile_home', a: p.id, b: e.by, tile, tone: 2, n: s.turn - e.since });
  log(s, `${p.name}'s government has come home: ${where} is its new capital.`);
  systemChat(s, `🏳 ${p.name} is back: its government has come home to ${where}.`, null, tile);
}

/** What keeps a nation from giving a territory back to an exiled government, or null. */
export function liberateBlock(s: GameState, p: Player, tile: number, to: string): string | null {
  const x = s.players.find((y) => y.id === to);
  if (s.phase !== 'econ_purchase') return 'Only in the Buy step';
  if (!x?.exile || x.alive || !x.exile.home.includes(tile)) return 'Not part of their homeland';
  if (p.capitalTile === tile || capitalLocation(s, p) === tile) return 'Your capital stands there';
  if (!ownCities(s, tile, p.id) || cityOwners(s, tile).some((o) => o !== p.id && o !== to)) return 'The territory must be yours';
  return null;
}
/** A nation gives a territory back to the exiles it once belonged to. The world remembers it kindly. */
export function liberate(s: GameState, pid: string, tile: number, to: string) {
  const p = getPlayer(s, pid), no = liberateBlock(s, p, tile, to);
  check(!no, no ?? '');
  const x = getPlayer(s, to), n = ownCities(s, tile, pid);
  transferTerritory(s, tile, pid, to);
  x.exile!.power = Math.min(BACKING_MAX, x.exile!.power + 4);
  delete x.exile!.unrest[tile];
  adjustRelation(s, pid, to, 35, 'exile');
  for (const o of activeHumans(s)) if (o.id !== pid && o.id !== x.exile!.by) adjustRelation(s, pid, o.id, 4, 'exile');
  steady(p, 3, 'exile'); p.culture = (p.culture ?? 0) + 3;
  news(s, { kind: 'liberated', a: pid, b: to, tile, tone: 2, n });
  log(s, `${p.name} gave ${TILES[tile].name} back to the government in exile of ${x.name}.`);
  systemChat(s, `🤝 ${p.name} gave ${TILES[tile].name} back to the exiled government of ${x.name}.`);
}

/** Does the Buy step wait for this government in exile? People who only watch, or have left, hold nobody up. */
export const exileDeciding = (p: Player) => !!p.exile && !p.alive && (p.isBot || p.connected) && !p.exile.quiet;
