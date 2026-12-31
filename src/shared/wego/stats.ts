// Realism v2 §3.4: unit stats for the WEGO battle (initial values; M7 tunes them from headless runs).
import type { UnitType } from '../types';

export interface Weapon {
  range: number;   // metres
  pen: number;     // penetration (mm RHA-ish)
  soft: number;    // chance a hit on an unarmoured target costs a strength point
  rof: number;     // seconds between effective volleys of the formation
  acc: number;     // base hit chance at point-blank
  atRange?: number; // beyond this, the anti-tank weapon is out of reach and only small arms hit (pen 10)
  far?: number;    // what the lighter weapon penetrates beyond `atRange` (a destroyer's gun; 10 if not said)
}

export interface WStat {
  speed: [number, number, number];   // km/h on road / open / forest
  armour: [number, number, number];  // front / side / rear (rear also counts as top)
  weapon?: Weapon;
  indirect?: { range: number; pen: number };
  spot: number;                      // metres against a size-1 target in the open
  size: number;
  foot?: boolean;                    // infantry: towns and woods slow it less
  aura?: number;                     // general: morale radius in metres
  aa?: { range: number; pk: number };
  naval?: boolean;                   // a ship: moves on water only, cannot dig in
  berth?: number;                    // a ship: metres it keeps from land, half its length as it is drawn
  sub?: boolean;                     // submarine: hard to see except for anti-submarine ships, safe from shellfire
  asw?: boolean;                     // anti-submarine: can find and attack submarines
}

export const WSTAT: Partial<Record<UnitType, WStat>> = {
  infantry:  { speed: [5, 4, 3],    armour: [0, 0, 0],      weapon: { range: 500, pen: 40, soft: 0.9, rof: 60, acc: 0.45, atRange: 300 }, spot: 1200, size: 0.5, foot: true },
  mech:      { speed: [60, 40, 15], armour: [30, 15, 10],   weapon: { range: 1500, pen: 45, soft: 0.8, rof: 60, acc: 0.4 }, spot: 2000, size: 0.8 },
  tank:      { speed: [55, 35, 12], armour: [120, 50, 25],  weapon: { range: 2500, pen: 140, soft: 0.8, rof: 60, acc: 0.45 }, spot: 2500, size: 1 },
  artillery: { speed: [40, 25, 8],  armour: [10, 5, 5],     indirect: { range: 15000, pen: 60 }, spot: 600, size: 0.9 },
  general:   { speed: [60, 40, 15], armour: [15, 10, 5],    spot: 2500, size: 0.6, aura: 1500 },
  sam:       { speed: [50, 30, 10], armour: [10, 5, 5],     spot: 1000, size: 0.9, aa: { range: 8000, pk: 0.45 } },
  aaa:       { speed: [50, 30, 10], armour: [20, 10, 5],    weapon: { range: 1500, pen: 25, soft: 0.8, rof: 60, acc: 0.4 }, spot: 1800, size: 0.8, aa: { range: 3000, pk: 0.25 } },
  // ships: speeds in km/h (all three the same, water only), ranges scaled to the 12 km field
  battleship: { speed: [28, 28, 28], armour: [160, 130, 110], weapon: { range: 9000, pen: 220, soft: 0.9, rof: 120, acc: 0.35 }, indirect: { range: 20000, pen: 120 }, spot: 9000, size: 1.5, naval: true, berth: 360, aa: { range: 3000, pk: 0.12 } },
  cruiser:    { speed: [34, 34, 34], armour: [90, 70, 60],    weapon: { range: 7000, pen: 120, soft: 0.9, rof: 120, acc: 0.22 }, spot: 9000, size: 1.2, naval: true, berth: 260, asw: true, aa: { range: 5000, pk: 0.2 } },
  destroyer:  { speed: [38, 38, 38], armour: [25, 20, 15],    weapon: { range: 5000, pen: 160, soft: 0.9, rof: 150, acc: 0.22, atRange: 2000, far: 20 }, spot: 7000, size: 0.9, naval: true, berth: 200, asw: true, aa: { range: 3000, pk: 0.12 } },
  submarine:  { speed: [18, 18, 18], armour: [10, 10, 10],    weapon: { range: 3000, pen: 260, soft: 0.9, rof: 180, acc: 0.32 }, spot: 4000, size: 0.6, naval: true, berth: 170, sub: true },
  carrier:    { speed: [30, 30, 30], armour: [70, 55, 45],    spot: 10000, size: 1.6, naval: true, berth: 460, aa: { range: 4000, pk: 0.15 } },
  transport:  { speed: [22, 22, 22], armour: [5, 5, 5],       spot: 5000, size: 1.3, naval: true, berth: 290 },
};

// ---------- what ships carry beside their guns (naval.ts) ----------
/** Rounds in a ship's magazine, for the whole battle: anti-ship missiles, cruise missiles against land, SM-2 or SM-6, mines. */
export interface Magazine { asm?: number; cruise?: number; sam?: number; mine?: number }
/** `sam`: it can shoot at missiles that pass; `aegis`: it can use SM-2 and SM-6; `ciws`: chance of its fast guns against each of two missiles. */
export const ARMS: Partial<Record<UnitType, { mag: Magazine; sam?: boolean; aegis?: boolean; ciws?: number }>> = {
  battleship: { mag: { asm: 6, cruise: 4 }, ciws: 0.45 },
  cruiser:    { mag: { asm: 6, cruise: 4, sam: 12 }, sam: true, aegis: true, ciws: 0.3 },
  destroyer:  { mag: { asm: 4, cruise: 2, sam: 8, mine: 1 }, sam: true, aegis: true, ciws: 0.25 },
  submarine:  { mag: { asm: 2, cruise: 2, mine: 2 } },
  carrier:    { mag: {}, sam: true, ciws: 0.35 },
  transport:  { mag: {}, ciws: 0.1 },
};
/** Anti-ship missile: two go out at a time, `rest` seconds apart, unless the whole magazine is
 *  ordered out at once: that swamps the defence, but aimed in haste each hits less often (`rush`). */
export const ASM = { range: 11000, volley: 2, rest: 900, hit: 0.55, rush: 0.38, pen: 130, soft: 0.9 } as const;
/** Cruise missile against land: strikes a point, and follows its target there while somebody sees it. */
export const CRUISE = { volley: 2, hit: 0.8, pen: 90, soft: 0.9, r: 130 } as const;
/** A minefield is laid up to `reach` metres away; `risk` for each step a moving enemy ship spends in it. */
export const MINE = { reach: 2500, r: 400, n: 3, risk: 0.1, pen: 160 } as const;
/** Research of the owner: 0 the ship's own short-range missile, 1 SM-2, 2 SM-6. Metres, chance against a missile, what it
 *  adds against aircraft, and how many missiles a ship can deal with in one step. */
export type Tier = 0 | 1 | 2;
export const SM = [
  { range: 2500, pk: 0.25, air: 0, channels: 1 }, { range: 6000, pk: 0.5, air: 0.1, channels: 2 }, { range: 10000, pk: 0.65, air: 0.18, channels: 3 },
] as const;

/** Artillery barrage: everything within this many metres of the aim point is shaken, and may be hit. */
export const BLAST_R = 250;
/** Bombers hit an area around their target; fighters hit one unit. */
export const BOMB_R = 150;

/** Aircraft fly one strike per round over the battlefield (they are not placed on it). */
export const AIR_STRIKE: Partial<Record<UnitType, { pen: number; soft: number; acc: number; shots: number; shipPen: number }>> = {
  fighter: { pen: 50, soft: 0.6, acc: 0.45, shots: 1, shipPen: 120 },  // anti-ship missiles against ships
  bomber:  { pen: 90, soft: 0.9, acc: 0.35, shots: 3, shipPen: 200 },  // torpedoes and heavy bombs against ships
};

/** Aircraft over a battle on land or at sea. A fighter goes for an enemy aircraft first, once a round, and these are its
 *  chances to bring it down; at sea that costs it the first of its three attacks. A bomber makes one long run a round: at
 *  sea with three loads at once, and it is shot at on the way in (half the chance: still far off), over its target and on the way out. */
export const DUEL = { bomber: 0.3, fighter: 0.2 } as const;
export const SEA_PASSES = 3;
/** Steps of a round at which aircraft attack. At sea `bomber`: shot at, bombs and shot at, shot at. */
export const AIR_STEPS = { land: [20], fighter: [8, 20, 32], bomber: [6, 14, 26], duel: 11 } as const;

/** Fuel or bombs: up to `full` hexes from its base an aircraft carries everything; beyond that fuel tanks take the place
 *  of weapons, down to `least` of the load at the farthest it can fly in a turn (MOVE_CAP). */
export const LOAD: Partial<Record<UnitType, { full: number; far: number; least: number }>> = {
  fighter: { full: 2, far: 8, least: 0.4 },
  bomber:  { full: 3, far: 12, least: 0.4 },
};
/** Share of its weapons an aircraft still carries after flying this many hexes this turn (0.4–1). */
export function payload(type: UnitType, hexes: number) {
  const l = LOAD[type];
  if (!l) return 1;
  const k = Math.min(1, Math.max(0, (hexes - l.full) / (l.far - l.full)));
  return Math.round((1 - (1 - l.least) * k) * 100) / 100;
}

/** Rough combat worth, for AI force ratios and target choice. */
export const WORTH: Partial<Record<UnitType, number>> = { infantry: 1, mech: 2, tank: 3, artillery: 1.5, general: 0.5, sam: 0.5, aaa: 1, fighter: 2, bomber: 2,
  battleship: 4, cruiser: 2.5, destroyer: 1.5, submarine: 2, carrier: 2, transport: 0.5 };
