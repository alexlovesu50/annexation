// The world of the trailer: two invented nations in the far north, and others on the horizon. Nothing of it is played; each
// step is a state of the game as it might look, shown by the very map and battlefield the game uses.
import { addPlayer, createGame } from '../../shared/engine';
import { addUnit } from '../../shared/engine/helpers';
import { TILES } from '../../shared/map';
import { tileVec } from '../globe/geo';
import type { Battle, GameState, UnitType } from '../../shared/types';
import { createWego, runRound, type WBattle } from '../../shared/wego/sim';
import { applyTasks } from '../../shared/wego/tasks';

export const HOME = 12, RIVAL = 10;
const FIELD = 29;   // open farmland: a fight among trees cannot be seen
const MINE = [HOME, 4, 5], THEIRS = [RIVAL, 6, 8, 9];
export type Step = 'gone' | 'dawn' | 'town' | 'growth' | 'city' | 'army' | 'launch' | 'ruin' | 'mend1' | 'mend2' | 'mend3' | 'mend4' | 'art1' | 'art2' | 'art3' | 'orbit1' | 'orbit2';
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
  const out = { gone: at('gone', (s) => { s.tiles.forEach((t) => { t.cities = {}; t.sources = { grain: 0, iron: 0, oil: 0 }; }); s.players.forEach((p) => { p.capitalTile = null; p.works = []; }); }), art1: at('art1', wonders(1)), art2: at('art2', wonders(2)), art3: at('art3', wonders(3)), orbit1: at('orbit1', orbit(1)), orbit2: at('orbit2', orbit(3)), dawn: at('dawn'), town: at('town'), growth: at('growth'), city: at('city'), army: at('army', army), launch: at('launch', shot) } as Record<Step, GameState>;
  MEND.forEach((k, i) => { out[k] = at(k, (s) => { shot(s); const t = s.turn; s.tiles[HOME].scar = { hurt: 0.875, from: t, hit: t, worst: 0.875 }; s.turn = t + i * 2; if (i === 4) s.tiles[HOME].scar = { hurt: 0, from: t, hit: t, worst: 0.875 }; }); });
  return out;
}

/** The world before: every country of it with its own frontier, all in one pale tone (a shade apart, so that each keeps its line). */
export const OLD: (string | null)[] = (() => {
  const shade = new Map<string, string>();
  return TILES.map((t) => { if (t.kind !== 'land') return null; const c = t.name.split(' — ')[0]; if (!shade.has(c)) { const n = shade.size; shade.set(c, '#' + [112 + (n % 6), 128 + (Math.floor(n / 6) % 6), 152 + (Math.floor(n / 36) % 6)].map((x) => x.toString(16)).join('')); } return shade.get(c)!; });
})();
/** The last night: one missile, the way the next will come ten years later, and then all the others. */
export const FIRST = { from: RIVAL, to: HOME, wait: 0.1, dur: 1.6 };
export function volley(n: number) {
  const land = TILES.filter((t) => t.kind === 'land'), top = tileVec(HOME), near = land.filter((t) => tileVec(t.id).dot(top) > 0.3), list: { from: number; to: number; wait: number; dur: number }[] = [];
  let r = 41; const pick = () => near[(r = (r * 1103515245 + 12345) % 2147483648) % near.length].id;
  for (let i = 0; i < 900 && list.length < n; i++) {
    const from = pick(), to = pick(), far = tileVec(from).angleTo(tileVec(to));
    if (far < 0.5 || far > 1.7 || list.some((x) => tileVec(x.to).angleTo(tileVec(to)) < 0.22 || tileVec(x.from).angleTo(tileVec(from)) < 0.12)) continue;
    list.push({ from, to, wait: 0.05 + (list.length / n) * 1.3, dur: 1.3 + far * 0.5 });
  }
  return list;
}

/** A battle fought out by the rules of the game, as the film of one: the first round, when the tanks of both sides meet, and the next. */
export function makeBattle(): { b: Battle; rounds: WBattle[]; middle: [number, number] } {
  const side = (o: string, l: UnitType[]) => l.map((type, i) => ({ id: o + i, owner: o, type }));
  const w = createWego({ tile: FIELD, cities: 2, seed: 11, attacker: 'p2', defender: 'p1', units: [...side('p2', ['tank', 'tank', 'tank', 'infantry', 'infantry', 'artillery', 'bomber']), ...side('p1', ['infantry', 'infantry', 'tank', 'tank', 'artillery', 'fighter'])] });
  const rounds: WBattle[] = [];
  for (let i = 0; i < 2 && !w.result; i++) { applyTasks(w); runRound(w); rounds.push(structuredClone(w)); }
  const b: Battle = { id: 'film trailer', tile: FIELD, domain: 'land', attacker: 'p2', defender: 'p1', pool: [], force: {}, stage: 'fight', peaceVotes: [], mountain: false, paratrooper: false, noAttackerRetreat: false,
    setup: {}, setupDone: [], pieces: [], reserves: {}, turn: 'A', movesLeft: 1, consecutivePasses: 0, log: [] };
  // where the tanks are halfway through
  const on = rounds[0].units.filter((u) => u.type === 'tank').map((u) => { const q = rounds[0].track[u.id], k = Math.min(22, q.length / 3 - 1) * 3; return [q[k], q[k + 1]]; }), mean = (i: number) => on.reduce((n, p) => n + p[i], 0) / on.length;
  return { b, rounds, middle: [mean(0), mean(1)] };   // `middle`: where the fighting is
}
