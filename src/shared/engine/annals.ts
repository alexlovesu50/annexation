// The annals of a game: what each nation did, how the world looked at the end of every turn, and the book that is closed
// on the last day (standings, badges, great moments). Kept on the server; players see it once the game is over.
import type { Action, ChronTurn, DeedKey, Finale, GameState, NewsItem, Oddity, OddityId, Player, StandingKey } from '../types';
import type { Badge, Traits } from '../character';
import { TECH_TRACKS } from '../data';
import { MISSILES } from './missiles';
import { milPower } from './victory';
import { debtOf, stabilityOf } from './finance';
import { techCount } from '../tech';
import { relationOf } from './worldrules';
import { programOf } from './space';

export const STANDINGS: { id: StandingKey; w: number }[] = [
  { id: 'econ', w: 0.22 }, { id: 'arms', w: 0.2 }, { id: 'land', w: 0.14 }, { id: 'people', w: 0.08 }, { id: 'culture', w: 0.12 }, { id: 'science', w: 0.12 }, { id: 'world', w: 0.12 },
];
/** How much a piece of news matters when a game is told again. Anything not listed is left out. */
export const STORY: Record<string, number> = {
  nuke_strike: 12, fallen: 11, exile_home: 10, interim: 8, uprising: 7, liberated: 7, rebuilt: 5, censure: 9, nuke_test: 8, default: 8, referendum: 7, court_ruling: 6, court_defied: 6, council: 6, path: 6, battle: 6, treaty: 6, crisis: 5, election: 4, missile_dev: 4, spy_caught: 4, cyber_caught: 4,
  launch: 4, protest: 4, mobilise: 3, sabotage: 3, bond_dump: 4, blackout: 3, visit: 2, speech: 2, pledge: 2, tariff: 2, launch_fail: 2, tech_theft: 2, hunger: 2,
};
const people = (s: GameState) => s.players.filter((p) => !p.isIndependent);

// ---------- what each nation did ----------
export function deed(s: GameState, pid: string, k: DeedKey, n = 1) {
  const p = s.players.find((x) => x.id === pid);
  if (p) (p.deeds ??= {})[k] = (p.deeds[k] ?? 0) + n;
}
const DEED: Partial<Record<Action['t'], DeedKey>> = {
  launchNuke: 'nukes', testNuke: 'tests', fireMissile: 'missiles', spyOp: 'spy', speech: 'speeches', stateVisit: 'visits', launchSatellite: 'sats', renounceTreaty: 'broke', defyRuling: 'defied', signTreaty: 'signed', establishLane: 'trades',
};
/** Counts an action that has just succeeded. `partner`: the other side of a trade that was accepted. */
export function tally(s: GameState, pid: string, a: Action, partner?: string) {
  const k = DEED[a.t];
  if (k) deed(s, pid, k);
  if (a.t === 'launchICBMs' || a.t === 'icbmRespond') deed(s, pid, 'nukes', a.nukeIds.length);
  if (partner) { deed(s, pid, 'trades'); deed(s, partner, 'trades'); }
}

// ---------- standings ----------
/** The real figures of every nation, without fog: for the server and for the end of the game. */
export function figuresOf(s: GameState): Record<StandingKey, Record<string, number>> {
  const out = Object.fromEntries(STANDINGS.map((x) => [x.id, {}])) as Record<StandingKey, Record<string, number>>, own = ownersOf(s);
  for (const p of people(s)) {
    const put = (k: StandingKey, v: number) => { out[k][p.id] = p.alive ? Math.max(0, Math.round(v * 10) / 10) : 0; };
    const others = people(s).filter((x) => x.id !== p.id && x.alive);
    const rel = others.length ? others.reduce((a, x) => a + relationOf(s, p.id, x.id), 0) / others.length : 0;
    put('econ', p.fin?.gdp ?? 0); put('arms', milPower(s, p.id)); put('land', own.filter((o) => o === p.id).length); put('people', p.soc?.pop ?? 0); put('culture', p.culture ?? 0);
    put('science', (p.research?.length ?? 0) + TECH_TRACKS.reduce((a, k) => a + (p.tech?.[k] ?? 0), 0) + 2 * programOf(p).unlocked.length + (p.hasEnrichTech ? 2 : 0));
    put('world', 50 + rel / 2 + 4 * resolutions(s, p.id) + 3 * treatiesOf(s, p.id));
  }
  return out;
}
/** National power of each nation, 0-100: every figure against the best in the world. */
export function powerOf(f: ReturnType<typeof figuresOf>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const { id, w } of STANDINGS) {
    const top = Math.max(1e-6, ...Object.values(f[id]));
    for (const [p, v] of Object.entries(f[id])) out[p] = (out[p] ?? 0) + (100 * w * v) / top;
  }
  for (const p of Object.keys(out)) out[p] = Math.round(out[p] * 10) / 10;
  return out;
}
const resolutions = (s: GameState, pid: string) => (s.assembly?.history ?? []).filter((h) => h.by === pid && h.passed).length;
const treatiesOf = (s: GameState, pid: string) => (s.treaties ?? []).filter((t) => t.parties.includes(pid) && t.status !== 'draft' && t.from !== undefined && t.ended?.how !== 'declined').length;

// ---------- turn by turn ----------
/** Who holds each territory: the nation with the most cities there, '' for nobody. */
export function ownersOf(s: GameState): string[] {
  return s.tiles.map((t) => { let best = '', n = 0; for (const [o, c] of Object.entries(t.cities)) if (c > n) { n = c; best = o; } return best; });
}
/** The holders of every territory after the first `upTo` entries of the chronicle. */
export function replay(chron: ChronTurn[], tiles: number, upTo = chron.length): string[] {
  const own = Array<string>(tiles).fill('');
  for (const c of chron.slice(0, upTo)) for (const [t, o] of c.own) own[t] = o;
  return own;
}
const weight = (n: NewsItem) => (STORY[n.kind] ?? 0) * (n.kind === 'crisis' && n.b !== 'world' ? 0.8 : 1);
/** Writes down how the world looked when `turn` was over, and what happened in it. */
export function chronicle(s: GameState, turn: number) {
  const c = (s.chron ??= []);
  if (c.length && c[c.length - 1].turn >= turn) return;
  const was = replay(c, s.tiles.length), own = ownersOf(s).flatMap((o, t) => (o !== was[t] ? [[t, o] as [number, string]] : []));
  c.push({ turn, idx: powerOf(figuresOf(s)), own, news: storiesOf(s, turn) });
}
/** The stories of a turn worth telling again. */
function storiesOf(s: GameState, turn: number): NewsItem[] {
  // three battles tell as much as ten
  const kinds: Record<string, number> = {};
  return (s.news ?? []).filter((n) => n.turn === turn && weight(n) > 0).sort((a, b) => weight(b) - weight(a)).filter((n) => (kinds[n.kind] = (kinds[n.kind] ?? 0) + 1) <= 3).slice(0, 6);
}
/** A game begun before the annals were kept: its earlier turns are told from the news, and so is what the nations did.
 *  Returns the first turn that was written down in full, or undefined if all of them were. */
function recall(s: GameState): number | undefined {
  const c = s.chron!, first = c[0].turn, counted = s.players.some((p) => p.deeds);
  if (first <= 0) return undefined;
  const old = [...new Set((s.news ?? []).map((n) => n.turn))].filter((t) => t < first).sort((a, b) => a - b).map((turn): ChronTurn => ({ turn, idx: {}, own: [], news: storiesOf(s, turn) }));
  if (old.length) { old[0].own = c[0].own; c[0].own = []; c.unshift(...old); }   // the oldest map there is stands for all of them
  for (const n of s.news ?? []) {
    if (n.turn >= first && counted) continue;
    if (n.kind === 'battle' && n.tag === 'attack') { deed(s, n.a, 'attacks'); }
    if (n.kind === 'battle' && n.tag === 'defence') { deed(s, n.a, 'held'); if (n.b) deed(s, n.b, 'attacks'); }
    const k = TOLD[n.kind];
    if (k) deed(s, n.a, k);
  }
  return first;
}
const TOLD: Record<string, DeedKey> = { nuke_strike: 'nukes', nuke_test: 'tests', speech: 'speeches', visit: 'visits', launch: 'sats' };

// ---------- the end ----------
const sat = (x: number) => Math.round(100 * (1 - Math.exp(-x)));
/** How a nation was played, 0-100 each. */
export function traitsOf(s: GameState, p: Player): Traits {
  const d = p.deeds ?? {}, turns = Math.max(6, s.turn), kept = (p.soc?.leader?.record ?? []).filter((r) => r.kept).length, broken = (p.soc?.leader?.record ?? []).length - kept;
  const calls = (s.assembly?.history ?? []).filter((h) => h.by === p.id).length;
  return {
    war: sat((2 * ((d.attacks ?? 0) + 4 * (d.nukes ?? 0) + 0.4 * (d.spy ?? 0))) / turns),
    trust: Math.max(0, Math.min(100, 65 + 10 * kept - 15 * broken - 20 * (d.broke ?? 0) - 12 * (d.defied ?? 0) - 15 * (d.betrayed ?? 0) + 3 * treatiesOf(s, p.id))),
    social: sat((0.6 * (2 * treatiesOf(s, p.id) + calls + (d.trades ?? 0) + (d.visits ?? 0) + (p.embassies?.length ?? 0) + 0.5 * (d.speeches ?? 0) + (p.aidGiven ?? 0) / 10)) / turns),
  };
}
/** Territories each nation took from another, by the maps of the chronicle. */
function takenBy(s: GameState): Record<string, number> {
  const chron = s.chron ?? [], taken: Record<string, number> = {};
  chron.slice(1).forEach((c, i) => { const was = replay(chron, s.tiles.length, i + 1); for (const [t, o] of c.own) if (o && was[t] && was[t] !== o) taken[o] = (taken[o] ?? 0) + 1; });
  return taken;
}
type Claim = (p: Player) => { score: number; min: number; n?: number; m?: number };
/** Badges of the game: each goes to whoever did the most of it, if that was enough to speak of. */
function award(s: GameState, f: ReturnType<typeof figuresOf>, power: Record<string, number>): Record<string, Badge[]> {
  const ps = people(s), chron = s.chron ?? [], d = (p: Player, k: DeedKey) => p.deeds?.[k] ?? 0;
  const taken = takenBy(s);
  const place = (idx: Record<string, number>, id: string) => 1 + Object.values(idx).filter((v) => v > (idx[id] ?? 0)).length;
  const worst = (id: string) => Math.max(...chron.slice(1).map((c) => place(c.idx, id)), 0);
  const rel = (p: Player) => { const o = ps.filter((x) => x.id !== p.id); return o.length ? o.reduce((a, x) => a + relationOf(s, p.id, x.id), 0) / o.length : 0; };
  const claims: [Badge['id'], Claim][] = [
    ['diplomat', (p) => ({ score: 2 * treatiesOf(s, p.id) + 3 * resolutions(s, p.id) + d(p, 'visits') + (p.embassies?.length ?? 0) * 0.5, min: 4, n: treatiesOf(s, p.id), m: resolutions(s, p.id) })],
    ['hawk', (p) => ({ score: d(p, 'attacks'), min: 3, n: d(p, 'attacks') })],
    ['dove', (p) => ({ score: p.alive && s.turn >= 8 && !d(p, 'attacks') && !d(p, 'nukes') ? 1 + (rel(p) + 100) / 200 : 0, min: 1.4, n: s.turn })],
    ['marshal', (p) => ({ score: (p.record?.won ?? 0) > (p.record?.lost ?? 0) ? p.record!.won : 0, min: 3, n: p.record?.won, m: p.record?.lost })],
    ['shield', (p) => ({ score: d(p, 'held'), min: 2, n: d(p, 'held') })],
    ['conqueror', (p) => ({ score: taken[p.id] ?? 0, min: 2, n: taken[p.id] })],
    ['tycoon', (p) => ({ score: f.econ[p.id], min: 1, n: Math.round(f.econ[p.id]) })],
    ['trader', (p) => ({ score: d(p, 'trades') + (p.lanes?.length ?? 0), min: 3, n: d(p, 'trades') })],
    ['muse', (p) => ({ score: f.culture[p.id], min: 60, n: Math.round(f.culture[p.id]) })],
    ['builder', (p) => ({ score: (p.works ?? []).filter((w) => w.kind === 'architecture').length, min: 2, n: (p.works ?? []).filter((w) => w.kind === 'architecture').length })],
    ['sage', (p) => ({ score: p.alive ? techCount(p) : 0, min: 7, n: techCount(p) })],
    ['star', (p) => ({ score: d(p, 'sats'), min: 2, n: d(p, 'sats') })],
    ['spy', (p) => ({ score: d(p, 'spy'), min: 3, n: d(p, 'spy') })],
    ['button', (p) => ({ score: d(p, 'nukes'), min: 1, n: d(p, 'nukes') })],
    ['orator', (p) => ({ score: d(p, 'speeches'), min: 3, n: d(p, 'speeches') })],
    ['keeper', (p) => { const r = p.soc?.leader?.record ?? [], k = r.filter((x) => x.kept).length; return { score: r.length === k ? k : 0, min: 2, n: k }; }],
    ['turncoat', (p) => { const n = d(p, 'broke') + d(p, 'defied') + d(p, 'betrayed') + (p.soc?.leader?.record ?? []).filter((x) => !x.kept).length; return { score: n, min: 2, n }; }],
    ['giver', (p) => ({ score: p.aidGiven ?? 0, min: 12, n: Math.round(p.aidGiven ?? 0) })],
    ['phoenix', (p) => ({ score: p.alive ? worst(p.id) - place(power, p.id) : 0, min: 2, n: worst(p.id), m: place(power, p.id) })],
  ];
  const out: Record<string, Badge[]> = Object.fromEntries(ps.map((p) => [p.id, p.id === s.winner ? [{ id: 'champion' as const, n: s.turn }] : []]));
  for (const [id, claim] of claims) {
    const all = ps.map((p) => ({ p, ...claim(p) })), best = Math.max(...all.map((x) => x.score));
    for (const x of all) if (x.score === best && best >= x.min) out[x.p.id].push({ id, n: x.n, m: x.m });
  }
  for (const p of ps) if (!out[p.id].length) out[p.id].push({ id: 'steady', n: Math.max(0, ...chron.filter((c) => (c.idx[p.id] ?? 0) > 0).map((c) => c.turn), p.alive ? s.turn : 0) });
  return out;
}
/** The funny records: missiles nobody fired, the least loved leader, rockets that made fine fireworks. Best jokes first, at
 *  most three to a nation. `since`: see Finale (without the early maps nobody can say who gained no land). */
export function oddities(s: GameState, since?: number): Oddity[] {
  const ps = people(s), taken = takenBy(s), told = (k: string, id: string) => (s.news ?? []).filter((n) => n.kind === k && n.a === id).length;
  const units = (id: string) => Object.values(s.units).filter((u) => u.owner === id).length;
  const claims: [OddityId, number, (p: Player) => { n: number; m?: number; by?: number }][] = [
    ['rust', 2, (p) => { const own = Object.values(s.missiles ?? {}).filter((x) => x.owner === p.id); return { n: own.length, m: own.reduce((a, x) => a + MISSILES[x.kind].cost.dev, 0) }; }],
    ['unloved', 1, (p) => { const h = [...(p.soc?.hist ?? []), ...(p.soc && p.alive ? [{ turn: s.turn, approval: p.soc.approval }] : [])], low = h.sort((a, b) => a.approval - b.approval)[0]; return low && low.approval < 50 ? { n: Math.round(low.approval), m: low.turn, by: 100 - low.approval } : { n: 0, by: 0 }; }],
    ['ornament', 1, (p) => ({ n: Object.values(s.nukes).filter((x) => x.owner === p.id && !x.launched).length })],
    ['rockets', 2, (p) => ({ n: Object.values(p.space?.orbits ?? {}).reduce((a, o) => a + o.tests - o.testOk + o.launches - o.launchOk, 0) })],
    ['treadmill', 3, (p) => ({ n: since || taken[p.id] ? 0 : p.deeds?.attacks ?? 0 })],
    ['wallpaper', 1.5, (p) => ({ n: Math.round((p.fin?.priceLevel ?? 1) * 10) / 10 })],
    ['spy', 2, (p) => ({ n: told('spy_caught', p.id) + told('cyber_caught', p.id) })],
    ['dud', 1, (p) => ({ n: (p.warhead?.tests ?? 0) - (p.warhead?.ok ?? 0) })],
    ['motions', 2, (p) => ({ n: (s.assembly?.history ?? []).filter((h) => h.by === p.id && !h.passed).length })],
    ['parade', 12, (p) => ({ n: p.alive && !p.deeds?.attacks ? units(p.id) : 0 })],
    ['defeats', 3, (p) => ({ n: p.record?.lost ?? 0 })],
    ['debt', 40, (p) => ({ n: Math.round(debtOf(p)) })],
    ['lonely', 20, (p) => { const o = ps.filter((x) => x.id !== p.id && x.alive), r = p.alive && o.length ? Math.round(o.reduce((a, x) => a + relationOf(s, p.id, x.id), 0) / o.length) : 0; return { n: r, by: -r }; }],
    ['granary', 120, (p) => ({ n: p.alive ? Math.floor(p.res.grain) : 0 })],
    ['mattress', 150, (p) => ({ n: p.alive ? Math.floor(p.res.dev) : 0 })],
    ['chatter', 8, (p) => ({ n: s.chat.filter((c) => c.from === p.id).length })],
  ];
  const out: Oddity[] = [], had: Record<string, number> = {};
  for (const [id, min, claim] of claims) {
    if (out.length >= 9) break;
    const all = ps.map((p) => { const c = claim(p); return { id: p.id, by: c.by ?? c.n, n: c.n, m: c.m }; }), best = Math.max(...all.map((x) => x.by));
    const who = all.filter((x) => x.by === best).map((x) => x.id);
    // a record everybody shares is no record
    if (!(best >= min) || (who.length > 1 && who.length === ps.length) || who.some((x) => (had[x] ?? 0) >= 3)) continue;
    for (const x of who) had[x] = (had[x] ?? 0) + 1;
    const first = all.find((x) => x.by === best)!;
    out.push({ id, who, n: first.n, m: first.m });
  }
  return out;
}
/** Closes the book: called once, when the game is over (`at`), or later for a game that ended before there was one. */
export function closeBook(s: GameState, at = Date.now()) {
  if (s.finale) return;
  chronicle(s, s.turn);
  const since = recall(s);
  const f = figuresOf(s), power = powerOf(f), ps = people(s);
  // a fallen nation is ranked by how long it held out
  const lived = (id: string) => Math.max(0, ...(s.chron ?? []).filter((c) => (c.idx[id] ?? 0) > 0).map((c) => c.turn));
  const order = [...ps].sort((a, b) => (power[b.id] ?? 0) - (power[a.id] ?? 0) || lived(b.id) - lived(a.id)).map((p) => p.id);
  // the story is told from beginning to end: no third of the game takes more than three of its places
  const top: NewsItem[] = [], third = (n: NewsItem) => Math.min(2, Math.floor((3 * (n.turn - 1)) / Math.max(1, s.turn)));
  for (const n of (s.chron ?? []).flatMap((c) => c.news).sort((a, b) => weight(b) - weight(a) || a.turn - b.turn)) {
    if (top.length < 8 && weight(n) >= 4 && top.filter((x) => x.turn === n.turn).length < 2 && top.filter((x) => x.kind === n.kind).length < 3 && top.filter((x) => third(x) === third(n)).length < 3) top.push(n);
  }
  s.finale = { turn: s.turn, at, since, fun: oddities(s, since), order, power, figures: f, calm: Object.fromEntries(ps.map((p) => [p.id, Math.round(stabilityOf(p))])),
    badges: award(s, f, power), traits: Object.fromEntries(ps.map((p) => [p.id, traitsOf(s, p)])), top: top.sort((a, b) => a.turn - b.turn) } satisfies Finale;
}
