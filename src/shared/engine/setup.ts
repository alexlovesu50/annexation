import { INDEPENDENT_COLOR, INDEPENDENT_PACKAGE, PLAYER_COLORS, SCENARIOS, UNITS, infraFor, kitStacks } from '../data';
import { TILES, hexDistance, isLand, isSea } from '../map';
import { pick, rand, randInt, shuffle } from '../rng';
import type { Action, BotStyle, GameSettings, GameState, Player, StarterKit, TileState, UnitType } from '../types';
import { DEFAULT_BOT_STYLE, isBotStyle } from '../bot/styles';
import { activeHumans, addUnit, check, fail, getPlayer, humans, log, ownCities, systemChat, totalCities } from './helpers';
import { sanctioned } from './worldrules';
import { chat, proposeTrade } from './diplomacy';
import { OUT_TURNS } from './society';

export function emptyTile(): TileState {
  return { cities: {}, sources: { grain: 0, iron: 0, oil: 0 }, enrichment: 0, bunkers: {}, placedThisTurn: 0, razedThisTurn: {} };
}

export function createGame(id: string, hostId: string, hostName: string, seed = Date.now()): GameState {
  const settings: GameSettings = { ...structuredClone(SCENARIOS[0].settings), outTurns: OUT_TURNS };
  const s: GameState = {
    id, version: 0, phase: 'lobby', turn: 0, settings, hostId,
    players: [], tiles: TILES.map(() => emptyTile()), units: {}, nukes: {}, nextId: 1, rngState: seed | 0,
    cityPlacementOrder: [], cityPlacementCursor: 0, stacksToPlace: {}, unitPool: {}, lastCityPlacer: null,
    firstMover: null, moveCursor: null, movesThisTurn: 0, passesInRow: 0,
    battles: [], raids: [], icbm: null, enrichTechBuyers: [], permissions: {}, trades: [],
    negotiation: null, negotiationsThisTurn: 0, chat: [], log: [], winner: null, winReason: null,
  };
  addPlayer(s, hostId, hostName);
  return s;
}

export function newPlayer(id: string, name: string, seat: number, color: string): Player {
  return {
    id, name, color, seat, res: { dev: 0, grain: 0, iron: 0, oil: 0, uranium: 0 },
    capitalTile: null, capitalGeneral: null, capitalMovedThisTurn: false, alive: true, hasEnrichTech: false, warhead: { tests: 0, ok: 0 }, alarmed: {},
    ready: false, connected: true, isIndependent: false, pendingDevLoss: 0, upkeepPaid: false,
  };
}

export function addPlayer(s: GameState, id: string, name: string) {
  check(s.phase === 'lobby', 'Game already started');
  check(humans(s).length < 8, 'Room is full (8 players)');
  const used = new Set(s.players.map((p) => p.color));
  const color = PLAYER_COLORS.find((c) => !used.has(c)) ?? '#ffffff';
  s.players.push(newPlayer(id, name.slice(0, 20) || 'Player', s.players.length, color));
  systemChat(s, `${name} joined.`);
}

/** A person may take any colour no other person has, also in the middle of a game; an AI that has it swaps. */
export function setColor(s: GameState, pid: string, color: string) {
  const p = s.players.find((x) => x.id === pid);
  check(p && !p.isIndependent && PLAYER_COLORS.includes(color), 'Unknown color');
  const other = s.players.find((x) => x.color === color && x !== p);
  check(!other || other.isBot, 'Someone else has that color');
  if (p.color === color) return;
  if (other) other.color = p.color;
  p.color = color;
  // the others find out in the newspaper's list of events why the map looks different
  if (s.phase !== 'lobby') log(s, other ? `${p.name} and ${other.name} swapped their colors on the map.` : `${p.name} has a new color on the map.`);
}

const BOT_NAMES = ['AI Atlas', 'AI Boreas', 'AI Ceres', 'AI Draco', 'AI Eos', 'AI Fornax', 'AI Gaia', 'AI Hydra'];

export function addBot(s: GameState, pid: string, style?: BotStyle) {
  check(pid === s.hostId, 'Only the host can add AI players');
  check(s.phase === 'lobby', 'Game already started');
  check(style === undefined || isBotStyle(style), 'Unknown AI personality');
  let n = 1;
  while (s.players.some((p) => p.id === `ai${n}`)) n++;
  const used = new Set(s.players.map((p) => p.name));
  const name = BOT_NAMES.find((x) => !used.has(x)) ?? `AI ${n}`;
  addPlayer(s, `ai${n}`, name);
  const p = s.players[s.players.length - 1];
  p.isBot = true;
  p.botStyle = style ?? DEFAULT_BOT_STYLE;
}

export function setBotStyle(s: GameState, pid: string, id: string, style: BotStyle) {
  check(pid === s.hostId, 'Only the host can change AI personalities');
  check(s.phase === 'lobby', 'Game already started');
  check(isBotStyle(style), 'Unknown AI personality');
  const p = s.players.find((x) => x.id === id);
  check(p?.isBot, 'Not an AI player');
  p.botStyle = style;
}

/** AI bookkeeping: stores its memory and optionally speaks or offers a trade in the same step. */
export function setBotMemory(s: GameState, pid: string, a: Extract<Action, { t: 'botMemory' }>) {
  const p = getPlayer(s, pid);
  check(p.isBot || p.ousted, 'Only AI players keep a memory');
  check(a.memory && typeof a.memory === 'object', 'Bad memory');
  p.botMemory = a.memory;
  if (a.say) chat(s, pid, a.say, a.sayTo?.length ? a.sayTo : null);
  // a deal the AI talked itself into is dropped quietly if sanctions now forbid it
  if (a.trade && !sanctioned(s, pid) && !sanctioned(s, a.trade.to)) proposeTrade(s, pid, a.trade.to, a.trade.give, a.trade.take);
}

export function removeBot(s: GameState, pid: string, id: string) {
  check(pid === s.hostId, 'Only the host can remove AI players');
  check(s.phase === 'lobby', 'Game already started');
  const p = s.players.find((x) => x.id === id);
  check(p?.isBot, 'Not an AI player');
  s.players = s.players.filter((x) => x.id !== id);
  s.players.forEach((x, i) => { x.seat = i; });
  systemChat(s, `${p.name} left.`);
}

/** The host sends a person out of the lobby. (The server also takes back their seat token.) */
export function removePerson(s: GameState, pid: string, id: unknown) {
  check(pid === s.hostId, 'Only the host can remove players');
  check(s.phase === 'lobby', 'Game already started');
  const p = s.players.find((x) => x.id === id);
  check(p && !p.isBot && p.id !== s.hostId, 'Not a player you can remove');
  s.players = s.players.filter((x) => x !== p);
  s.players.forEach((x, i) => { x.seat = i; });
  systemChat(s, `${p.name} was removed by the host.`);
}

/** A starter kit as the host sent it, with every number made whole and kept within what the map can carry. */
function cleanKit(k: StarterKit): StarterKit {
  check(k && typeof k === 'object' && k.res && typeof k.res === 'object' && k.units && typeof k.units === 'object', 'Bad starter kit');
  const n = (v: unknown, max: number) => Math.max(0, Math.min(max, Math.floor(Number(v)) || 0));
  const units: StarterKit['units'] = {};
  for (const u of Object.keys(UNITS) as UnitType[]) if (n(k.units[u], 200)) units[u] = n(k.units[u], 200);
  return { name: String(k.name ?? 'Custom').slice(0, 40), units, tier3: n(k.tier3, 300), tier2: n(k.tier2, 300), tier1: n(k.tier1, 300),
    res: { grain: n(k.res.grain, 9999), iron: n(k.res.iron, 9999), oil: n(k.res.oil, 9999), dev: n(k.res.dev, 9999) } };
}

export function updateSettings(s: GameState, pid: string, patch: Partial<GameSettings>) {
  check(pid === s.hostId, 'Only the host can change settings');
  check(s.phase === 'lobby', 'Settings are locked');
  check(patch && typeof patch === 'object', 'Bad settings');
  if (patch.kit) s.settings.kit = cleanKit(patch.kit);
  if (patch.resourcesPerType !== undefined) s.settings.resourcesPerType = Math.max(1, Math.min(20, patch.resourcesPerType | 0));
  if (patch.independents !== undefined) s.settings.independents = Math.max(0, Math.min(12, patch.independents | 0));
  if (patch.negotiationSeconds !== undefined) s.settings.negotiationSeconds = Math.max(30, Math.min(900, patch.negotiationSeconds | 0));
  if (patch.outTurns !== undefined) s.settings.outTurns = Math.max(0, Math.min(6, patch.outTurns | 0));
}

export function startGame(s: GameState, pid: string) {
  check(pid === s.hostId, 'Only the host can start');
  check(s.phase === 'lobby', 'Already started');
  check(humans(s).length >= 2, 'Need at least 2 players');
  const stacks = kitStacks(s.settings.kit);
  check(stacks.length > 0, 'The starter kit needs at least one city');
  const any = TILES.filter((t) => t.kind === 'land').length;
  check(stacks.length * humans(s).length + s.settings.independents <= any, 'Starter kit needs more territories than the map has. Pick a smaller kit.');
  for (const p of humans(s)) {
    p.res = { dev: 0, grain: s.settings.kit.res.grain, iron: s.settings.kit.res.iron, oil: s.settings.kit.res.oil, uranium: 0 };
    s.stacksToPlace[p.id] = [...stacks];
    s.unitPool[p.id] = { ...s.settings.kit.units };
  }
  distributeResources(s);
  s.phase = 'setup_resources';
  for (const p of s.players) p.ready = false;
  log(s, 'Game started. Host: confirm the strategic resource layout.');
}

/** Balanced random distribution: each resource goes to territories whose deposit matches it
 *  (richer ones are more likely), spread far apart. */
export function distributeResources(s: GameState) {
  for (const t of s.tiles) t.sources = { grain: 0, iron: 0, oil: 0 };
  const land = TILES.filter((t) => isLand(t.id)).map((t) => t.id);
  const used = new Set<number>();
  for (const key of ['grain', 'iron', 'oil'] as const) {
    const placed: number[] = [];
    // weighted shuffle: matching deposit first, richness raises the odds
    const weight = (t: number) => (TILES[t].deposit === key ? (TILES[t].richness ?? 1) * 2 : 0.15);
    const candidates = land.map((t) => [t, Math.pow(rand(s) + 1e-9, 1 / weight(t))] as const)
      .sort((a, b) => b[1] - a[1]).map(([t]) => t);
    for (const t of candidates) {
      if (placed.length >= s.settings.resourcesPerType) break;
      if (used.has(t)) continue;
      if (placed.some((p) => hexDistance(p, t, 4) < 4)) continue;
      placed.push(t);
      used.add(t);
      s.tiles[t].sources[key] = 1;
    }
    // relax spacing if map too crowded
    for (const t of candidates) {
      if (placed.length >= s.settings.resourcesPerType) break;
      if (used.has(t)) continue;
      placed.push(t); used.add(t); s.tiles[t].sources[key] = 1;
    }
  }
}

export function rerollResources(s: GameState, pid: string) {
  check(pid === s.hostId, 'Only the host can re-roll');
  check(s.phase === 'setup_resources', 'Not in resource setup');
  distributeResources(s);
}

export function confirmResources(s: GameState) {
  s.phase = 'setup_capitals';
  for (const p of s.players) p.ready = false;
  log(s, 'Place your capital: click a free land tile for your largest city stack.');
}

/** A nation's first cities go on any free land; where they are more than the land holds, the infrastructure comes with them. */
function settle(s: GameState, pid: string, tile: number) {
  check(TILES[tile] && isLand(tile) && totalCities(s, tile) === 0, 'Pick a free territory on land');
  const size = s.stacksToPlace[pid].shift()!, t = TILES[tile], lv = infraFor(size, t.cap, t.desolate);
  s.tiles[tile].cities[pid] = size;
  if (lv) s.tiles[tile].infra = lv;
}

export function placeCapital(s: GameState, pid: string, tile: number) {
  check(s.phase === 'setup_capitals', 'Not capital placement');
  const p = getPlayer(s, pid);
  check(p.capitalTile === null, 'Capital already placed');
  settle(s, pid, tile);
  p.capitalTile = tile;
  log(s, `${p.name} founded their capital in ${TILES[tile].name}.`);
  if (humans(s).every((h) => h.capitalTile !== null)) {
    const order = shuffle(s, humans(s).map((h) => h.id));
    // clockwise from a random first player
    const first = order[0];
    const hs = humans(s).map((h) => h.id);
    const i = hs.indexOf(first);
    s.cityPlacementOrder = [...hs.slice(i), ...hs.slice(0, i)];
    s.cityPlacementCursor = 0;
    s.phase = 'setup_cities';
    advanceCityCursor(s);
    log(s, `City placement begins with ${getPlayer(s, s.cityPlacementOrder[0]).name}.`);
  }
}

function currentCityPlacer(s: GameState) {
  return s.cityPlacementOrder[s.cityPlacementCursor % s.cityPlacementOrder.length];
}

function advanceCityCursor(s: GameState) {
  for (let k = 0; k < s.cityPlacementOrder.length; k++) {
    const pid = currentCityPlacer(s);
    if (s.stacksToPlace[pid].length > 0) return;
    s.cityPlacementCursor++;
  }
  // everyone done
  finishCityPlacement(s);
}

export function placeCityStack(s: GameState, pid: string, tile: number) {
  check(s.phase === 'setup_cities', 'Not city placement');
  check(currentCityPlacer(s) === pid, 'Not your turn to place cities');
  settle(s, pid, tile);
  s.lastCityPlacer = pid;
  s.cityPlacementCursor++;
  advanceCityCursor(s);
}

function finishCityPlacement(s: GameState) {
  spawnIndependents(s);
  s.phase = 'setup_units';
  for (const p of s.players) p.ready = false;
  log(s, 'Place your starting units in your cities (sea units in adjacent sea tiles).');
  if (activeHumans(s).every((p) => poolEmpty(s, p.id))) beginFirstTurn(s);
}

function poolEmpty(s: GameState, pid: string) {
  return Object.values(s.unitPool[pid] ?? {}).every((n) => !n);
}

export function validUnitPlacement(s: GameState, pid: string, type: UnitType, tile: number) {
  const dom = UNITS[type].domain;
  if (dom === 'sea') return isSea(tile) && TILES[tile].neighbors.some((n) => ownCities(s, n, pid) > 0);
  return ownCities(s, tile, pid) > 0;
}

export function placeUnit(s: GameState, pid: string, type: UnitType, tile: number) {
  check(s.phase === 'setup_units', 'Not unit placement');
  const pool = s.unitPool[pid];
  check((pool[type] ?? 0) > 0, `No ${type} left to place`);
  check(validUnitPlacement(s, pid, type, tile), UNITS[type].domain === 'sea' ? 'Sea units go in a sea tile next to your city' : 'Units go in your city tiles');
  addUnit(s, type, pid, tile);
  pool[type]! -= 1;
  if (activeHumans(s).every((p) => poolEmpty(s, p.id))) beginFirstTurn(s);
}

export function autoPlaceUnits(s: GameState, pid: string) {
  check(s.phase === 'setup_units', 'Not unit placement');
  const pool = s.unitPool[pid];
  const cityTiles = s.tiles.map((t, i) => [i, t.cities[pid] ?? 0] as const).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([i]) => i);
  const seaTiles = TILES.filter((t) => validUnitPlacement(s, pid, 'destroyer', t.id)).map((t) => t.id);
  let k = 0;
  for (const type of Object.keys(pool) as UnitType[]) {
    while ((pool[type] ?? 0) > 0) {
      const list = UNITS[type].domain === 'sea' ? seaTiles : cityTiles;
      if (!list.length) fail(`No legal tile for ${type}`);
      placeUnit(s, pid, type, list[k++ % list.length]);
      if (s.phase !== 'setup_units') return;
    }
  }
}

export function beginFirstTurn(s: GameState) {
  s.turn = 1;
  // first mover = the player who placed cities last
  s.firstMover = s.lastCityPlacer ?? humans(s)[0].id;
  for (const p of humans(s)) p.res.dev = s.settings.kit.res.dev;
  // eslint-disable-next-line @typescript-eslint/no-use-before-define
  startEconomicPhase(s, true);
}

let startEconomicPhase: (s: GameState, first?: boolean) => void = () => {};
export function bindEconomy(fn: (s: GameState, first?: boolean) => void) { startEconomicPhase = fn; }

// ---------- Independent nations ----------
export function spawnIndependents(s: GameState) {
  const n = s.settings.independents;
  if (!n) return;
  const free = shuffle(s, TILES.filter((t) => isLand(t.id) && !t.desolate && totalCities(s, t.id) === 0
    && t.neighbors.every((nb) => totalCities(s, nb) === 0)).map((t) => t.id));
  for (let i = 0; i < n && i < free.length; i++) {
    const tile = free[i];
    const id = `ind${i + 1}`;
    const names = ['Free State', 'Republic', 'Khanate', 'Commonwealth', 'Duchy', 'Sultanate', 'Confederacy', 'Principality', 'Emirate', 'Union', 'League', 'Dominion'];
    const p = newPlayer(id, `${TILES[tile].name.split(' ')[0]} ${names[i % names.length]}`, s.players.length, INDEPENDENT_COLOR);
    p.isIndependent = true;
    p.indepHome = tile;
    p.capitalTile = tile;
    p.allegiance = {};
    p.indepGifts = {};
    for (const h of humans(s)) p.allegiance[h.id] = pick(s, ['hostile', 'neutral', 'allied'] as const);
    s.players.push(p);
    s.tiles[tile].cities[id] = 1 + randInt(s, 4);
    for (const [type, count] of Object.entries(INDEPENDENT_PACKAGE)) for (let k = 0; k < count!; k++) addUnit(s, type as UnitType, id, tile);
    log(s, `An independent nation, ${p.name}, appears in ${TILES[tile].name}.`);
  }
}
