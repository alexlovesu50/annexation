// Great works of architecture: which landmark a nation built, and where it stands.
import type { GameState, GreatWork, Player } from './types';

export type LandmarkId = 'iron_tower' | 'opera' | 'arch' | 'basilica' | 'pyramid' | 'clock_tower' | 'colossus' | 'pagoda' | 'wheel' | 'needle' | 'bridge' | 'stadium' | 'temple';
export const LANDMARK_NAME: Record<LandmarkId, string> = {
  opera: 'Opera House', iron_tower: 'Iron Tower', arch: 'Triumphal Arch', basilica: 'Grand Basilica', pyramid: 'Great Pyramid', clock_tower: 'Clock Tower', colossus: 'Colossus',
  pagoda: 'Grand Pagoda', wheel: 'Observation Wheel', needle: 'Sky Needle', bridge: 'Great Bridge', stadium: 'National Stadium', temple: 'Marble Temple',
};
export const LANDMARK_IDS = Object.keys(LANDMARK_NAME) as LandmarkId[];
const isLandmark = (x: unknown): x is LandmarkId => LANDMARK_IDS.includes(x as LandmarkId);

const hash = (t: string) => { let h = 7; for (const c of t) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
/** A nation's landmarks in the order they were built, each with its design (works from before designs existed get one by their number). */
export function landmarksOf(p: Player): (GreatWork & { design: LandmarkId })[] {
  const own = (p.works ?? []).filter((w) => w.kind === 'architecture');
  return own.map((w, i) => ({ ...w, design: isLandmark(w.design) ? w.design : LANDMARK_IDS[(hash(p.id) + i) % LANDMARK_IDS.length] }));
}
/** The next design to build: the wanted one if this nation does not have it yet, else the first it lacks (then they repeat). */
export function nextDesign(p: Player, want?: string): LandmarkId {
  const have = new Set(landmarksOf(p).map((w) => w.design)), free = LANDMARK_IDS.filter((d) => !have.has(d));
  if (isLandmark(want) && (!free.length || free.includes(want))) return want;
  return free.length ? free[hash(p.id) % free.length] : LANDMARK_IDS[landmarksOf(p).length % LANDMARK_IDS.length];
}
export const LANDMARKS_PER_TILE = 3;
const cities = (s: GameState, t: number, pid: string) => s.tiles[t]?.cities[pid] ?? 0;
/** Where a new landmark goes: the wanted territory if it has your cities and room, else the capital, else your biggest city territory. */
export function landmarkSite(s: GameState, p: Player, want?: number): number | null {
  const count = (t: number) => landmarksOf(p).filter((w) => w.tile === t).length;
  const ok = (t: number | null | undefined): t is number => t !== null && t !== undefined && cities(s, t, p.id) > 0 && count(t) < LANDMARKS_PER_TILE;
  if (ok(want)) return want;
  if (ok(p.capitalTile) && !count(p.capitalTile)) return p.capitalTile;
  return s.tiles.map((_, t) => t).filter(ok).sort((a, b) => count(a) - count(b) || cities(s, b, p.id) - cities(s, a, p.id))[0] ?? null;
}
/** Every landmark standing on the map, by territory. One in a territory the nation lost is not shown until it returns. */
export function landmarkMap(s: GameState) {
  const out: Record<number, { owner: string; design: LandmarkId }[]> = {};
  for (const p of s.players) for (const w of landmarksOf(p)) {
    const t = w.tile ?? p.capitalTile;
    if (t !== null && t !== undefined && cities(s, t, p.id) > 0) (out[t] ??= []).push({ owner: p.id, design: w.design });
  }
  return out;
}
