// The International Court of Justice. A nation brings a case against another; the respondent may accept the
// court's jurisdiction or refuse it (the court then hears the case without them, and the world notices).
// Fifteen judges rule at the start of the next turn, each weighing the legal merit of the claim.
// Cases the court hears:
//   - maritime:  overlapping exclusive economic zones; the court draws the line and gives the sea to one side
//   - territory: land taken by force from the applicant; the court orders it handed back
//   - treaty:    an attack soon after renouncing a peace, non-aggression or alliance treaty; reparations
//   - espionage: agents caught at work; compensation, and the spy networks are rolled up
// A losing respondent has two turns to comply. Defying the court sours relations with the whole world.
import { TILES, isSea } from '../map';
import { rand } from '../rng';
import type { CourtCase, CourtKind, GameState, Player } from '../types';
import { activeHumans, check, getPlayer, log, money, nameOf, newId, news, pay, payNominal, priceOf, systemChat } from './helpers';
import { adjustRelation } from './worldrules';
import { referendumOwner, transferTerritory } from './referendum';
import { steady } from './finance';

export const JUDGES = 15;
export const FILING_COST = { dev: 4 };
export const COUNSEL_COST = { dev: 5 };
export const COMPLY_TURNS = 2;
export const REPARATIONS = { treaty: 15, espionage: 8 };
const LOOKBACK = 12;

export const COURT_KIND: Record<CourtKind, { icon: string; name: string; ko: string; remedy: string; remedyKo: string }> = {
  maritime: { icon: '🌊', name: 'Maritime boundary', ko: '해양 경계 획정', remedy: 'The sea goes to the winner; the other side\'s rigs and fleets there must leave.', remedyKo: '승소국이 해역을 갖고, 상대국의 시추선·어선단은 철수해요.' },
  territory: { icon: '🗺', name: 'Unlawful occupation', ko: '불법 점령', remedy: 'The occupier must hand the territory back.', remedyKo: '점령국은 영토를 반환해야 해요.' },
  treaty: { icon: '📜', name: 'Treaty violation', ko: '조약 위반', remedy: `Reparations of ${REPARATIONS.treaty} money.`, remedyKo: `배상금 ${REPARATIONS.treaty}.` },
  espionage: { icon: '🕵', name: 'Espionage', ko: '간첩 행위', remedy: `Compensation of ${REPARATIONS.espionage} money, and the spy network is dismantled.`, remedyKo: `배상금 ${REPARATIONS.espionage}, 간첩망 해체.` },
};

export interface Claim { kind: CourtKind; vs: string; tile?: number; evidence: number; merit: number; facts: [string, string] }

const claimKey = (c: { kind: CourtKind; vs: string; tile?: number; evidence: number }) => `${c.kind}:${c.vs}:${c.tile ?? ''}:${c.evidence}`;
export const casesOf = (s: GameState) => s.court ?? [];
export const openCase = (c: CourtCase) => c.status === 'filed' || c.status === 'pending';

/** Coastal cities each side has on the shores of a sea (what the court weighs in drawing the line). */
function shore(s: GameState, t: number, pid: string) {
  return TILES[t].neighbors.reduce((a, n) => a + (isSea(n) ? 0 : s.tiles[n].cities[pid] ?? 0), 0);
}
/** Who struck first in a battle story. */
const aggressor = (it: { a: string; b?: string; tag?: string }) => (it.tag === 'attack' ? it.a : it.tag === 'defence' ? it.b : undefined);
const victim = (it: { a: string; b?: string; tag?: string }) => (it.tag === 'attack' ? it.b : it.tag === 'defence' ? it.a : undefined);

/** The cases `pid` could bring now, with how strong each one is. */
export function courtClaims(s: GameState, pid: string): Claim[] {
  const out: Claim[] = [];
  const nations = activeHumans(s).filter((x) => x.id !== pid);
  const ids = new Set(nations.map((x) => x.id));
  // maritime: seas both sides claim
  for (let t = 0; t < TILES.length; t++) {
    if (!isSea(t) || s.seaAwards?.[t]) continue;
    const mine = shore(s, t, pid);
    if (!mine) continue;
    for (const o of nations) {
      const theirs = shore(s, t, o.id);
      if (!theirs) continue;
      const share = mine / (mine + theirs);
      out.push({ kind: 'maritime', vs: o.id, tile: t, evidence: 0, merit: 0.2 + 0.6 * share,
        facts: [`Your coast: ${mine} cities; theirs: ${theirs}. The court draws the line by the length of each coast.`, `해안 도시: 우리 ${mine}, 상대 ${theirs}. 법원은 해안 길이에 비례해 경계를 그어요.`] });
    }
  }
  const recent = (s.news ?? []).filter((it) => it.turn >= s.turn - LOOKBACK);
  // territory: land they took from us by attacking, and still hold
  for (const it of recent) {
    if (it.kind !== 'battle' || it.tag === 'air' || it.tile === undefined) continue;
    const by = aggressor(it), from = victim(it);
    if (from !== pid || !by || !ids.has(by) || it.tag !== 'attack') continue;
    if (isSea(it.tile) || referendumOwner(s, it.tile) !== by) continue;
    const capital = getPlayer(s, by).capitalTile === it.tile;
    out.push({ kind: 'territory', vs: by, tile: it.tile, evidence: it.turn, merit: capital ? 0.55 : 0.78,
      facts: [`Taken by force in turn ${it.turn}.${capital ? ' They have since made it their capital.' : ''}`, `${it.turn}턴에 무력으로 빼앗김.${capital ? ' 이후 그 나라의 수도가 됨.' : ''}`] });
  }
  // treaty: they renounced a treaty with us and attacked within two turns
  for (const tr of s.treaties ?? []) {
    if (tr.ended?.how !== 'renounced' || !tr.ended.by || tr.ended.by === pid || !tr.parties.includes(pid) || !ids.has(tr.ended.by)) continue;
    if (!['peace', 'non_aggression', 'alliance'].includes(tr.kind)) continue;
    const by = tr.ended.by, when = tr.ended.turn;
    const hit = recent.find((it) => it.kind === 'battle' && aggressor(it) === by && victim(it) === pid && it.turn >= when && it.turn <= when + 2);
    if (!hit) continue;
    out.push({ kind: 'treaty', vs: by, evidence: hit.turn, merit: 0.84,
      facts: [`Renounced the ${tr.kind.replace('_', '-')} treaty in turn ${when}, attacked in turn ${hit.turn}.`, `${when}턴에 조약을 파기하고 ${hit.turn}턴에 공격함.`] });
  }
  // espionage: their agents caught on our soil
  for (const it of recent) {
    if ((it.kind !== 'spy_caught' && it.kind !== 'cyber_caught') || it.b !== pid || !ids.has(it.a)) continue;
    out.push({ kind: 'espionage', vs: it.a, evidence: it.turn, merit: it.kind === 'spy_caught' ? 0.74 : 0.62,
      facts: [`${it.kind === 'spy_caught' ? 'Agents' : 'Hackers'} caught in turn ${it.turn}.`, `${it.turn}턴에 ${it.kind === 'spy_caught' ? '요원' : '해커'} 적발.`] });
  }
  // no case twice
  const used = new Set(casesOf(s).filter((c) => c.by === pid || c.vs === pid).map((c) => claimKey({ ...c, vs: c.by === pid ? c.vs : c.by })));
  const seen = new Set<string>();
  return out.filter((c) => { const k = claimKey(c); if (used.has(k) || seen.has(k)) return false; seen.add(k); return true; });
}

/** Chance each judge sides with the applicant. */
export function courtOdds(s: GameState, c: Pick<CourtCase, 'merit' | 'counsel' | 'accepted'>) {
  let m = c.merit + (c.counsel?.by ? 0.06 : 0) - (c.counsel?.vs ? 0.06 : 0) + (c.accepted === false ? 0.03 : 0);
  return Math.max(0.1, Math.min(0.92, m));
}
/** Chance the applicant wins a majority of the bench. */
export function winChance(p: number) {
  let w = 0;
  const C = (n: number, k: number) => { let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return r; };
  for (let k = Math.ceil(JUDGES / 2); k <= JUDGES; k++) w += C(JUDGES, k) * p ** k * (1 - p) ** (JUDGES - k);
  return w;
}

// ---------- actions ----------
export function fileCase(s: GameState, pid: string, kind: CourtKind, vs: string, tile: number | undefined, evidence: number) {
  check(s.phase.startsWith('econ_') || s.phase.startsWith('mil_'), 'The court is not sitting');
  const claim = courtClaims(s, pid).find((c) => c.kind === kind && c.vs === vs && (c.tile ?? -1) === (tile ?? -1) && c.evidence === evidence);
  check(claim, 'The court has no grounds to hear that case');
  check(!casesOf(s).some((c) => openCase(c) && c.by === pid && c.turn === s.turn), 'One new case a turn');
  const p = getPlayer(s, pid);
  pay(p, FILING_COST, 'filing a case at the International Court');
  const c: CourtCase = { id: newId(s, 'icj'), kind, by: pid, vs, tile, evidence, merit: claim!.merit, turn: s.turn, status: 'filed', counsel: {} };
  (s.court ??= []).push(c);
  news(s, { kind: 'court_filed', a: pid, b: vs, tone: -1, tag: kind, tile });
  const where = tile !== undefined ? ` over ${TILES[tile].name}` : '';
  log(s, `⚖ ${p.name} brought a case against ${nameOf(s, vs)} at the International Court: ${COURT_KIND[kind].name.toLowerCase()}${where}. The judges rule next turn.`);
  systemChat(s, `⚖ ${p.name} is taking you to the International Court (${COURT_KIND[kind].name.toLowerCase()}${where}). Accept or refuse the court's jurisdiction.`, [vs]);
  adjustRelation(s, pid, vs, -4, 'court');
  return c;
}

/** The respondent accepts the court's jurisdiction, or refuses it (the case goes on without them). */
export function answerCase(s: GameState, pid: string, id: string, accept: boolean) {
  const c = casesOf(s).find((x) => x.id === id);
  check(c && c.vs === pid && c.status === 'filed' && c.accepted === undefined, 'No case to answer');
  c!.accepted = accept;
  const p = getPlayer(s, pid);
  if (accept) log(s, `⚖ ${p.name} accepts the court's jurisdiction in the case brought by ${nameOf(s, c!.by)}.`);
  else {
    log(s, `⚖ ${p.name} refuses to recognise the court in the case brought by ${nameOf(s, c!.by)}. The judges will hear it anyway.`);
    for (const o of activeHumans(s)) if (o.id !== pid) adjustRelation(s, pid, o.id, o.id === c!.by ? -3 : -1, 'court');
  }
}

/** Hire a legal team for one side of a case. */
export function hireCounsel(s: GameState, pid: string, id: string) {
  const c = casesOf(s).find((x) => x.id === id);
  check(c && c.status === 'filed' && (c.by === pid || c.vs === pid), 'No such case');
  const side = c!.by === pid ? 'by' : 'vs';
  check(!c!.counsel[side], 'Your legal team is already at work');
  check(side === 'by' || c!.accepted !== false, 'You refused the court: you cannot plead before it');
  pay(getPlayer(s, pid), COUNSEL_COST, 'international lawyers');
  c!.counsel[side] = true;
  if (side === 'vs' && c!.accepted === undefined) c!.accepted = true;
}

/** Carry out a ruling: hand the territory back or pay. */
export function complyRuling(s: GameState, pid: string, id: string) {
  const c = casesOf(s).find((x) => x.id === id);
  check(c && c.vs === pid && c.status === 'pending', 'No ruling to carry out');
  carryOut(s, c!);
}
export function defyRuling(s: GameState, pid: string, id: string) {
  const c = casesOf(s).find((x) => x.id === id);
  check(c && c.vs === pid && c.status === 'pending', 'No ruling to defy');
  defy(s, c!);
}

function carryOut(s: GameState, c: CourtCase) {
  const p = getPlayer(s, c.vs), by = getPlayer(s, c.by);
  if (c.kind === 'territory' && c.tile !== undefined) {
    if (referendumOwner(s, c.tile) === c.vs) transferTerritory(s, c.tile, c.vs, c.by);
  } else if (c.kind === 'treaty' || c.kind === 'espionage') {
    const amt = money(Math.min(p.res.dev, REPARATIONS[c.kind] * priceOf(p)));
    payNominal(p, { dev: amt }, 'reparations');
    by.res.dev = money(by.res.dev + amt * (priceOf(by) / priceOf(p)));
    if (c.kind === 'espionage' && p.intel) p.intel.nets[c.by] = 0;
  }
  c.status = 'closed'; c.outcome = 'complied';
  adjustRelation(s, c.vs, c.by, 5, 'court');
  for (const o of activeHumans(s)) if (o.id !== c.vs && o.id !== c.by) adjustRelation(s, c.vs, o.id, 2, 'court');
  news(s, { kind: 'court_complied', a: c.vs, b: c.by, tone: 0.5, tag: c.kind, tile: c.tile });
  log(s, `⚖ ${p.name} complied with the court's ruling in favour of ${by.name}.`);
}
function defy(s: GameState, c: CourtCase) {
  const p = getPlayer(s, c.vs), by = getPlayer(s, c.by);
  c.status = 'closed'; c.outcome = 'defied';
  adjustRelation(s, c.vs, c.by, -15, 'court');
  for (const o of activeHumans(s)) if (o.id !== c.vs && o.id !== c.by) adjustRelation(s, c.vs, o.id, -6, 'court');
  steady(p, -4, 'court');
  p.courtDefied = s.turn;
  news(s, { kind: 'court_defied', a: c.vs, b: c.by, tone: -2, tag: c.kind, tile: c.tile });
  log(s, `⚖ ${p.name} defied the International Court's ruling in favour of ${by.name}. Nations around the world condemn it.`);
  systemChat(s, `⚖ ${p.name} defied the International Court.`);
}

/** Is the claim still alive when the judges sit? */
function moot(s: GameState, c: CourtCase) {
  if (!s.players.find((x) => x.id === c.vs)?.alive || !s.players.find((x) => x.id === c.by)?.alive) return true;
  if (c.kind === 'territory') return c.tile === undefined || referendumOwner(s, c.tile) !== c.vs;
  if (c.kind === 'maritime') return c.tile === undefined || !!s.seaAwards?.[c.tile] || !shore(s, c.tile, c.by) || !shore(s, c.tile, c.vs);
  return false;
}

/** Give a sea to one side: the other side's facilities there are withdrawn. */
function award(s: GameState, tile: number, to: string, from: string) {
  (s.seaAwards ??= {})[tile] = to;
  const ts = s.tiles[tile];
  if (ts.marine) ts.marine = ts.marine.filter((m) => m.owner !== from);
}

/** Start of the economic phase: the judges rule on last turn's cases; overdue rulings count as defied. */
export function courtTurn(s: GameState) {
  for (const c of casesOf(s)) {
    if (c.status === 'pending' && (c.due ?? 0) <= s.turn) defy(s, c);
    if (c.status !== 'filed' || c.turn >= s.turn) continue;
    if (moot(s, c)) { c.status = 'closed'; c.outcome = 'dismissed'; log(s, `⚖ The International Court dismissed the case of ${nameOf(s, c.by)} v. ${nameOf(s, c.vs)}: there is nothing left to decide.`); continue; }
    if (c.accepted === undefined) c.accepted = false;
    const p = courtOdds(s, c);
    const votes = Array.from({ length: JUDGES }, () => rand(s) < p);
    const yes = votes.filter(Boolean).length, won = yes > JUDGES / 2;
    c.ruling = { turn: s.turn, votes, forBy: won };
    const winner = won ? c.by : c.vs, loser = won ? c.vs : c.by;
    news(s, { kind: 'court_ruling', a: winner, b: loser, n: won ? yes : JUDGES - yes, tone: 1, tag: c.kind, tile: c.tile });
    log(s, `⚖ The International Court ruled ${won ? yes : JUDGES - yes}–${won ? JUDGES - yes : yes} for ${nameOf(s, winner)} in ${nameOf(s, c.by)} v. ${nameOf(s, c.vs)}.`);
    systemChat(s, `⚖ Ruling: ${nameOf(s, winner)} wins ${nameOf(s, c.by)} v. ${nameOf(s, c.vs)} (${Math.max(yes, JUDGES - yes)}–${Math.min(yes, JUDGES - yes)}).`);
    if (c.kind === 'maritime' && c.tile !== undefined) { award(s, c.tile, winner, loser); c.status = 'closed'; c.outcome = won ? 'won' : 'lost'; continue; }
    if (!won) { c.status = 'closed'; c.outcome = 'lost'; adjustRelation(s, c.by, c.vs, -3, 'court'); continue; }
    c.status = 'pending'; c.due = s.turn + COMPLY_TURNS; c.outcome = 'won';
    systemChat(s, `⚖ The court ruled against you. ${COURT_KIND[c.kind].remedy} You have until turn ${c.due} to comply.`, [c.vs]);
  }
}

/** What a nation that lost would rather do: comply when the world's opinion matters more than the prize. */
export function shouldComply(s: GameState, p: Player, c: CourtCase) {
  const cost = c.kind === 'territory' ? 30 : c.kind === 'treaty' ? REPARATIONS.treaty : REPARATIONS.espionage;
  const others = activeHumans(s).filter((o) => o.id !== p.id && o.id !== c.by).length;
  return cost < 10 + others * 6 + (p.courtDefied ? -8 : 0);
}
