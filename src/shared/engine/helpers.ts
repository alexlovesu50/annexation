import { onPath } from '../paths';
import { UNITS, MOVE_CAP, infraRoom } from '../data';
import { TILES } from '../map';
import type { Domain, GameState, MissileEvent, Player, RaidTarget, Res, ResKey, Unit, UnitType } from '../types';
import { allied } from './worldrules';
import { goIntoExile } from './fall';

export class RuleError extends Error {}
export function fail(msg: string): never { throw new RuleError(msg); }
export function check(cond: unknown, msg: string): asserts cond { if (!cond) fail(msg); }

export function newId(s: GameState, prefix: string) { return `${prefix}${s.nextId++}`; }

export function log(s: GameState, msg: string) {
  s.log.push(`[T${s.turn}] ${msg}`);
  if (s.log.length > 400) s.log.splice(0, s.log.length - 400);
}

export function systemChat(s: GameState, text: string, to: string[] | null = null, tile?: number) {
  const id = (s.chat.at(-1)?.id ?? 0) + 1;
  s.chat.push({ id, from: 'system', to, text, at: Date.now(), turn: s.turn, ...(tile !== undefined && { tile }) });
  if (s.chat.length > 300) s.chat.splice(0, s.chat.length - 300);
}

export function getPlayer(s: GameState, id: string): Player {
  const p = s.players.find((x) => x.id === id);
  if (!p) fail('Unknown player');
  return p;
}
export const humans = (s: GameState) => s.players.filter((p) => !p.isIndependent);
export const activeHumans = (s: GameState) => humans(s).filter((p) => p.alive);
export const nameOf = (s: GameState, id: string) => s.players.find((p) => p.id === id)?.name ?? id;

export const domainOf = (t: UnitType): Domain => UNITS[t].domain;

export function unitsAt(s: GameState, tile: number, owner?: string): Unit[] {
  const out: Unit[] = [];
  for (const u of Object.values(s.units)) if (u.tile === tile && (!owner || u.owner === owner)) out.push(u);
  return out;
}

export function ownCities(s: GameState, tile: number, pid: string) { return s.tiles[tile].cities[pid] ?? 0; }
export function totalCities(s: GameState, tile: number) {
  return Object.values(s.tiles[tile].cities).reduce((a, b) => a + b, 0);
}
/** The most cities a territory holds: its size, and room made by infrastructure. */
export function cityCap(s: GameState, tile: number) {
  const t = TILES[tile];
  return t.kind === 'land' ? t.cap + (s.tiles[tile].infra ?? 0) * infraRoom(t.desolate) : 0;
}
export function cityOwners(s: GameState, tile: number) {
  return Object.entries(s.tiles[tile].cities).filter(([, n]) => n > 0).map(([p]) => p);
}
export function contested(s: GameState, tile: number) { return cityOwners(s, tile).length > 1; }
export function soleCityOwner(s: GameState, tile: number) {
  const o = cityOwners(s, tile);
  return o.length === 1 ? o[0] : null;
}

/** Does `other` treat `pid` as a friend on `tile` (permission or allied independent)? */
export function welcomes(s: GameState, other: string, pid: string, tile: number) {
  if (other === pid) return true;
  const op = s.players.find((p) => p.id === other);
  if (op?.isIndependent) return op.allegiance?.[pid] === 'allied';
  if (allied(s, other, pid)) return true;   // allies share their territory
  return s.permissions[other]?.[pid]?.includes(tile) ?? false;
}

/** Owners present on a tile (units or cities) that are unfriendly to pid. */
export function unfriendlyOwners(s: GameState, tile: number, pid: string, unitsOnly = false) {
  const owners = new Set<string>();
  for (const u of unitsAt(s, tile)) owners.add(u.owner);
  if (!unitsOnly) for (const o of cityOwners(s, tile)) owners.add(o);
  owners.delete(pid);
  return [...owners].filter((o) => !welcomes(s, o, pid, tile));
}

export function isFriendlyTile(s: GameState, tile: number, pid: string) {
  return unfriendlyOwners(s, tile, pid).length === 0;
}

/** A tile where pid has a presence (cities or units) and nobody unfriendly. */
export function isOwnFriendlyTile(s: GameState, tile: number, pid: string) {
  const present = ownCities(s, tile, pid) > 0 || unitsAt(s, tile, pid).length > 0 ||
    Object.keys(s.tiles[tile].cities).some((o) => o !== pid && (s.tiles[tile].cities[o] ?? 0) > 0 && welcomes(s, o, pid, tile)) ||
    unitsAt(s, tile).some((u) => u.owner !== pid && welcomes(s, u.owner, pid, tile));
  return present && isFriendlyTile(s, tile, pid);
}

// ---------- money ----------
/** Money is counted to one decimal. Prices of everything made or kept (money costs, upkeep)
 *  follow the nation's price level, which inflation pushes up every turn. */
export const money = (x: number) => Math.round(x * 10) / 10;
export const priceOf = (p: Pick<Player, 'fin'>) => p.fin?.priceLevel ?? 1;
/** What a nation can buy in one turn at normal prices: a quarter more than its output (money saved up can only be spent so fast). */
export const buyingRoom = (p: Pick<Player, 'fin' | 'path'>) => money(Math.max(20, (p.fin?.gdp ?? 0) * (onPath(p, 'power') ? 2 : 1.25)) * priceOf(p));
/** Orders beyond that outrun the nation's own industry: they are filled from abroad and in haste, dearer the further it goes (up to double). */
export const rushOf = (p: Pick<Player, 'fin' | 'path'>) => 1 + Math.round(Math.max(0, Math.min(1, (p.fin?.spent ?? 0) / buyingRoom(p) - 1)) * 20) / 20;
/** A cost in today's prices: the money part grows with the price level, and with haste. */
export function priced(p: Pick<Player, 'fin' | 'path'>, cost: Partial<Res>): Partial<Res> {
  return cost.dev ? { ...cost, dev: money(cost.dev * priceOf(p) * rushOf(p)) } : cost;
}
export function canPay(p: Player, cost: Partial<Res>) {
  const c = priced(p, cost);
  return (Object.keys(c) as ResKey[]).every((k) => p.res[k] + 1e-9 >= (c[k] ?? 0));
}
/** Pay a real cost (scaled by the price level). */
export function pay(p: Player, cost: Partial<Res>, what: string) {
  payNominal(p, priced(p, cost), what);
  if (cost.dev && p.fin) p.fin.spent = money((p.fin.spent ?? 0) + cost.dev * priceOf(p));
}
/** Pay an amount already in today's money (bonds, gold, shares). */
export function payNominal(p: Player, cost: Partial<Res>, what: string) {
  for (const k of Object.keys(cost) as ResKey[]) {
    if (p.res[k] + 1e-9 < (cost[k] ?? 0)) fail(`Not enough ${k} for ${what} (need ${Math.round(cost[k]! * 10) / 10}, have ${Math.floor(p.res[k] * 10 + 1e-6) / 10})`);
  }
  for (const k of Object.keys(cost) as ResKey[]) p.res[k] = k === 'dev' ? money(p.res[k] - (cost[k] ?? 0)) : p.res[k] - (cost[k] ?? 0);
}

export function totalMove(u: Unit) { return UNITS[u.type].move + u.moveBonus; }
/** Entrenched units spend a point climbing out of their positions (realism v2 §1). */
export const leaveCost = (u: Unit) => (UNITS[u.type].domain === 'land' && u.stance === 'entrenched' && (u.dig ?? 0) > 0 ? 1 : 0);
export function movesLeft(u: Unit) { return Math.max(0, totalMove(u) - u.moveUsed - leaveCost(u)); }
/** The most a unit can still travel this turn if it buys every oil boost it may (see MOVE_CAP). */
export function reachLeft(u: Unit) { return Math.max(0, MOVE_CAP[u.type] - u.moveUsed - leaveCost(u)); }

/** Tile where the player's capital currently sits (fixed or on a general). */
export function capitalLocation(s: GameState, p: Player): number | null {
  if (p.capitalTile !== null) return p.capitalTile;
  if (p.capitalGeneral) return s.units[p.capitalGeneral]?.tile ?? null;
  return null;
}

/** Floating capital limits actions to the general's tile and its neighbours. */
export function withinCapitalReach(s: GameState, p: Player, tile: number) {
  if (p.capitalGeneral === null) return true;
  const g = s.units[p.capitalGeneral];
  if (!g) return false;
  return g.tile === tile || TILES[g.tile].neighbors.includes(tile);
}

export function nextSeat(s: GameState, pid: string, dir: 1 | -1): string {
  const hs = humans(s);
  const i = hs.findIndex((p) => p.id === pid);
  for (let k = 1; k <= hs.length; k++) {
    const p = hs[(i + dir * k + hs.length * k) % hs.length];
    if (p.alive) return p.id;
  }
  return pid;
}

export function cargoOf(s: GameState, carrierId: string) {
  return Object.values(s.units).filter((u) => u.carriedBy === carrierId);
}

export function removeUnit(s: GameState, id: string, why?: string) {
  const u = s.units[id];
  if (!u) return;
  for (const c of cargoOf(s, id)) removeUnit(s, c.id);
  for (const n of Object.values(s.nukes)) if (n.onSub === id) delete s.nukes[n.id];
  delete s.units[id];
  const p = s.players.find((x) => x.id === u.owner);
  if (p && p.capitalGeneral === id) {
    p.capitalGeneral = null;
    killCapital(s, p, why ?? 'its general was killed');
  }
}

/** Notes a launch, so that everybody's map can show it. */
export function flight(s: GameState, e: Omit<MissileEvent, 'id' | 'turn'>): MissileEvent {
  const ev: MissileEvent = { ...e, id: (s.missileSeq = (s.missileSeq ?? 0) + 1), turn: s.turn };
  (s.missileEvents ??= []).push(ev);
  if (s.missileEvents.length > 16) s.missileEvents.splice(0, s.missileEvents.length - 16);
  return ev;
}

export function killCapital(s: GameState, p: Player, why: string, by?: string) {
  const at = p.capitalTile;
  p.capitalTile = null;
  p.capitalGeneral = null;
  if (!p.isIndependent && p.alive) {
    p.alive = false;
    p.capitalTile = at; const abroad = goIntoExile(s, p, by); p.capitalTile = null;
    if (s.negotiation && !s.negotiation.endsAt && s.negotiation.requestedBy === p.id) s.negotiation = null;
    log(s, abroad ? `${p.name}'s capital has fallen (${why}). Its government has escaped.` : `${p.name}'s capital has fallen (${why}). ${p.name} is out of the game.`);
    systemChat(s, `☠ ${p.name}'s capital has fallen — ${why}.`);
    if (abroad) systemChat(s, p.exile?.host ? `🏳 ${p.name}'s government can count on ${getPlayer(s, p.exile.host).name}. It is not over.` : `🏳 ${p.name}'s government has escaped. It is not over.`);
    news(s, { kind: 'fallen', a: p.id, b: by, tone: -2, tile: at ?? undefined });
  }
}

export function addUnit(s: GameState, type: UnitType, owner: string, tile: number): Unit {
  const u: Unit = { id: newId(s, 'u'), type, owner, tile, moveUsed: 0, moveBonus: 0 };
  s.units[u.id] = u;
  return u;
}

/** Fuel each unit burns per turn, in oil (engines, ships, aircraft). Infantry and guns march on food. */
export const FUEL: Record<UnitType, number> = {
  infantry: 0, mech: 0.15, general: 0.1, tank: 0.3, artillery: 0.1, aaa: 0, sam: 0.1,
  destroyer: 0.3, cruiser: 0.5, battleship: 0.8, carrier: 0.8, submarine: 0.25, transport: 0.2, fighter: 0.4, bomber: 0.5,
};
/** The upkeep bill: pay and supplies in money, fuel from the oil stock; fuel you lack is imported at the world price. */
export function upkeepBill(s: GameState, pid: string) {
  let base = 0, fuel = 0;
  for (const u of Object.values(s.units)) if (u.owner === pid) { base += UNITS[u.type].upkeep; fuel += FUEL[u.type]; }
  for (const n of Object.values(s.nukes)) if (n.owner === pid) base += 4;
  const p = s.players.find((x) => x.id === pid);
  const k = p ? priceOf(p) : 1;
  if (onPath(p, 'culture')) base *= 1.2;
  fuel = Math.round(fuel * 10) / 10;
  const oil = Math.min(fuel, Math.max(0, Math.floor((p?.res.oil ?? 0) * 10) / 10));
  const short = Math.round((fuel - oil) * 10) / 10;
  const importDev = money(short * (s.oilPrice ?? 1.2) * k);
  return { pay: money(base * k), fuel, oil, short, importDev, dev: money(base * k + importDev) };
}
/** Money due at upkeep (pay, plus any fuel that has to be imported). */
export function upkeepOf(s: GameState, pid: string) { return upkeepBill(s, pid).dev; }
/** Settles the upkeep bill if the nation can: money and the fuel from its oil. */
export function payUpkeep(s: GameState, p: Player): boolean {
  const b = upkeepBill(s, p.id);
  if (p.res.dev + 1e-9 < b.dev) return false;
  p.res.dev = money(p.res.dev - b.dev);
  p.res.oil = Math.round((p.res.oil - b.oil) * 100) / 100;
  p.upkeepPaid = true;
  return true;
}

export function cityTotal(s: GameState, pid: string) {
  return s.tiles.reduce((a, t) => a + (t.cities[pid] ?? 0), 0);
}

/** What a strategic raid by `pid` could aim at on this tile: the cities themselves, or a facility there. */
export function raidTargetsAt(s: GameState, tile: number, pid: string): RaidTarget[] {
  const ts = s.tiles[tile];
  const victims = unfriendlyOwners(s, tile, pid).filter((o) => (ts.cities[o] ?? 0) > 0);
  if (!victims.length) return [];
  const out: RaidTarget[] = ['dev'];
  if (ts.sources.oil) out.push('oil');
  if (ts.sources.iron) out.push('iron');
  if (ts.sources.grain) out.push('grain');
  if (ts.enrichment) out.push('enrichment');
  if (victims.some((o) => (ts.airbases?.[o] ?? 0) > 0)) out.push('airbase');
  if ((ts.radars ?? []).some((r) => victims.includes(r.owner))) out.push('radar');
  if (victims.some((o) => (ts.bunkers[o] ?? 0) > 0)) out.push('bunker');
  if (victims.some((o) => s.players.find((x) => x.id === o)?.space?.pad === tile)) out.push('pad');
  return out;
}

export const RAID_LABEL: Record<RaidTarget, string> = {
  dev: 'the cities (money)', oil: 'oil wells', iron: 'iron mines', grain: 'farmland', enrichment: 'enrichment centers',
  airbase: 'the airbase', radar: 'the radar', bunker: 'bunkers', pad: 'the launch pad',
};

/** A story for the newspapers (the client writes the headlines, each paper with its own slant). */
export function news(s: GameState, item: Omit<import('../types').NewsItem, 'turn'>) {
  (s.news ??= []).push({ turn: s.turn, ...item });
  if (s.news.length > 300) s.news.splice(0, s.news.length - 300);
}
