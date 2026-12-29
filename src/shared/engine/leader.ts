/** The nation's leader: charm, speeches, written statements, state visits and public promises. Charm (0-100, 50 = nobody in particular) moves
 *  what people think of the government every turn. Words have a price: a call for peace is held against whoever attacks
 *  next, and a promise that is not kept costs more than it won. */
import type { GameState, Leader, Player, PledgeKind, Society, SpeechStage, SpeechTheme } from '../types';
import { activeHumans, check, cityTotal, getPlayer, log, news, pay } from './helpers';
import { finOf, steady } from './finance';
import { adjustRelation, hasEmbassy, relationOf } from './worldrules';
import { capacityOf, energyDemand } from './energy';
import { sessionOpen } from './assembly';
import { approvalDrivers, societyOf } from './society';

export const THEMES: SpeechTheme[] = ['economy', 'peace', 'unity', 'strength'];
export const PLEDGES: PledgeKind[] = ['food', 'prices', 'growth', 'power', 'homes', 'peace'];
export const PLEDGE_TURNS = 4, PLEDGE_MAX = 2, VISIT_GAP = 4, SPEECH_MEMORY = 4;
/** What an AI leader's speech is worth; a person's own is judged, 0.3 to 1. */
export const READ_OUT = 0.5;
/** The most a written statement may hold, in characters. */
export const STATEMENT_MAX = 400;
export const VISIT_COST = { dev: 3 };
/** Turns during which a call for peace is remembered. */
export const PEACE_WORD = 4;
/** What the paper calls each promise (the log is translated from these words). */
export const PLEDGE_NAME: Record<PledgeKind, string> = {
  food: 'nobody goes hungry', prices: 'prices under control', growth: 'a bigger economy', power: 'no more power cuts', homes: 'new cities', peace: 'no attack on anyone',
};
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const r1 = (x: number) => Math.round(x * 10) / 10;

export function leaderOf(q: Society): Leader { return (q.leader ??= { charm: 50 }); }
export const charmOf = (p: Player) => p.soc?.leader?.charm ?? 50;
export function charm(p: Player, d: number) {
  if (!p.soc) return;
  const l = leaderOf(p.soc);
  l.charm = r1(clamp(l.charm + d, 0, 100));
}
const like = (p: Player, d: number) => { const q = societyOf(p); q.approval = r1(clamp(q.approval + d, 0, 100)); };
const econ = (s: GameState) => check(s.phase.startsWith('econ_'), 'The leader acts in the economic phase');
const fightingWith = (s: GameState, a: string, b: string) => s.battles.some((x) => (x.attacker === a && x.defender === b) || (x.attacker === b && x.defender === a));

// ---------- speeches ----------
/** How much people want to hear about each subject now, 0.25-1. */
export function moods(s: GameState, p: Player): Record<SpeechTheme, number> {
  const d = approvalDrivers(s, p), neg = (x: number) => Math.max(0, -x);
  const attacked = s.battles.filter((b) => b.defender === p.id).length + (Object.values(p.attackedBy ?? {}).some((t) => t >= s.turn - 2) ? 1 : 0);
  const w: Record<SpeechTheme, number> = {
    economy: neg(d.prices) + neg(d.growth) + neg(d.hunger),
    peace: neg(d.war) + neg(d.mobilised),
    unity: neg(d.stability) + neg(d.media) + neg(d.migration),
    strength: attacked * 6,
  };
  const top = Math.max(4, ...Object.values(w));
  return Object.fromEntries(THEMES.map((t) => [t, Math.max(0.25, r1(w[t] / top * 10) / 10)])) as Record<SpeechTheme, number>;
}
const tiredOf = (s: GameState, l?: Leader) => 1 / (1 + 0.5 * recent(s, l));   // people tire of hearing the same voice
const recent = (s: GameState, l?: Leader) => (l?.speeches ?? []).filter((x) => x.turn > s.turn - SPEECH_MEMORY && x.turn < s.turn).length;
/** What a speech would bring. `delivery` is how well it is spoken, 0-1. */
export function speechWorth(s: GameState, p: Player, theme: SpeechTheme, stage: SpeechStage, delivery = READ_OUT) {
  const tired = tiredOf(s, p.soc?.leader), v = clamp(delivery, 0, 1);
  const home = (1.5 + 4.5 * moods(s, p)[theme]) * (0.5 + v) * tired * (0.75 + charmOf(p) / 200);
  return {
    approval: r1(stage === 'home' ? home : home * 0.35),
    charm: r1(((v - 0.35) * 8 + (stage === 'world' ? 1 : 0)) * tired),
    relations: Math.round((stage === 'world' ? 1 + 4 * v : 0) * tired) + (theme === 'peace' ? 2 : theme === 'strength' ? -3 : 0),
  };
}
/** What a written statement would bring: less than even a poor speech, at home and abroad, but it cannot go wrong either. */
export function statementWorth(s: GameState, p: Player, theme: SpeechTheme, stage: SpeechStage) {
  const tired = tiredOf(s, p.soc?.leader);
  return {
    approval: r1(speechWorth(s, p, theme, stage).approval * 0.5),
    charm: r1(0.4 * tired),
    relations: (stage === 'world' ? Math.round(tired) : 0) + (theme === 'peace' ? 1 : theme === 'strength' ? -1 : 0),
  };
}
/** What is said, 0-1: does it meet what people worry about, does it hold a promise they asked for, is the speaker's word
 *  still good, and have they heard it all before? */
export function contentOf(s: GameState, p: Player, theme: SpeechTheme, stage: SpeechStage, promise?: PledgeKind) {
  const l = p.soc?.leader, broken = (l?.record ?? []).filter((x) => !x.kept && s.turn - x.turn <= 8).length;
  const again = (l?.speeches ?? []).filter((x) => x.theme === theme && x.turn < s.turn && x.turn > s.turn - SPEECH_MEMORY).length;
  const word = stage === 'world' ? 0.7 : !promise ? 0.3 : wanted(s, p, promise) ? 1 : 0.65;   // abroad nobody counts promises to the voters
  return r1((0.4 * moods(s, p)[theme] + 0.35 * word + 0.25 * Math.max(0, 1 - 0.4 * broken)) * (1 / (1 + 0.3 * again)) * 100) / 100;
}
/** The whole speech, 0-1: how it is spoken and what it says. Both must be good. */
export const speechScore = (s: GameState, p: Player, theme: SpeechTheme, stage: SpeechStage, voice: number, promise?: PledgeKind) =>
  Math.max(0.3, Math.round(clamp(voice, 0, 1) ** 0.65 * contentOf(s, p, theme, stage, promise) ** 0.35 * 100) / 100);
export function speechBlock(s: GameState, p: Player, stage: SpeechStage): string | null {
  if (!s.phase.startsWith('econ_')) return 'The leader acts in the economic phase';
  if ((p.soc?.leader?.speeches ?? []).some((x) => x.turn === s.turn)) return 'One speech or statement a turn';
  if (stage === 'world' && !sessionOpen(s)) return 'The World Assembly is not in session';
  return null;
}
export function speech(s: GameState, pid: string, theme: SpeechTheme, stage: SpeechStage, delivery?: number, promise?: PledgeKind) {
  check(THEMES.includes(theme) && (stage === 'home' || stage === 'world'), 'Unknown speech');
  const p = getPlayer(s, pid), q = societyOf(p), l = leaderOf(q), no = speechBlock(s, p, stage);
  check(!no, no ?? '');
  check(delivery === undefined || (Number.isFinite(delivery) && delivery >= 0 && delivery <= 1), 'Unknown speech');
  const live = delivery !== undefined, v = live ? speechScore(s, p, theme, stage, delivery!, promise) : READ_OUT;   // the score is measured on the speaker's own device: no sound ever reaches the server
  check(promise === undefined || (stage === 'home' && PLEDGES.includes(promise)), 'Unknown promise');
  const bad = promise && pledgeBlock(s, p, promise);
  check(!bad, bad || '');
  const w = speechWorth(s, p, theme, stage, v);
  like(p, w.approval); charm(p, w.charm);
  if (w.relations) for (const o of activeHumans(s)) if (o.id !== pid) adjustRelation(s, pid, o.id, w.relations, 'speech');
  if (theme === 'peace') { l.calm = s.turn; delete l.mild; }
  if (theme === 'economy') { l.boast = s.turn; delete l.boastMild; }
  if (theme === 'unity') steady(p, 1 + v, 'speech');
  if (theme === 'strength') q.weariness = r1(Math.max(0, q.weariness - 3 - 3 * v));
  (l.speeches ??= []).push({ turn: s.turn, theme, stage, score: Math.round(v * 100), ...(live ? { live } : {}), approval: w.approval, charm: w.charm });
  if (l.speeches.length > 8) l.speeches.splice(0, l.speeches.length - 8);
  log(s, stage === 'home' ? `🎙 ${p.name} addressed the nation.` : `🎙 ${p.name} spoke before the World Assembly.`);
  if (promise) pledge(s, pid, promise);
  news(s, { kind: 'speech', a: pid, n: Math.round(v * 100), tone: 1, tag: `${stage}.${theme}` });
}

/** The same in writing, for those who cannot or would rather not speak. */
export function statement(s: GameState, pid: string, theme: SpeechTheme, stage: SpeechStage, text?: string) {
  check(THEMES.includes(theme) && (stage === 'home' || stage === 'world') && (text === undefined || typeof text === 'string'), 'Unknown speech');
  const p = getPlayer(s, pid), q = societyOf(p), l = leaderOf(q), no = speechBlock(s, p, stage);
  check(!no, no ?? '');
  const own = text?.replace(/[^\S\n]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim().slice(0, STATEMENT_MAX);
  check(own === undefined || own.length > 0, 'Empty message');
  const w = statementWorth(s, p, theme, stage);
  like(p, w.approval); charm(p, w.charm);
  if (w.relations) for (const o of activeHumans(s)) if (o.id !== pid) adjustRelation(s, pid, o.id, w.relations, 'statement');
  if (theme === 'peace' && !(l.calm !== undefined && !l.mild && s.turn - l.calm < PEACE_WORD)) { l.calm = s.turn; l.mild = true; }   // a fresh spoken call weighs more: it stays
  if (theme === 'economy') { l.boast = s.turn; l.boastMild = true; }
  if (theme === 'unity') steady(p, 0.5, 'statement');
  if (theme === 'strength') q.weariness = r1(Math.max(0, q.weariness - 1.5));
  (l.speeches ??= []).push({ turn: s.turn, theme, stage, score: 0, written: true, approval: w.approval, charm: w.charm });
  if (l.speeches.length > 8) l.speeches.splice(0, l.speeches.length - 8);
  log(s, stage === 'home' ? `📝 ${p.name} published a statement to the nation.` : `📝 ${p.name} sent the World Assembly a written statement.`);
  news(s, { kind: 'statement', a: pid, tone: 0, tag: `${stage}.${theme}`, ...(own ? { text: own } : {}) });
}

// ---------- state visits ----------
export function visitBlock(s: GameState, p: Player, nation: string): string | null {
  const l = p.soc?.leader;
  if (s.phase !== 'econ_purchase') return 'Visits are made in the purchase phase';
  if (l?.visited === s.turn) return 'One state visit a turn';
  if (s.turn - (l?.visits?.[nation] ?? -99) < VISIT_GAP) return 'You were there recently';
  if (fightingWith(s, p.id, nation)) return 'You are at war with them';
  return null;
}
/** Shaking hands with an old enemy is bold: worth it to a people tired of war, resented by one that is not. */
export function visitWorth(s: GameState, p: Player, nation: string) {
  const foe = relationOf(s, p.id, nation) <= -20, tired = societyOf(p).weariness >= 15;
  return { relations: Math.max(3, 6 + (hasEmbassy(p, nation) ? 2 : 0) + Math.round((charmOf(p) - 50) / 10)), charm: foe ? 3 : 2, approval: foe ? (tired ? 3 : -2) : 1 };
}
export function stateVisit(s: GameState, pid: string, nation: string) {
  const p = getPlayer(s, pid), o = getPlayer(s, nation), l = leaderOf(societyOf(p));
  check(nation !== pid && o.alive && !o.isIndependent, 'Choose another nation');
  const no = visitBlock(s, p, nation);
  check(!no, no ?? '');
  const w = visitWorth(s, p, nation);
  pay(p, VISIT_COST, 'a state visit');
  l.visited = s.turn; (l.visits ??= {})[nation] = s.turn;
  adjustRelation(s, pid, nation, w.relations, 'visit');
  charm(p, w.charm); like(p, w.approval);
  societyOf(o); charm(o, 1);
  log(s, `🤝 ${p.name} paid a state visit to ${o.name}.`);
  news(s, { kind: 'visit', a: pid, b: nation, tone: 1 });
}

// ---------- promises ----------
/** What a promise asks for, as a number to reach (or stay under), and where it stands now. */
export function pledgeState(s: GameState, p: Player, kind: PledgeKind, goal?: number): { now: number; goal: number; ok: boolean } {
  switch (kind) {
    case 'food': return { now: p.hunger ?? 0, goal: 0, ok: !p.hunger };
    case 'prices': { const now = r1(finOf(p).inflation ?? 2); return { now, goal: 3, ok: now <= 3 }; }
    case 'growth': { const now = r1(finOf(p).gdp), g = goal ?? r1(now * 1.1); return { now, goal: g, ok: now >= g }; }
    case 'power': { const now = r1(capacityOf(s, p)), g = r1(energyDemand(p)); return { now, goal: g, ok: now >= g }; }
    case 'homes': { const now = cityTotal(s, p.id), g = goal ?? now + 3; return { now, goal: g, ok: now >= g }; }
    case 'peace': return { now: 0, goal: 0, ok: true };
  }
}
/** What people ask for right now: keeping such a promise is worth more. */
export function wanted(s: GameState, p: Player, kind: PledgeKind) {
  const q = societyOf(p), f = finOf(p);
  switch (kind) {
    case 'food': return !!p.hunger;
    case 'prices': return (f.inflation ?? 2) >= 4;
    case 'growth': return f.prevGdp > 0 && f.gdp < f.prevGdp * 0.99;
    case 'power': return capacityOf(s, p) < energyDemand(p);
    case 'homes': return false;
    case 'peace': return q.weariness >= 12;
  }
}
export function pledgeBlock(s: GameState, p: Player, kind: PledgeKind): string | null {
  const l = p.soc?.leader;
  if (!s.phase.startsWith('econ_')) return 'The leader acts in the economic phase';
  if (l?.pledges?.some((x) => x.kind === kind)) return 'Already promised';
  if ((l?.pledges?.length ?? 0) >= PLEDGE_MAX) return 'Two promises at a time';
  if ((l?.record ?? []).some((x) => x.kind === kind && s.turn - x.turn < PLEDGE_TURNS)) return 'You promised this recently';
  if (kind === 'peace' ? !wanted(s, p, kind) : kind !== 'growth' && kind !== 'homes' && pledgeState(s, p, kind).ok) return 'Nobody is asking for this now';
  return null;
}
export const pledgeWorth = (want: boolean) => ({ now: want ? 3 : 1.5, kept: want ? 8 : 5, charm: want ? 8 : 5, broken: -7, brokenCharm: -9 });
export function pledge(s: GameState, pid: string, kind: PledgeKind) {
  check(PLEDGES.includes(kind), 'Unknown promise');
  const p = getPlayer(s, pid), l = leaderOf(societyOf(p)), no = pledgeBlock(s, p, kind);
  check(!no, no ?? '');
  const want = wanted(s, p, kind);
  (l.pledges ??= []).push({ kind, turn: s.turn, due: s.turn + PLEDGE_TURNS, goal: pledgeState(s, p, kind).goal, held: 0, ...(want ? { want } : {}) });
  like(p, pledgeWorth(want).now);
  log(s, `📣 ${p.name} made a promise: ${PLEDGE_NAME[kind]}.`);
  news(s, { kind: 'pledge', a: pid, tone: 1, tag: `made.${kind}` });
}
function settle(s: GameState, p: Player, kind: PledgeKind, kept: boolean) {
  const l = leaderOf(societyOf(p)), x = l.pledges?.find((y) => y.kind === kind);
  if (!x) return;
  l.pledges = l.pledges!.filter((y) => y !== x);
  const w = pledgeWorth(!!x.want);
  like(p, kept ? w.kept : w.broken); charm(p, kept ? w.charm : w.brokenCharm); steady(p, kept ? 2 : -2, 'pledge');
  (l.record ??= []).push({ kind, turn: s.turn, kept });
  if (l.record.length > 10) l.record.splice(0, l.record.length - 10);
  log(s, kept ? `✅ ${p.name} kept its promise: ${PLEDGE_NAME[kind]}.` : `💢 ${p.name} broke its promise: ${PLEDGE_NAME[kind]}.`);
  news(s, { kind: 'pledge', a: p.id, tone: kept ? 2 : -2, tag: `${kept ? 'kept' : 'broken'}.${kind}` });
}

/** An attack on another nation: fresh words of peace turn against the speaker. Striking back is not held against anyone. */
export function brokePeace(s: GameState, p: Player, victim: string) {
  const l = p.soc?.leader;
  if (!l || (p.attackedBy?.[victim] ?? -99) >= s.turn - PEACE_WORD) return;
  if (l.calm !== undefined && s.turn - l.calm < PEACE_WORD) { const k = l.mild ? 0.5 : 1; charm(p, -10 * k); like(p, -5 * k); }
  l.calm = undefined; delete l.mild;
  settle(s, p, 'peace', false);
}

/** Once a turn, before opinion is counted: promises come due, and fame fades. */
export function leaderTurn(s: GameState, p: Player, lost: number) {
  const q = societyOf(p), l = q.leader;
  if (!l) return;
  for (const x of [...(l.pledges ?? [])]) {
    const ok = pledgeState(s, p, x.kind, x.goal).ok;
    x.held = ok ? (x.held ?? 0) + 1 : 0;
    const instant = x.kind === 'growth' || x.kind === 'homes', steadyKind = x.kind === 'food' || x.kind === 'prices' || x.kind === 'power';
    if ((instant && ok) || (steadyKind && x.held >= 2) || (x.kind === 'peace' && s.turn >= x.due)) settle(s, p, x.kind, true);
    else if (s.turn >= x.due) settle(s, p, x.kind, false);
  }
  const f = finOf(p);
  if (l.boast !== undefined && f.prevGdp > 0 && f.gdp < f.prevGdp * 0.97) charm(p, l.boastMild ? -2 : -4);   // promised better days, and things got worse
  l.boast = undefined; delete l.boastMild;
  charm(p, (50 - l.charm) * 0.05 - Math.min(3, lost * 1.5) - (p.hunger ? 1 : 0));
}
/** Points of opinion the leader adds every turn. */
export function leaderDrivers(p: Player) {
  const l = p.soc?.leader;
  return { charm: ((l?.charm ?? 50) - 50) * 0.2, hope: (l?.pledges?.length ?? 0) * 1.5 };
}
export function electionDay(p: Player, won: boolean) {
  const q = societyOf(p);
  if (won) charm(p, 3); else q.leader = { charm: 50 };   // a new face, with nothing promised yet
}
