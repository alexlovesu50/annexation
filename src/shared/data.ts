import type { Domain, GameSettings, StarterKit, UnitType } from './types';

export interface UnitSpec {
  name: string;
  domain: Domain;
  cost: { dev: number; grain: number; iron: number; oil: number };
  move: number;
  tactical: string;
  /** Money paid every turn to keep the unit: soldiers are cheap to keep, heavy ships and aircraft dear. */
  upkeep: number;
}

// Manual 6.4.0, Table 3 (PO = grain, ST = steel/iron, OI = oil)
export const UNITS: Record<UnitType, UnitSpec> = {
  infantry:   { name: 'Infantry',          domain: 'land', cost: { dev: 1,  grain: 1, iron: 0, oil: 0 }, move: 1, upkeep: 0.5, tactical: 'Move 1 straight, attack 1 diagonal. Supported jump.' },
  mech:       { name: 'Mechanized Inf.',   domain: 'land', cost: { dev: 6,  grain: 1, iron: 1, oil: 0 }, move: 2, upkeep: 1, tactical: 'Move & attack diagonally (bishop).' },
  general:    { name: 'General',           domain: 'land', cost: { dev: 12, grain: 4, iron: 0, oil: 0 }, move: 3, upkeep: 2, tactical: 'Moves like a queen, attacks like a king. May move two units within 2 squares.' },
  tank:       { name: 'Tank',              domain: 'land', cost: { dev: 4,  grain: 0, iron: 3, oil: 1 }, move: 2, upkeep: 1.5, tactical: 'Rook. Armored vs infantry. Tank blitz.' },
  artillery:  { name: 'Artillery',         domain: 'land', cost: { dev: 2,  grain: 1, iron: 2, oil: 0 }, move: 1, upkeep: 0.8, tactical: 'Knight. Ranged attack (may stay in place).' },
  cruiser:    { name: 'Cruiser',           domain: 'sea',  cost: { dev: 10, grain: 1, iron: 6, oil: 2 }, move: 2, upkeep: 3, tactical: 'Rook. Gives armor to diagonal neighbours.' },
  destroyer:  { name: 'Destroyer',         domain: 'sea',  cost: { dev: 6,  grain: 1, iron: 4, oil: 1 }, move: 2, upkeep: 1.5, tactical: 'Bishop, plus move 1 straight.' },
  battleship: { name: 'Battleship',        domain: 'sea',  cost: { dev: 16, grain: 2, iron: 10, oil: 3 }, move: 2, upkeep: 4.5, tactical: 'Knight. Armored.' },
  carrier:    { name: 'Aircraft Carrier',  domain: 'sea',  cost: { dev: 18, grain: 3, iron: 8, oil: 4 }, move: 2, upkeep: 5, tactical: 'King move, no attack. Carries 4 aircraft.' },
  submarine:  { name: 'Submarine',         domain: 'sea',  cost: { dev: 8,  grain: 0, iron: 3, oil: 3 }, move: 2, upkeep: 2, tactical: 'Blitz up to 2 straight. Armor piercing.' },
  transport:  { name: 'Transport',         domain: 'sea',  cost: { dev: 3,  grain: 1, iron: 2, oil: 0 }, move: 2, upkeep: 0.8, tactical: 'Does not fight. Carries 4 land units.' },
  fighter:    { name: 'Fighter',           domain: 'air',  cost: { dev: 10, grain: 1, iron: 2, oil: 7 }, move: 4, upkeep: 2.5, tactical: 'Queen. Flyby attack. Carries 1 infantry.' },
  sam:        { name: 'SAM Battery',       domain: 'land', cost: { dev: 6,  grain: 0, iron: 2, oil: 1 }, move: 1, upkeep: 1.2, tactical: 'King move. Fires on aircraft within 2 squares without moving. Cannot attack ground units.' },
  aaa:        { name: 'Anti-Air Gun',      domain: 'land', cost: { dev: 3,  grain: 1, iron: 1, oil: 0 }, move: 1, upkeep: 0.6, tactical: 'King move. Shoots down adjacent aircraft. Cannot attack ground units.' },
  bomber:     { name: 'Bomber',            domain: 'air',  cost: { dev: 5,  grain: 0, iron: 0, oil: 3 }, move: 6, upkeep: 3, tactical: 'Move 1 straight; hits every enemy in 3x3. Carries 1 land unit.' },
};

export const UNIT_ORDER: UnitType[] = [
  'infantry', 'mech', 'tank', 'artillery', 'general', 'aaa', 'sam',
  'destroyer', 'cruiser', 'battleship', 'carrier', 'submarine', 'transport',
  'fighter', 'bomber',
];

export const UNIT_ABBR: Record<UnitType, string> = {
  infantry: 'INF', mech: 'MEC', general: 'GEN', tank: 'TNK', artillery: 'ART',
  cruiser: 'CRU', destroyer: 'DES', battleship: 'BAT', carrier: 'CV', submarine: 'SUB', transport: 'TRN',
  fighter: 'FTR', bomber: 'BMB', sam: 'SAM', aaa: 'AAA',
};

export const UNIT_GLYPH: Record<UnitType, string> = {
  infantry: '♟', mech: '♝', general: '♛', tank: '♜', artillery: '♞',
  cruiser: '⛴', destroyer: '⚓', battleship: '🛳', carrier: '🛫', submarine: '◒', transport: '⛵',
  fighter: '✈', bomber: '✇', sam: '⇡', aaa: '⁂',
};

/** Every second city in a territory makes the next ones dearer: land gets scarce. */
export function cityCost(existing: number) {
  const tier = Math.floor(existing / 2);
  return { dev: 4 * (tier + 1), grain: 2 * (tier + 1), iron: 2 + tier, oil: 2 + tier };
}

/** Infrastructure (transport, water, power): three levels a territory, each making room for more cities. */
export const INFRA_COSTS = [{ dev: 12, grain: 0, iron: 4, oil: 1 }, { dev: 20, grain: 0, iron: 6, oil: 2 }, { dev: 30, grain: 0, iron: 9, oil: 4 }] as const;
export const INFRA_MAX = INFRA_COSTS.length;
/** Cities one level adds: a wasteland takes one, any other land two. */
export const infraRoom = (desolate: boolean) => (desolate ? 1 : 2);
/** The infrastructure `n` cities need on land that naturally holds `cap`: a nation's first cities come with it. */
export const infraFor = (n: number, cap: number, desolate: boolean) => Math.min(INFRA_MAX, Math.max(0, Math.ceil((n - cap) / infraRoom(desolate))));

/** Output of one resource source: 2 normally, 3/4 in territories rich in that resource. */
export function sourceYield(deposit: string | undefined, richness: number | undefined, key: string) {
  return deposit === key ? 1 + (richness ?? 1) : 2;
}

/** Natural yield: land rich in a resource gives its richness (1-3) per turn to a nation with a city there, no source needed. */
export function depositYield(deposit: string | undefined, richness: number | undefined, key: string) {
  return deposit === key ? (richness ?? 1) : 0;
}

/** Everything one tile produces of a resource for a city owner: natural yield plus its sources. */
export function tileYield(deposit: string | undefined, richness: number | undefined, sources: number, key: string) {
  return depositYield(deposit, richness, key) + sources * sourceYield(deposit, richness, key);
}

/** Wells and mines: land rich in a resource takes as many as its richness (★). */
export function maxWells(deposit: string | undefined, richness: number | undefined, key: string) {
  return deposit === key ? (richness ?? 1) : 0;
}
/** Price of the n-th well/mine on a tile (n = 1, 2, 3): each one is deeper and dearer. */
export function wellCost(n: number) {
  return { dev: 6 + 4 * (n - 1), grain: 0, iron: 2 + (n - 1), oil: 0 };
}

export const SIZE_LABEL = { S: 'Small', M: 'Medium', L: 'Large', XL: 'Huge' } as const;

export const ENRICHMENT_COST = { dev: 20, grain: 0, iron: 10, oil: 0 };
/** Combat supplies: what each unit that fought this turn (battle, raid, interception) uses up.
 *  Charged at the end of the turn; anything missing is paid in money (2 per unit of resource), or owed with next upkeep. */
export const WAR_COST: Record<UnitType, { grain?: number; iron?: number; oil?: number }> = {
  infantry: { grain: 1 }, general: { grain: 1 }, mech: { grain: 1, oil: 1 }, tank: { oil: 1, iron: 1 }, artillery: { iron: 2 },
  sam: { iron: 1 }, aaa: { iron: 1 }, fighter: { oil: 2 }, bomber: { oil: 2, iron: 1 },
  destroyer: { oil: 1, iron: 1 }, cruiser: { oil: 1, iron: 1 }, battleship: { oil: 2, iron: 2 }, carrier: { oil: 2 }, submarine: { oil: 1, iron: 1 }, transport: { oil: 1 },
};
export const WAR_SHORT_DEV = 2;
export const BUNKER_COST = { dev: 20, grain: 4, iron: 4, oil: 4 };
/** A nuclear warhead, on top of the missile that carries it. */
export const WARHEAD_COST = { dev: 8, uranium: 6 };
/** Around ground zero (0), its neighbours (1) and theirs (2): turns of radiation, of rebuilding after it, and of EMP. */
export const BLAST = [{ hot: 8, rebuild: 6, emp: 3 }, { hot: 4, rebuild: 4, emp: 2 }, { hot: 0, rebuild: 0, emp: 1 }];
/** What using a nuclear weapon costs in relations: with nations hit, and with everyone else. */
export const NUKE_USE_ANGER = { hit: 40, others: 15 };
/** Nuclear tests that must succeed before a warhead fits a missile. History's first devices were far too big for one:
 *  it took most nations about four tests to reach a missile warhead, and more to shrink it for a long-range missile. */
export const WARHEAD_TESTS = { SRBM: 3, MRBM: 3, IRBM: 4, ICBM: 5 } as const;
export const NUKE_TEST_COST = { dev: 8, uranium: 2 };
/** What every other nation's opinion of a testing nation drops by, each test. */
export const NUKE_TEST_ANGER = 5;
export const ENRICH_TECH_COSTS = [
  { dev: 60, iron: 35, oil: 5 },
  { dev: 50, iron: 25, oil: 4 },
  { dev: 40, iron: 15, oil: 3 },
];
export const NUKE_UPKEEP = 4;

// ---------- Air defense (realism v2 §2) ----------
export const AIRBASE_COST = { dev: 8, grain: 0, iron: 3, oil: 1 };
export const RADAR_COST = { dev: 6, grain: 0, iron: 2, oil: 1 };
export const MAX_AIRBASES = 3;
export const MAX_RADARS = 2;            // per owner per tile
export const AIRBASE_SORTIES = 4;       // interceptor sorties per airbase per turn
export const SAM_SALVOS = 4;
export const TECH_TRACKS = ['radar', 'sam', 'avionics', 'ecm', 'stealth'] as const;
export const TECH_LABEL: Record<(typeof TECH_TRACKS)[number], string> = { radar: 'Radar', sam: 'SAM', avionics: 'Avionics', ecm: 'ECM (jamming)', stealth: 'Stealth' };
export const TECH_MAX: Record<(typeof TECH_TRACKS)[number], number> = { radar: 5, sam: 3, avionics: 3, ecm: 3, stealth: 2 };
// ---- space (§8) ----
// within reach of one good turn; a nation can also save up for them
export const SPACE_TECH_COST = { dev: 18, iron: 5, oil: 2 };
export const SAT_COST = { geo: { dev: 18, iron: 4, oil: 2 }, meo: { dev: 15, iron: 4, oil: 2 }, leo: { dev: 12, iron: 3, oil: 1 } } as const;
export const LAUNCH_PAD_COST = { dev: 14, iron: 5, oil: 1 };
/** A test flight to each orbit: a full rocket, flown to learn. */
export const TEST_LAUNCH_COST = { leo: { dev: 8, iron: 2, oil: 2 }, meo: { dev: 11, iron: 3, oil: 3 }, geo: { dev: 14, iron: 4, oil: 4 } } as const;
/** Successful test flights needed to master an orbit. */
export const TESTS_TO_MASTER = { leo: 1, meo: 2, geo: 2 } as const;
export const ASAT_COST = { dev: 8, iron: 2, oil: 1 };
export const ASAT_RANGE = 6;       // hexes from the launch territory to the satellite's ground point
export const ASAT_PK = 0.7;
export const MAX_SATELLITES = 4;   // per nation

export const TECH_COSTS = [
  { dev: 12, grain: 0, iron: 4, oil: 2 },
  { dev: 20, grain: 0, iron: 6, oil: 4 },
  { dev: 32, grain: 0, iron: 8, oil: 6 },
  { dev: 40, grain: 0, iron: 10, oil: 8 },   // radar 4: over-the-horizon class
  { dev: 48, grain: 0, iron: 12, oil: 10 },  // radar 5: 1000 km early warning
];
/** Radar tiers 4-5 are long-range early-warning sets (up to 1000 km); low flights still hide under the horizon. */
export const RADAR_RANGE_KM = [0, 250, 400, 550, 750, 1000];
export const RADAR_ARC = [0, 120, 180, 360, 360, 360];
export const RADAR_PD = [0, 0.55, 0.7, 0.85, 0.88, 0.9];
export const SAM_PK = [0, 0.35, 0.5, 0.65];
/** The battery each SAM tier stands for: all of a nation's batteries are refitted when it researches the next. */
export const SAM_NAME = ['', 'Patriot PAC-2', 'Patriot PAC-3', 'THAAD'];
/** Chance of one salvo to stop a ballistic missile, by tier. THAAD also needs Hit-to-Kill against an ICBM. */
export const SAM_VS_MISSILE: Record<'SRBM' | 'MRBM' | 'IRBM' | 'ICBM', number[]> = {
  SRBM: [0, 0.25, 0.5, 0.55], MRBM: [0, 0.15, 0.4, 0.5], IRBM: [0, 0, 0.15, 0.4], ICBM: [0, 0, 0, 0.2],
};
/** How many territories away a battery protects from missiles. */
export const SAM_SHIELD = [0, 1, 1, 2];
export const ECM_CUT = [0, 0.08, 0.15, 0.22];
export const STEALTH_CUT = [0, 0.35, 0.55];
export const INTERCEPT_RANGE_KM = (avionics: number) => 550 + 150 * avionics;
/** The farthest a unit can go in one turn (a quarter of a year), oil boosts included: foot soldiers march,
 *  wheels and tracks drive, ships steam and aircraft fly — oil buys speed only up to what the vehicle can do. */
export const MOVE_CAP: Record<UnitType, number> = {
  infantry: 3, artillery: 3, sam: 3, aaa: 3, general: 5, mech: 5, tank: 4,
  transport: 5, submarine: 5, battleship: 5, cruiser: 6, carrier: 6, destroyer: 7,
  fighter: 8, bomber: 12,
};
export const MAX_CITIES = 6;
export const MAX_BUNKERS = 3;
export const BUNKER_CAPACITY = 4;
export const TRANSPORT_CAPACITY = 4;
export const CARRIER_CAPACITY = 4;
/** A nuclear ICBM is steered twice, this far each time: together anywhere on Earth. */
export const ICBM_STEP = 9;
export const MAX_TACTICAL_PIECES = 32;

export const STARTER_KITS: StarterKit[] = [
  {
    name: 'Large (fast start)',
    units: { infantry: 10, tank: 2, mech: 2, artillery: 2, bomber: 1, fighter: 1, destroyer: 3, cruiser: 1, submarine: 4, carrier: 1, battleship: 1 },
    tier3: 8, tier2: 12, tier1: 20,
    res: { oil: 30, grain: 30, iron: 30, dev: 80 },
  },
  {
    name: 'Early war',
    units: { infantry: 18, tank: 6, mech: 6, artillery: 6, bomber: 3, fighter: 8, destroyer: 6, cruiser: 4, submarine: 4, carrier: 2, battleship: 3 },
    tier3: 16, tier2: 24, tier1: 40,
    res: { oil: 30, grain: 30, iron: 30, dev: 80 },
  },
  {
    name: 'Economy',
    units: {},
    tier3: 16, tier2: 24, tier1: 40,
    res: { oil: 50, grain: 50, iron: 50, dev: 100 },
  },
];

/** Ready-made ways to begin, so nobody has to fill in a form before a first game. The first one is what a new room has. */
export const SCENARIOS: { id: 'standard' | 'young' | 'eve' | 'builders' | 'crowded'; settings: GameSettings }[] = [
  { id: 'standard', settings: { kit: STARTER_KITS[0], resourcesPerType: 7, independents: 0, negotiationSeconds: 300 } },
  { id: 'young', settings: { kit: {
    name: 'Young nations',
    units: { infantry: 6, tank: 1, artillery: 1, fighter: 1, destroyer: 2, submarine: 1 },
    tier3: 4, tier2: 6, tier1: 10,
    res: { oil: 30, grain: 30, iron: 30, dev: 80 },
  }, resourcesPerType: 7, independents: 0, negotiationSeconds: 300 } },
  { id: 'eve', settings: { kit: STARTER_KITS[1], resourcesPerType: 7, independents: 0, negotiationSeconds: 300 } },
  { id: 'builders', settings: { kit: STARTER_KITS[2], resourcesPerType: 7, independents: 0, negotiationSeconds: 300 } },
  { id: 'crowded', settings: { kit: STARTER_KITS[0], resourcesPerType: 7, independents: 8, negotiationSeconds: 300 } },
];
/** The scenario these settings are, or null once the host has changed a number. */
export function scenarioOf(s: GameSettings) {
  const key = (g: GameSettings) => JSON.stringify([UNIT_ORDER.map((u) => g.kit.units[u] ?? 0), g.kit.tier3, g.kit.tier2, g.kit.tier1,
    g.kit.res.dev, g.kit.res.grain, g.kit.res.iron, g.kit.res.oil, g.resourcesPerType, g.independents, g.negotiationSeconds]);
  const now = key(s);
  return SCENARIOS.find((x) => key(x.settings) === now)?.id ?? null;
}

/** The first slot used to be #e4572e, too close to the orange at the end. */
export const OLD_RED = '#e4572e';
export const PLAYER_COLORS = ['#dc2626', '#3b82f6', '#22c55e', '#eab308', '#a855f7', '#ec4899', '#14b8a6', '#f97316'];
export const INDEPENDENT_COLOR = '#9ca3af';

export const INDEPENDENT_PACKAGE: Partial<Record<UnitType, number>> = {
  infantry: 4, tank: 2, artillery: 2, mech: 2, general: 1,
};

/** Split tier counts into city stacks (one stack per tile), biggest first. */
export function kitStacks(kit: StarterKit): number[] {
  let t3 = kit.tier3, t2 = kit.tier2, t1 = kit.tier1;
  const stacks: number[] = [];
  while (t3 >= 2 && t2 >= 2 && t1 >= 2) { stacks.push(6); t3 -= 2; t2 -= 2; t1 -= 2; }
  if (t3 === 1 && t2 >= 2 && t1 >= 2) { stacks.push(5); t3 -= 1; t2 -= 2; t1 -= 2; }
  while (t2 >= 2 && t1 >= 2) { stacks.push(4); t2 -= 2; t1 -= 2; }
  if (t2 === 1 && t1 >= 2) { stacks.push(3); t2 -= 1; t1 -= 2; }
  while (t1 >= 2) { stacks.push(2); t1 -= 2; }
  if (t1 === 1) stacks.push(1);
  return stacks;
}
