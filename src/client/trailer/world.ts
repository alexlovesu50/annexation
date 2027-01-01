// The world of the trailer: two invented nations in the far north, and others on the horizon. Nothing of it is played; each
// step is a state of the game as it might look, shown by the very map and battlefield the game uses.
import { addPlayer, createGame } from '../../shared/engine';
import { addUnit } from '../../shared/engine/helpers';
import { TILES } from '../../shared/map';
import type { Battle, GameState, UnitType } from '../../shared/types';
import { createWego, runRound, type WBattle } from '../../shared/wego/sim';
import { applyTasks } from '../../shared/wego/tasks';

export const HOME = 12, RIVAL = 10;
const FIELD = 29;   // open farmland: a fight among trees cannot be seen
const MINE = [HOME, 4, 5], THEIRS = [RIVAL, 6, 8, 9];
export type Step = 'dawn' | 'town' | 'growth' | 'city' | 'army' | 'launch' | 'ruin' | 'mend1' | 'mend2' | 'mend3' | 'mend4' | 'art1' | 'art2' | 'art3' | 'orbit1' | 'orbit2';
const CITIES: Partial<Record<Step, number[]>> = { dawn: [2, 0, 0], town: [3, 1, 1], growth: [5, 2, 2] };
const MEND: Step[] = ['ruin', 'mend1', 'mend2', 'mend3', 'mend4'];

function grow(seed: number, n: number, taken: Set<number>) {
  const got = [seed]; taken.add(seed);
  for (const t of got) for (const x of TILES[t].neighbors) if (got.length < n && TILES[x].kind === 'land' && !taken.has(x)) { got.push(x); taken.add(x); }
  return got;
}
export function makeWorld(names: [string, string]): Record<Step, GameState> {
  const base = createGame('trailer', 'p1', names[0], 7);
  for (const [id, name] of [['p2', names[1]], ['p3', 'Boreas'], ['p4', 'Cygnus'], ['p5', 'Draco']]) addPlayer(base, id, name);
  base.phase = 'econ_purchase'; base.turn = 6; base.chat = [];
  base.players.forEach((p, i) => { p.capitalTile = [HOME, RIVAL, 110, 95, 207][i]; });
  THEIRS.forEach((t) => { base.tiles[t].cities = { p2: t === RIVAL ? 6 : 3 }; });
  const taken = new Set([...MINE, ...THEIRS]);
  for (const [id, seed] of [['p3', 110], ['p4', 95], ['p5', 207]] as const) for (const t of grow(seed, 9, taken)) base.tiles[t].cities = { [id]: Math.min(3, Math.max(1, TILES[t].cap)) };
  const at = (step: Step, change?: (s: GameState) => void) => {
    const s = structuredClone(base), c = CITIES[step] ?? [8, 4, 2];
    MINE.forEach((t, i) => { s.tiles[t].cities = c[i] ? { p1: c[i] } : {}; });
    if (step !== 'dawn') { s.tiles[HOME].sources = { grain: 2, iron: 1, oil: 0 }; s.tiles[4].sources = { grain: 0, iron: step === 'town' ? 1 : 2, oil: 0 }; s.tiles[5].sources = { grain: 1, iron: 0, oil: 1 }; }
    if (!CITIES[step]) s.players[0].works = [{ kind: 'architecture', design: 'opera', tile: HOME, id: 'w0', title: '', turn: 6 }];
    s.players[0].intel = { nets: { p2: 3 }, cyber: 2 }; s.players[0].research = ['electromagnetism', 'computing']; s.players[1].research = ['electromagnetism', 'computing', 'rocketry', 'metallurgy'];
    change?.(s);
    return s;
  };
  const army = (s: GameState) => { for (const t of ['tank', 'tank', 'tank', 'artillery', 'infantry'] as UnitType[]) addUnit(s, t, 'p2', RIVAL); };
  const shot = (s: GameState) => { army(s); s.missileEvents = [{ id: 1, from: RIVAL, to: HOME, owner: 'p2', victim: 'p1', kind: 'MRBM', turn: s.turn, result: 'city' }]; };
  const wonders = (n: number) => (s: GameState) => { s.players[0].works = (['opera', 'arch', 'wheel', 'pagoda'] as const).slice(0, n + 1).map((design, i) => ({ id: 'w' + i, kind: 'architecture', design, tile: HOME, title: '', turn: 6 })); };
  const orbit = (n: number) => (s: GameState) => { s.satellites = ([{ id: 's1', owner: 'p1', kind: 'leo', inc: 58, node: -100, phase: 20, launched: 40 }, { id: 's2', owner: 'p1', kind: 'geo', tile: HOME, launched: 40 }, { id: 's3', owner: 'p1', kind: 'meo', inc: 40, node: -60, phase: 60, launched: 40 }] as GameState['satellites'])!.slice(0, n); };
  const out = { art1: at('art1', wonders(1)), art2: at('art2', wonders(2)), art3: at('art3', wonders(3)), orbit1: at('orbit1', orbit(1)), orbit2: at('orbit2', orbit(3)), dawn: at('dawn'), town: at('town'), growth: at('growth'), city: at('city'), army: at('army', army), launch: at('launch', shot) } as Record<Step, GameState>;
  MEND.forEach((k, i) => { out[k] = at(k, (s) => { shot(s); const t = s.turn; s.tiles[HOME].scar = { hurt: 0.875, from: t, hit: t, worst: 0.875 }; s.turn = t + i * 2; if (i === 4) s.tiles[HOME].scar = { hurt: 0, from: t, hit: t, worst: 0.875 }; }); });
  return out;
}

/** A battle fought out by the rules of the game, as the film of one: the second and the third round. */
export function makeBattle(): { b: Battle; rounds: WBattle[]; middle: [number, number] } {
  const side = (o: string, l: UnitType[]) => l.map((type, i) => ({ id: o + i, owner: o, type }));
  const w = createWego({ tile: FIELD, cities: 2, seed: 11, attacker: 'p2', defender: 'p1', units: [...side('p2', ['tank', 'tank', 'tank', 'infantry', 'infantry', 'artillery', 'bomber']), ...side('p1', ['infantry', 'infantry', 'tank', 'tank', 'artillery', 'fighter'])] });
  const rounds: WBattle[] = [];
  for (let i = 0; i < 3 && !w.result; i++) { applyTasks(w); runRound(w); rounds.push(structuredClone(w)); }
  const b: Battle = { id: 'film trailer', tile: FIELD, domain: 'land', attacker: 'p2', defender: 'p1', pool: [], force: {}, stage: 'fight', peaceVotes: [], mountain: false, paratrooper: false, noAttackerRetreat: false,
    setup: {}, setupDone: [], pieces: [], reserves: {}, turn: 'A', movesLeft: 1, consecutivePasses: 0, log: [] };
  const shown = rounds.slice(-2), on = shown[0].units.filter((u) => u.str > 0 && u.type !== 'bomber' && u.type !== 'fighter' && u.type !== 'artillery');
  const mean = (f: (u: (typeof on)[0]) => number) => on.reduce((n, u) => n + f(u), 0) / Math.max(1, on.length);
  return { b, rounds: shown, middle: [mean((u) => u.x), mean((u) => u.y)] };   // `middle`: where the fighting is
}
