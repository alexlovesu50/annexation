import type { Domain, StarterKit, UnitType } from './types';

export interface UnitSpec {
  name: string;
  domain: Domain;
  cost: { dev: number; grain: number; iron: number; oil: number };
  move: number;
  tactical: string;
  upkeep: number;
}

// Manual 6.4.0, Table 3 (PO = grain, ST = steel/iron, OI = oil)
export const UNITS: Record<UnitType, UnitSpec> = {
  infantry:   { name: 'Infantry',          domain: 'land', cost: { dev: 1,  grain: 1, iron: 0, oil: 0 }, move: 1, upkeep: 1, tactical: 'Move 1 straight, attack 1 diagonal. Supported jump.' },
  mech:       { name: 'Mechanized Inf.',   domain: 'land', cost: { dev: 6,  grain: 1, iron: 1, oil: 0 }, move: 2, upkeep: 1, tactical: 'Move & attack diagonally (bishop).' },
  general:    { name: 'General',           domain: 'land', cost: { dev: 12, grain: 4, iron: 0, oil: 0 }, move: 3, upkeep: 1, tactical: 'Moves like a queen, attacks like a king. May move two units within 2 squares.' },
  tank:       { name: 'Tank',              domain: 'land', cost: { dev: 4,  grain: 0, iron: 3, oil: 1 }, move: 2, upkeep: 1, tactical: 'Rook. Armored vs infantry. Tank blitz.' },
  artillery:  { name: 'Artillery',         domain: 'land', cost: { dev: 2,  grain: 1, iron: 2, oil: 0 }, move: 1, upkeep: 1, tactical: 'Knight. Ranged attack (may stay in place).' },
  cruiser:    { name: 'Cruiser',           domain: 'sea',  cost: { dev: 6,  grain: 0, iron: 3, oil: 0 }, move: 2, upkeep: 1, tactical: 'Rook. Gives armor to diagonal neighbours.' },
  destroyer:  { name: 'Destroyer',         domain: 'sea',  cost: { dev: 2,  grain: 1, iron: 2, oil: 0 }, move: 2, upkeep: 1, tactical: 'Bishop, plus move 1 straight.' },
  battleship: { name: 'Battleship',        domain: 'sea',  cost: { dev: 2,  grain: 1, iron: 3, oil: 0 }, move: 2, upkeep: 1, tactical: 'Knight. Armored.' },
  carrier:    { name: 'Aircraft Carrier',  domain: 'sea',  cost: { dev: 5,  grain: 3, iron: 0, oil: 1 }, move: 2, upkeep: 1, tactical: 'King move, no attack. Carries 4 aircraft.' },
  submarine:  { name: 'Submarine',         domain: 'sea',  cost: { dev: 3,  grain: 0, iron: 1, oil: 2 }, move: 2, upkeep: 1, tactical: 'Blitz up to 2 straight. Armor piercing.' },
  transport:  { name: 'Transport',         domain: 'sea',  cost: { dev: 1,  grain: 1, iron: 1, oil: 0 }, move: 2, upkeep: 1, tactical: 'Does not fight. Carries 4 land units.' },
  fighter:    { name: 'Fighter',           domain: 'air',  cost: { dev: 10, grain: 1, iron: 2, oil: 7 }, move: 4, upkeep: 2, tactical: 'Queen. Flyby attack. Carries 1 infantry.' },
  bomber:     { name: 'Bomber',            domain: 'air',  cost: { dev: 5,  grain: 0, iron: 0, oil: 3 }, move: 6, upkeep: 2, tactical: 'Move 1 straight; hits every enemy in 3x3. Carries 1 land unit.' },
};

export const UNIT_ORDER: UnitType[] = [
  'infantry', 'mech', 'tank', 'artillery', 'general',
  'destroyer', 'cruiser', 'battleship', 'carrier', 'submarine', 'transport',
  'fighter', 'bomber',
];

export const UNIT_ABBR: Record<UnitType, string> = {
  infantry: 'INF', mech: 'MEC', general: 'GEN', tank: 'TNK', artillery: 'ART',
  cruiser: 'CRU', destroyer: 'DES', battleship: 'BAT', carrier: 'CV', submarine: 'SUB', transport: 'TRN',
  fighter: 'FTR', bomber: 'BMB',
};

export const UNIT_GLYPH: Record<UnitType, string> = {
  infantry: '♟', mech: '♝', general: '♛', tank: '♜', artillery: '♞',
  cruiser: '⛴', destroyer: '⚓', battleship: '🛳', carrier: '🛫', submarine: '◒', transport: '⛵',
  fighter: '✈', bomber: '✇',
};

export function cityCost(existing: number) {
  if (existing < 2) return { dev: 4, grain: 2, iron: 2, oil: 2 };
  if (existing < 4) return { dev: 8, grain: 4, iron: 3, oil: 3 };
  if (existing < 6) return { dev: 12, grain: 6, iron: 4, oil: 4 };
  return { dev: 16, grain: 8, iron: 5, oil: 5 }; // tier 4: cities 7-8 (huge territories only)
}

/** Output of one resource source: 2 normally, 3/4 in territories rich in that resource. */
export function sourceYield(deposit: string | undefined, richness: number | undefined, key: string) {
  return deposit === key ? 1 + (richness ?? 1) : 2;
}

export const SIZE_LABEL = { S: 'Small', M: 'Medium', L: 'Large', XL: 'Huge' } as const;

export const ENRICHMENT_COST = { dev: 20, grain: 0, iron: 10, oil: 0 };
export const BUNKER_COST = { dev: 20, grain: 4, iron: 4, oil: 4 };
export const NUKE_COST = { dev: 12, uranium: 6 };
export const ENRICH_TECH_COSTS = [
  { dev: 60, iron: 35, oil: 5 },
  { dev: 50, iron: 25, oil: 4 },
  { dev: 40, iron: 15, oil: 3 },
];
export const NUKE_UPKEEP = 4;
export const MAX_CITIES = 6;
export const MAX_BUNKERS = 3;
export const BUNKER_CAPACITY = 4;
export const TRANSPORT_CAPACITY = 4;
export const CARRIER_CAPACITY = 4;
export const MRBM_RANGE = 4;
export const ICBM_STEP = 4;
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

export const PLAYER_COLORS = ['#e4572e', '#3b82f6', '#22c55e', '#eab308', '#a855f7', '#ec4899', '#14b8a6', '#f97316'];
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
