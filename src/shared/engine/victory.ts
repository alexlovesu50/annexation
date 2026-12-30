import { TECH, techCount } from '../tech';
import type { GameState, Player } from '../types';
import { mastered, padOf, padWorks } from './space';
import { alliesOf, relationOf } from './worldrules';
import { UNITS } from '../data';
import { TURNS_PER_YEAR, bondHoldings, foreignHeld, marketIndex, nominalGdp, reservesOf } from './finance';
import { PATHS, walked } from '../paths';
import { sphereOf } from './paths';
import { foodReserveTarget } from './food';
import { tradeVolume } from './trade';
import { reserveHolder } from './worldrules';
import { activeHumans, log, soleCityOwner, systemChat } from './helpers';
import { onCouncil } from './assembly';
import { stabilityOf } from './finance';
import { societyOf } from './society';
import { closeBook } from './annals';

export function checkVictory(s: GameState): boolean {
  if (s.phase === 'gameover') return true;
  const alive = activeHumans(s);
  let winner: string | null = null;
  let reason = '';
  if (alive.length === 1 && s.players.filter((p) => !p.isIndependent).length > 1) {
    winner = alive[0].id;
    reason = 'every other capital has fallen';
  } else if (alive.length === 0) {
    s.phase = 'gameover';
    s.winReason = 'Mutual destruction — nobody survived.';
    closeBook(s);
    return true;
  } else {
    const resourceTiles = s.tiles.map((t, i) => [i, t] as const)
      .filter(([, t]) => t.sources.grain + t.sources.iron + t.sources.oil > 0);
    if (resourceTiles.length) {
      const owners = new Set(resourceTiles.map(([i]) => soleCityOwner(s, i)));
      if (owners.size === 1) {
        const o = [...owners][0];
        if (o && alive.some((p) => p.id === o)) { winner = o; reason = 'annexed every strategic resource'; }
      }
    }
  }
  if (!winner) for (const p of alive) {
    const won = victoryProgress(s, p).find((v) => v.value >= 1);
    if (won) { winner = p.id; reason = won.reason; break; }
  }
  if (!winner) return false;
  s.phase = 'gameover';
  s.winner = winner;
  const name = s.players.find((p) => p.id === winner)!.name;
  s.winReason = `${name} wins — ${reason}!`;
  log(s, s.winReason);
  systemChat(s, `🏆 ${s.winReason}`);
  closeBook(s);
  return true;
}

// ---------- other roads to victory: economy, culture, diplomacy, science ----------
/** Economic hegemony: bond yields this close to the lowest in the world (percentage points) count as the lowest. Late in a game many sit on the floor together. */
export const YIELD_NEAR = 1;
export const ECON_TURNS = 5;          // turns in a row holding all four marks of financial hegemony
export const CULTURE_WIN = 900;
export const CULTURE_LEAD = 2.5;
/** Cultural victory and economic hegemony: the military must be at least this high in the ranking (or allied with the strongest). */
export const MIL_RANK = 2;   // times the next nation's culture
export const RESOLUTIONS_WIN = 6;
/** A reached culture, diplomatic or science victory must be kept this many turns (the world is warned) before it counts. */
export const HOLD_TURNS = 5;
/** Diplomatic victory: a permanent Security Council member at peace with the world, a free and stable country, near the top
 *  in culture and arms, with landmarks the world comes to see. */
export const DIPLO = { hostile: -50, cultureRank: 2, milRank: 2, landmarks: 5, press: 90, stability: 70 };
export function diploMarks(s: GameState, p: Player) {
  const all = rivals(s), others = all.filter((x) => x.id !== p.id);
  const rank = (f: (x: Player) => number) => [...all].sort((a, b) => f(b) - f(a)).findIndex((x) => x.id === p.id) + 1;
  const hostile = others.filter((x) => relationOf(s, p.id, x.id) <= DIPLO.hostile
    || s.battles.some((b) => (b.attacker === p.id && b.defender === x.id) || (b.attacker === x.id && b.defender === p.id)));
  const landmarks = (p.works ?? []).filter((w) => w.kind === 'architecture').length;
  const press = societyOf(p).press, stab = stabilityOf(p);
  const cultureRank = rank((x) => x.culture ?? 0), milRank = rank((x) => milPower(s, x.id));
  const list = [
    { id: 'council', ok: onCouncil(s, p.id), v: '' },
    { id: 'hostile', ok: !hostile.length, v: hostile.map((x) => x.name).join(', ') },
    { id: 'culture', ok: cultureRank <= DIPLO.cultureRank, v: `#${cultureRank}` },
    { id: 'military', ok: milRank <= DIPLO.milRank, v: `#${milRank}` },
    { id: 'landmarks', ok: landmarks >= DIPLO.landmarks, v: `${landmarks}/${DIPLO.landmarks}` },
    { id: 'press', ok: press >= DIPLO.press, v: `${Math.round(press)}/${DIPLO.press}` },
    { id: 'stability', ok: stab >= DIPLO.stability, v: `${Math.round(stab)}/${DIPLO.stability}` },
  ];
  return { list, met: list.filter((x) => x.ok).length, all: list.every((x) => x.ok) };
}
/** Roads that belong to one national path. */
export const OWN_ROADS = ['sphere', 'hub', 'endure'];
export const ENDURE_TURNS = 12;
/** Turns a reached victory must be kept. */
export const holdOf = (road: string) => (road === 'endure' ? ENDURE_TURNS : HOLD_TURNS);
export const SPHERE_WINS = 5;       // battles a military power must have won
export interface PathMark { id: string; ok: boolean; v: string; part: number }
/** What a nation's own path asks of it. */
export function pathMarks(s: GameState, p: Player): PathMark[] {
  const all = rivals(s), others = all.filter((x) => x.id !== p.id), f = p.fin;
  const mark = (id: string, ok: boolean, v: string, part = ok ? 1 : 0): PathMark => ({ id, ok, v, part: Math.max(0, Math.min(1, part)) });
  const fighting = s.battles.some((b) => b.attacker === p.id || b.defender === p.id);
  if (p.path === 'power') {
    const need = Math.max(1, Math.ceil(others.length / 2)), n = sphereOf(s, p).length, won = p.record?.won ?? 0, rank = greatPower(s, p).milRank;
    return [mark('sphere', n >= need, `${n}/${need}`, n / need), mark('strongest', rank === 1, `#${rank}`), mark('wins', won >= SPHERE_WINS, `${won}/${SPHERE_WINS}`, won / SPHERE_WINS)];
  }
  if (p.path === 'trade') {
    const year = nominalGdp(p) * TURNS_PER_YEAR, wealth = p.res.dev + reservesOf(s, p).total;
    const flow = tradeVolume, rank = all.filter((x) => flow(x) > flow(p)).length + 1;
    const need = Math.ceil(others.length * 2 / 3), n = others.filter((x) => relationOf(s, p.id, x.id) >= 20).length;
    return [mark('wealth', wealth >= year, `${Math.round((100 * wealth) / year)}%`, wealth / year), mark('trader', rank === 1 && flow(p) > 0, `#${rank}`, 1 / rank), mark('friends', n >= need, `${n}/${need}`, n / Math.max(1, need)), mark('peace', !fighting, '')];
  }
  if (p.path === 'self') {
    const grain = foodReserveTarget(s, p.id), el = p.energy?.last, avg = all.reduce((a, x) => a + (x.fin?.gdp ?? 0), 0) / Math.max(1, all.length), out = (f?.gdp ?? 0) / Math.max(1, avg);
    const owed = (f?.bonds ?? []).some((b) => foreignHeld(b) > 0), st = stabilityOf(p);
    return [mark('food', p.res.grain >= grain, `${Math.floor(p.res.grain)}/${grain}`, p.res.grain / Math.max(1, grain)), mark('power', !!el && el.short <= 0 && el.bought <= 0, ''), mark('debt', !owed, ''),
      mark('calm', st >= 80, `${Math.round(st)}/80`, st / 80), mark('output', out >= 0.9, `${Math.round(out * 100)}%`, out / 0.9)];
  }
  return [];
}
/** The standing a road needs besides its own goals: diplomacy asks only for the economy (its own list covers arms). */
export function standing(s: GameState, p: Player, road: string) {
  const gp = greatPower(s, p);
  // a nation that has walked its own path is measured by that path, not by leading in everything
  if (OWN_ROADS.includes(road)) return walked(p, s.turn);
  if (walked(p, s.turn)) {
    const half = gp.econRank <= Math.ceil(rivals(s).length / 2);
    if (p.path === 'power') return gp.milRank === 1;
    if (p.path === 'trade') return road === 'econ' || half;
    return half;
  }
  if (road === 'diplo') return gp.econOk;
  if (road === 'culture' || road === 'econ') return gp.econOk && (gp.milRank <= MIL_RANK || gp.allied); // arms in the front rank, not the very first
  return gp.ok;
}
/** Scientific victory: enough technologies, nobody who knows more, and a working foothold in space: the pad and a satellite
 *  of its own in geostationary orbit. Any of them can be taken away while the count runs. */
export function scienceMarks(s: GameState, p: Player) {
  const n = techCount(p), ahead = rivals(s).filter((x) => x.id !== p.id).sort((a, b) => techCount(b) - techCount(a))[0], most = ahead ? techCount(ahead) : 0, pad = padOf(s, p);
  const list = [
    { id: 'techs', ok: n >= TECH_WIN, v: `${n}/${TECH_WIN}` },
    { id: 'lead', ok: n >= most, v: ahead ? `${n} : ${most}` : '' },
    { id: 'geo', ok: mastered(p, 'geo'), v: '' },
    { id: 'pad', ok: padWorks(s, p), v: '' },
    { id: 'sat', ok: (s.satellites ?? []).some((x) => x.owner === p.id && x.kind === 'geo'), v: '' },
  ];
  const lacking = list.slice(1).filter((x) => !x.ok).length;
  return { list, n, most, ahead: most > n ? ahead : undefined, pad, all: list.every((x) => x.ok), value: Math.min(1, n / TECH_WIN) * (1 - 0.08 * lacking) };
}
/** Military supremacy: the strongest armed forces, proven in battle. */
export const MIL_BATTLES = 12;   // battles against other nations; the latest ones count, so a run of defeats undoes it
export const MIL_WINRATE = 0.8;
export const TECH_WIN = 38;
const rivals = (s: GameState) => activeHumans(s);
/** How the latest battles went: how many count, and the part won. Games begun before they were kept use the whole record for the rest. */
export function fightRecord(p: Player) {
  const r = p.record ?? { won: 0, lost: 0 }, fought = r.won + r.lost, n = Math.min(fought, MIL_BATTLES), last = (r.last ?? []).slice(-n || undefined);
  if (!n) return { fought: 0, rate: 0 };
  return { fought: n, rate: (last.reduce((a, x) => a + x, 0) + (n - last.length) * (r.won / fought)) / n };
}
/** The strongest group standing against a nation: a rival with its allies, leaving out this nation's own. */
export function blocAgainst(s: GameState, p: Player) {
  const mine = new Set([p.id, ...alliesOf(s, p.id)]);
  let power = 0, names: Player[] = [];
  for (const q of rivals(s)) {
    if (mine.has(q.id)) continue;
    const ids = [q.id, ...alliesOf(s, q.id)].filter((id) => !mine.has(id)), v = ids.reduce((a, id) => a + milPower(s, id), 0);
    if (v > power) { power = v; names = rivals(s).filter((x) => ids.includes(x.id)); }
  }
  return { power, names, beaten: milPower(s, p.id) > power };
}
/** Financial hegemony is not just a big economy: the world must trust and hold your money.
 *  A bond yield within a point of the lowest, the highest stock index, your bonds in the reserves of two thirds of the other nations, and
 *  your money the reserve currency, with half of what the world keeps (engine/reserve). */
export function hegemony(s: GameState, p: Player) {
  const all = rivals(s), others = all.filter((x) => x.id !== p.id);
  const yld = (x: Player) => x.fin?.lastYield ?? 99;
  const yieldCap = Math.round((Math.min(...all.map(yld)) + YIELD_NEAR) * 100) / 100, lowestYield = p.fin?.lastYield !== undefined && yld(p) <= yieldCap;
  const idx = (id: string) => marketIndex(s, id);
  const topIndex = all.every((x) => x.id === p.id || idx(p.id) > idx(x.id));
  const holders = others.filter((x) => bondHoldings(s, x.id).some((h) => h.issuer === p.id && h.amount > 0));
  const reserve = reserveHolder(s) === p.id;     // it emerges by itself: see engine/reserve
  const need = Math.ceil(others.length * 2 / 3), held = others.length > 0 && holders.length >= need;
  return { lowestYield, yield: yld(p), yieldCap, topIndex, index: idx(p.id), holders: holders.length, need, held, reserve,
    all: lowestYield && topIndex && held && reserve };
}

/** Each turn: who holds the economic lead (called at the start of the economic phase). */
export function trackVictory(s: GameState) {
  const t = (s.victoryTrack ??= { econ: {} });
  const tell = (p: Player, label: string, was: number, now: number, turns: number) => {
    if (now === 1) { log(s, `⚠ ${p.name} has reached a ${label}: it wins if it keeps it for ${turns} turns.`); systemChat(s, `⚠ ${p.name}: ${label} — ${turns} turns to stop it.`); }
    else if (was > 0 && !now) { log(s, `🛑 ${p.name} no longer meets the ${label}: its count starts again.`); systemChat(s, `🛑 ${p.name} no longer meets the ${label}: its count starts again.`); }
  };
  for (const p of rivals(s)) { const was = t.econ[p.id] ?? 0; t.econ[p.id] = rivals(s).length >= 3 && hegemony(s, p).all ? was + 1 : 0; if (!PATHS[p.path!] || PATHS[p.path!].roads.includes('econ')) tell(p, 'Economic hegemony', was, t.econ[p.id], ECON_TURNS); }
  const hold = (t.hold ??= {});
  for (const p of rivals(s)) for (const v of rawProgress(s, p)) {
    const k = p.id + ':' + v.id;
    if (v.id === 'econ') continue;                       // the economy already counts its own streak
    const was = hold[k] ?? 0;
    hold[k] = v.value >= 1 && standing(s, p, v.id) ? was + 1 : 0;
    tell(p, v.label, was, hold[k], holdOf(v.id));
  }
}

// ---------- a world power, not a one-trick nation ----------
/** Culture, science, diplomacy or economy alone does not make the world's leading nation. Every peaceful victory also needs:
 *  economy — first, or second within ECON_GAP of the first; military — first, or allied with the first. */
export const ECON_GAP = 0.3;
/** Military strength: what the armed forces would cost to build (dev plus raw materials), plus missiles. */
export function milPower(s: GameState, pid: string) {
  let v = 0;
  for (const u of Object.values(s.units)) if (u.owner === pid) { const c = UNITS[u.type].cost; v += c.dev + 2 * (c.grain + c.iron + c.oil); }
  for (const n of Object.values(s.nukes ?? {})) if (n.owner === pid && !n.launched) v += n.kind === 'ICBM' ? 30 : 18;
  return v;
}
export function greatPower(s: GameState, p: Player) {
  const all = rivals(s);
  const gdp = (x: Player) => x.fin?.gdp ?? 0;
  const byGdp = [...all].sort((a, b) => gdp(b) - gdp(a)), byMil = [...all].sort((a, b) => milPower(s, b.id) - milPower(s, a.id));
  const econRank = byGdp.findIndex((x) => x.id === p.id) + 1, milRank = byMil.findIndex((x) => x.id === p.id) + 1;
  const top = byGdp[0], gap = top && top.id !== p.id && gdp(top) > 0 ? 1 - gdp(p) / gdp(top) : 0;
  const econOk = econRank === 1 || (econRank === 2 && gap < ECON_GAP);
  const milTop = byMil[0], allied = !!milTop && milTop.id !== p.id && alliesOf(s, p.id).includes(milTop.id);
  const milOk = milRank === 1 || allied;
  return { econRank, gap, econOk, milRank, milTop: milTop?.id, allied, milOk, ok: econOk && milOk, power: milPower(s, p.id), topPower: milTop ? milPower(s, milTop.id) : 0 };
}

/** How close a nation is to each victory (1 = won). Without great-power standing a road stops at 95%; with it, a reached
 *  culture, diplomatic or science victory climbs from 95% to 100% over the hold period. */
export function victoryProgress(s: GameState, p: Player) {
  return rawProgress(s, p).map((v) => {
    const ok = standing(s, p, v.id);
    const held = s.victoryTrack?.hold?.[p.id + ':' + v.id] ?? 0;
    const reached = v.value >= 1 && ok;
    const value = v.id === 'econ' ? (ok ? v.value : Math.min(v.value, 0.95))
      : reached ? Math.min(1, 0.95 + 0.05 * held / holdOf(v.id)) : Math.min(v.value, 0.95);
    return { ...v, value, blocked: v.value >= 1 && !ok, holding: v.id === 'econ' ? (ok && s.victoryTrack?.econ[p.id]) || undefined : reached ? held : undefined };
  });
}
function rawProgress(s: GameState, p: Player) {
  const others = rivals(s).filter((x) => x.id !== p.id);
  const many = rivals(s).length >= 3;
  const culture = p.culture ?? 0, rival = Math.max(0, ...others.map((x) => x.culture ?? 0));
  const passed = (s.assembly?.history ?? []).filter((h) => h.by === p.id && h.passed).length;
  const dm = diploMarks(s, p);
  const techs = techCount(p);
  const streak = s.victoryTrack?.econ[p.id] ?? 0;
  const h = hegemony(s, p);
  const marks = [h.lowestYield, h.topIndex, h.held, h.reserve].filter(Boolean).length;
  const min = (...xs: number[]) => Math.max(0, Math.min(1, ...xs));
  const { fought, rate } = fightRecord(p), sm = scienceMarks(s, p), strongest = blocAgainst(s, p).beaten;
  const own = pathMarks(s, p), met = own.filter((x) => x.ok).length;
  const ownRoad = p.path && p.path !== 'culture' ? [{
    power: { id: 'sphere', label: 'Sphere of influence', reason: 'brought half the world under its shadow' },
    trade: { id: 'hub', label: 'Centre of world trade', reason: 'became the market and the bank of the world' },
    self: { id: 'endure', label: 'Unbowed nation', reason: 'stood on its own and outlasted everyone' },
  }[p.path]].map((r) => ({ ...r, detail: `${met}/${own.length} conditions`, value: many ? min(met === own.length ? 1 : Math.min(0.99, own.reduce((a, x) => a + x.part, 0) / own.length)) : 0 })) : [];
  const list = ([
    { id: 'military', label: 'Military supremacy', reason: 'proved the strongest armed forces in the world',
      detail: `Battles ${fought}/${MIL_BATTLES} · won ${Math.round(rate * 100)}% (needs ${Math.round(MIL_WINRATE * 100)}%) · strongest military ${strongest ? '✓' : '✗'}`,
      value: many ? min(fought / MIL_BATTLES, rate / MIL_WINRATE, strongest ? 1 : 0.9) : 0 },
    { id: 'econ', label: 'Economic hegemony', reason: 'became the centre of world finance',
      detail: `${marks}/4 marks of financial hegemony, kept ${streak}/${ECON_TURNS} turns`,
      value: many ? min(streak >= 1 ? 0.8 + 0.2 * streak / ECON_TURNS : marks * 0.2) : 0 },
    { id: 'culture', label: 'Cultural victory', reason: 'became the cultural centre of the world',
      detail: `Culture ${Math.round(culture)}/${CULTURE_WIN}, and ${CULTURE_LEAD}× any other nation (${Math.round(rival)})`,
      value: min(culture / CULTURE_WIN, rival > 0 ? culture / (CULTURE_LEAD * rival) : 1) },
    { id: 'diplo', label: 'Diplomatic victory', reason: 'led the world through the Assembly',
      detail: `${passed}/${RESOLUTIONS_WIN} of your resolutions passed · ${dm.met}/${dm.list.length} conditions`,
      value: many ? min(passed / RESOLUTIONS_WIN, dm.met / dm.list.length) : 0 },
    { id: 'science', label: 'Scientific victory', reason: 'mastered science and geostationary orbit',
      detail: `${techs}/${TECH_WIN} of ${TECH.length} technologies · geostationary orbit ${mastered(p, 'geo') ? '✓' : '✗'}`,
      value: sm.all ? 1 : min(0.99, sm.value) },
  ]);
  // a chosen path closes the roads that are not its own
  return p.path ? [...ownRoad, ...list.filter((v) => PATHS[p.path!].roads.includes(v.id))] : list;
}

export type Road = 'military' | 'econ' | 'culture' | 'diplo' | 'science' | 'sphere' | 'hub' | 'endure';
/** The rival whose victory is being counted down, furthest first (or one about to reach the scientific one). */
export function nearWin(s: GameState, me: string): { id: string; road: Road; held: number } | null {
  const t = s.victoryTrack, found: { id: string; road: Road; held: number }[] = [];
  for (const [k, n] of Object.entries(t?.hold ?? {})) if (n > 0) { const i = k.lastIndexOf(':'); found.push({ id: k.slice(0, i), road: k.slice(i + 1) as Road, held: n }); }
  for (const [id, n] of Object.entries(t?.econ ?? {})) if (n > 0) found.push({ id, road: 'econ', held: n });
  const live = (id: string) => id !== me && s.players.some((x) => x.id === id && x.alive && !x.isIndependent);
  const best = found.filter((x) => live(x.id)).sort((a, b) => b.held - a.held)[0];
  if (best) return best;
  const wise = s.players.filter((x) => live(x.id) && techCount(x) >= TECH_WIN - 3 && (!x.path || PATHS[x.path].roads.includes('science'))).sort((a, b) => techCount(b) - techCount(a))[0];
  return wise ? { id: wise.id, road: 'science', held: 0 } : null;
}

