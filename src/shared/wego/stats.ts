// Realism v2 §3.4: unit stats for the WEGO battle (initial values; M7 tunes them from headless runs).
import type { UnitType } from '../types';

export interface Weapon {
  range: number;   // metres
  pen: number;     // penetration (mm RHA-ish)
  soft: number;    // chance a hit on an unarmoured target costs a strength point
  rof: number;     // seconds between effective volleys of the formation
  acc: number;     // base hit chance at point-blank
  atRange?: number; // beyond this, the anti-tank weapon is out of reach and only small arms hit (pen 10)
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
}

export const WSTAT: Partial<Record<UnitType, WStat>> = {
  infantry:  { speed: [5, 4, 3],    armour: [0, 0, 0],      weapon: { range: 500, pen: 40, soft: 0.9, rof: 60, acc: 0.45, atRange: 300 }, spot: 1200, size: 0.5, foot: true },
  mech:      { speed: [60, 40, 15], armour: [30, 15, 10],   weapon: { range: 1500, pen: 45, soft: 0.8, rof: 60, acc: 0.4 }, spot: 2000, size: 0.8 },
  tank:      { speed: [55, 35, 12], armour: [120, 50, 25],  weapon: { range: 2500, pen: 140, soft: 0.8, rof: 60, acc: 0.45 }, spot: 2500, size: 1 },
  artillery: { speed: [40, 25, 8],  armour: [10, 5, 5],     indirect: { range: 15000, pen: 60 }, spot: 600, size: 0.9 },
  general:   { speed: [60, 40, 15], armour: [15, 10, 5],    spot: 2500, size: 0.6, aura: 1500 },
  sam:       { speed: [50, 30, 10], armour: [10, 5, 5],     spot: 1000, size: 0.9, aa: { range: 8000, pk: 0.45 } },
  aaa:       { speed: [50, 30, 10], armour: [20, 10, 5],    weapon: { range: 1500, pen: 25, soft: 0.8, rof: 60, acc: 0.4 }, spot: 1800, size: 0.8, aa: { range: 3000, pk: 0.25 } },
};

/** Aircraft fly one strike per round over the battlefield (they are not placed on it). */
export const AIR_STRIKE: Partial<Record<UnitType, { pen: number; soft: number; acc: number; shots: number }>> = {
  fighter: { pen: 50, soft: 0.6, acc: 0.45, shots: 1 },
  bomber:  { pen: 90, soft: 0.9, acc: 0.35, shots: 3 },
};

/** Rough combat worth, for AI force ratios and target choice. */
export const WORTH: Partial<Record<UnitType, number>> = { infantry: 1, mech: 2, tank: 3, artillery: 1.5, general: 0.5, sam: 0.5, aaa: 1, fighter: 2, bomber: 2 };
