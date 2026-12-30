// The people (design: society). Population ages and grows, migrants arrive where life is better, the public
// judges the government every turn and votes it out every two years, and a long war wears everyone down.
import { rand } from '../rng';
import { has } from '../tech';
import { mingle } from '../people';
import type { GameState, MigrationPolicy, Party, Player, Society } from '../types';
import { activeHumans, check, cityTotal, getPlayer, log, news } from './helpers';
import { finOf, stabilityOf, steady } from './finance';
import { taxMood, taxPull } from './taxes';
import { adjustRelation } from './worldrules';
import { electionDay, leaderDrivers, leaderTurn } from './leader';

/** Turns between elections: three years where losing costs the office, two in games that began before it did. */
export const electionEvery = (s: GameState) => (s.settings.outTurns ? 12 : 8);
/** Turns the loser of an election is out of office in a new game; a caretaker government runs the nation meanwhile. */
export const OUT_TURNS = 3;
export const OUT_OF_OFFICE = 'You lost the election: a new government runs the nation for now.';
/** What the person of this seat may not do just now, and why (the AI that stands in for them is not asked). */
export function heldOut(s: GameState, pid: string, a: { t?: unknown } | null | undefined): string | null {
  return s.phase !== 'gameover' && s.players.find((p) => p.id === pid)?.ousted && a?.t !== 'chat' ? OUT_OF_OFFICE : null;
}
const round = (x: number, d = 2) => Math.round(x * 10 ** d) / 10 ** d;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const PARTIES: Party[] = ['left', 'centre', 'right'];

export function societyOf(p: Player): Society {
  if (!p.soc) {
    const pop = 6 + 3.5 * Math.max(1, p.capitalTile !== null ? 4 : 2);
    p.soc = {
      pop, old: 0.12, base: pop * 0.7, births: 13, migrants: 0, foreign: 0.05,
      immigration: p.botStyle === 'merchant' ? 'open' : p.botStyle === 'dictator' ? 'closed' : 'managed',
      approval: 55, party: PARTIES[(p.seat ?? 0) % 3], nextElection: 9 + (p.seat ?? 0) % 4,
      weariness: 0, press: p.botStyle === 'dictator' ? 20 : p.botStyle === 'expansionist' ? 45 : 70,
    };
  }
  return p.soc;
}
/** People of working age (15-64). */
export const labour = (q: Society) => q.pop * (1 - q.old - 0.18);

/** How society moves income: workers, war weariness, mobilisation, the governing party, a hit on the grid. */
export function societyFactor(p: Player) {
  if (!p.soc) return 1;
  const q = p.soc;
  const work = clamp((labour(q) / Math.max(1, q.base)) ** 0.6, 0.75, 1.25);
  const party = q.party === 'right' ? 1.03 : q.party === 'left' ? 0.98 : 1;
  return work * (1 - q.weariness / 500) * (q.mobilised ? 0.9 : 1) * party * (1 - (p.intel?.gridDown === true ? 0.15 : p.intel?.gridDown || 0));
}

/** Where people want to live: income per head, calm, peace and food. */
export function attraction(p: Player) {
  const q = societyOf(p), f = finOf(p);
  return Math.max(0.01, (f.gdp / Math.max(1, q.pop)) * (stabilityOf(p) / 60) * (1 - q.weariness / 150) * (p.hunger ? 0.6 : 1) * taxPull(p));
}
const openness: Record<MigrationPolicy, number> = { open: 1, managed: 0.4, closed: 0 };

/** Last turn's fighting for a nation: battles fought and lost. */
function fighting(s: GameState, id: string) {
  let fought = 0, lost = 0;
  for (const b of s.battles) {
    if (b.attacker !== id && b.defender !== id) continue;
    fought++;
    if (b.result?.loser === id) lost++;
  }
  return { fought, lost };
}

/** What the public thinks, and why (points on a 0-100 scale). */
/** Above this a free press can be whipped into a frenzy: (press − 85)/30 chance a turn of −3 stability and an angry public. */
export const PRESS_AGITATION = 85;
export function approvalDrivers(s: GameState, p: Player) {
  const q = societyOf(p), f = finOf(p);
  const growth = f.prevGdp > 0 ? (f.gdp - f.prevGdp) / f.prevGdp : 0;
  const { fought, lost } = fighting(s, p.id);
  const near = q.nextElection - s.turn <= 1;
  return {
    stability: (stabilityOf(p) - 60) * 0.35,
    prices: -Math.max(0, (f.inflation ?? 2) - 2) * 2.2,
    growth: clamp(growth * 100 * 1.2, -12, 10),
    war: -q.weariness * 0.3 - lost * 3 + (fought && !lost ? 2 : 0),
    hunger: p.hunger ? -8 : 0,
    migration: -Math.max(0, q.foreign - 0.1) * 60 * (q.party === 'right' ? 1.4 : 1),
    media: (q.press < 40 ? (40 - q.press) * 0.2 : 0) - (q.repress ?? 0) * 0.25 - (q.frenzy === s.turn ? 5 : 0),
    mobilised: q.mobilised ? -3 : 0,
    season: near ? -2 : 0,
    taxes: taxMood(p),
    ...leaderDrivers(p),
  };
}

/** Once a turn, after the harvest: people, migrants, opinion, elections, war weariness. */
export function societyTurn(s: GameState) {
  const all = activeHumans(s);
  for (const p of s.players) if (!p.alive) p.ousted = undefined;   // no country left to be kept from
  // a society that starts in a game already under way votes in a year or two, not at once
  for (const p of all) if (!p.soc) { societyOf(p).nextElection = Math.max(societyOf(p).nextElection, s.turn + electionEvery(s) / 2 + ((p.seat ?? 0) % 4)); }
  // migration: people move from where life is worse to where it is better (and refugees flee war and hunger)
  const flows = new Map<string, number>();
  for (const p of all) {
    const q = p.soc!;
    const k = openness[q.immigration];
    if (!k) continue;
    const ap = attraction(p);
    for (const o of all) {
      if (o.id === p.id) continue;
      const gap = Math.max(0, ap - attraction(o)) / ap;
      const refugees = (o.soc!.weariness > 40 || o.hunger ? 0.006 : 0);
      const n = o.soc!.pop * (0.003 * gap + refugees) * k;
      if (n <= 0) continue;
      flows.set(p.id, (flows.get(p.id) ?? 0) + n);
      flows.set(o.id, (flows.get(o.id) ?? 0) - n);
    }
  }
  for (const p of all) {
    const q = p.soc!, f = finOf(p);
    // territory lost or won takes or brings its people
    const cities = cityTotal(s, p.id);
    if (q.cities !== undefined && q.cities !== cities) q.pop *= (cities + 3) / (q.cities + 3);
    q.cities = cities;
    // births and deaths (per 1000 a year), ageing
    q.births = round(clamp(14 - 25 * (q.old - 0.12) + (stabilityOf(p) - 60) / 8 - (p.hunger ? 5 : 0) + (q.party === 'left' ? 1 : 0), 5, 25), 1);
    const deaths = 6 + q.old * 30 + (s.world?.epidemic?.cases[p.id] !== undefined ? (has(p, 'vaccines') ? 1 : 3) : 0);
    const net = flows.get(p.id) ?? 0;
    q.migrants = round(net, 3);
    const before = q.pop;
    q.pop = Math.max(0.5, q.pop * (1 + (q.births - deaths) / 4000) + net);
    if (net > 0) q.foreign = (q.foreign * before + net) / q.pop;
    q.foreign = clamp(q.foreign * 0.995, 0, 0.6);
    mingle(q);
    q.old = clamp(q.old + 0.0025 - (q.births - 10) * 0.00025 - Math.max(0, net / q.pop) * 0.6 + (has(p, 'public_health') ? 0.0005 : 0), 0.05, 0.4);
    q.pop = round(q.pop, 3); q.old = round(q.old, 4); q.foreign = round(q.foreign, 4);

    // war weariness
    const { fought, lost } = fighting(s, p.id);
    q.weariness = fought || (f.cityLoss ?? 0) > 0
      ? q.weariness + 4 * fought + 6 * lost + 3 * (f.cityLoss ?? 0)
      : q.weariness * 0.8;
    if (q.mobilised) q.weariness += 1.5;
    q.weariness = round(clamp(q.weariness, 0, 100), 1);
    if (q.weariness > 30) steady(p, -(q.weariness - 30) / 25, 'war');
    if (q.party === 'left') steady(p, 0.5, 'party');
    if (q.party === 'right') steady(p, -0.3, 'party');
    if (q.foreign > 0.15) steady(p, -(q.foreign - 0.15) * 10, 'migration');
    // the press: above PRESS_AGITATION a free press can whip up the public; crackdowns hurt by how hard they are, and linger
    if (q.press > PRESS_AGITATION && rand(s) < (q.press - PRESS_AGITATION) / 30) {
      q.frenzy = s.turn;
      steady(p, -3, 'frenzy');
      news(s, { kind: 'frenzy', a: p.id, tone: -1 });
    }
    if ((q.repress ?? 0) > 0) { steady(p, -q.repress! / 20, 'press'); q.repress = q.repress! < 1 ? 0 : round(q.repress! * 0.5, 1); }
    p.stability = Math.round(stabilityOf(p));
    if (q.weariness >= 50 && fought) news(s, { kind: 'protest', a: p.id, n: Math.round(q.weariness), tone: -2 });

    // opinion
    leaderTurn(s, p, lost);
    const d = approvalDrivers(s, p);
    q.drivers = Object.fromEntries(Object.entries(d).map(([k, v]) => [k, round(v, 1)]));
    const target = clamp(52 + Object.values(d).reduce((a, b) => a + b, 0), 5, 95);
    q.approval = round(clamp(q.approval + (target - q.approval) * 0.35, 0, 100), 1);
    // a trusted government keeps the peace; a despised one loses the streets
    steady(p, clamp((q.approval - 50) / 25, -1.5, 1), 'approval'); p.stability = Math.round(stabilityOf(p));
    if (p.intel?.gridDown) p.intel.gridDown = undefined;

    // out of office long enough: the voters give the old government another chance
    if (p.ousted && s.turn >= p.ousted.until) {
      p.ousted = undefined;
      if (!p.isBot) { p.botMemory = undefined; news(s, { kind: 'comeback', a: p.id, tone: 1 }); }
      log(s, `🗳 ${p.name} is back in office.`);
    }
    // elections
    if (s.turn >= q.nextElection) election(s, p);
    (q.hist ??= []).push({ turn: s.turn, pop: q.pop, approval: q.approval, weariness: q.weariness, old: q.old });
    if (q.hist.length > 40) q.hist.splice(0, q.hist.length - 40);
  }
  // the turn's economy for the papers
  for (const p of all) {
    const f = finOf(p);
    const g = f.prevGdp > 0 ? (f.gdp - f.prevGdp) / f.prevGdp : 0;
    if (Math.abs(g) >= 0.06) news(s, { kind: 'gdp', a: p.id, n: Math.round(g * 1000) / 10, tone: g > 0 ? 1 : -1 });
    if ((f.inflation ?? 0) >= 6) news(s, { kind: 'inflation', a: p.id, n: Math.round((f.inflation ?? 0) * 10) / 10, tone: -1 });
    if (p.hunger) news(s, { kind: 'hunger', a: p.id, tone: -2 });
    if (Math.abs(p.soc!.migrants) >= 0.15) news(s, { kind: 'migration', a: p.id, n: Math.round(p.soc!.migrants * 100) / 100, tone: 0 });
  }
}

function election(s: GameState, p: Player) {
  const q = p.soc!;
  const out = s.settings.outTurns ?? 0;
  q.nextElection = s.turn + electionEvery(s);
  const rigged = q.press < 25;
  const share = rigged ? 88 + rand(s) * 8 : clamp(q.approval + (rand(s) - 0.5) * 12, 10, 90);
  const won = rigged || share >= 50;
  const was = q.party;
  if (!won) {
    // the opposition takes over: from the centre, whichever side is further from the old government's mistakes
    q.party = was === 'centre' ? (q.weariness > 30 || (finOf(p).inflation ?? 0) > 5 ? 'left' : 'right') : was === 'left' ? (rand(s) < 0.6 ? 'right' : 'centre') : (rand(s) < 0.6 ? 'left' : 'centre');
    q.approval = 60;
    steady(p, -4, 'election');
    if (out) p.ousted = { from: s.turn, until: s.turn + out };
    log(s, `🗳 ${p.name}: the government lost the election (${share.toFixed(0)}%). The ${q.party} opposition takes power.`);
  } else {
    if (rigged) {
      // the sure way to stay in office has its price: at home, and with every nation whose press is free to say so
      steady(p, out ? -8 : -3, 'election');
      if (out) for (const o of activeHumans(s)) if (o.id !== p.id && (o.soc?.press ?? 70) >= 50) adjustRelation(s, p.id, o.id, -5, 'rigged');
    }
    q.approval = Math.min(100, q.approval + 4);
    log(s, `🗳 ${p.name}: the ${was} government was ${rigged ? 'declared re-elected' : 're-elected'} (${share.toFixed(0)}%).`);
  }
  electionDay(p, won);
  (q.elections ??= []).push({ turn: s.turn, party: q.party, share: round(share, 1), won, ...(rigged ? { rigged } : {}) });
  news(s, { kind: 'election', a: p.id, n: Math.round(share), tone: won ? 1 : -1, tag: rigged ? 'rigged' : won ? was : `${was}>${q.party}` });
}

// ---------- policies ----------
const econ = (s: GameState) => check(s.phase.startsWith('econ_'), 'Policies are set in the economic phase');
export function setImmigration(s: GameState, pid: string, policy: MigrationPolicy) {
  econ(s);
  check(policy in openness, 'Unknown policy');
  const p = getPlayer(s, pid), q = societyOf(p);
  if (q.immigration === policy) return;
  q.immigration = policy;
  log(s, `${p.name} set its borders to ${policy} immigration.`);
  news(s, { kind: 'immigration', a: pid, tone: 0, tag: policy });
}
export function setPress(s: GameState, pid: string, level: number) {
  econ(s);
  check(Number.isFinite(level) && level >= 0 && level <= 100, 'Press freedom is 0-100');
  const p = getPlayer(s, pid), q = societyOf(p);
  const was = q.press;
  q.press = Math.round(level);
  // any crackdown shakes the country, by how hard it is (not how low the press ends up), and the shock lingers
  const cut = was - q.press;
  if (cut > 0) {
    steady(p, -Math.round(cut / 5), 'press');
    q.repress = (q.repress ?? 0) + cut;
    q.approval = Math.max(0, q.approval - cut / 4);
    if (cut >= 5) news(s, { kind: 'censorship', a: pid, n: q.press, tone: -1 });
  }
}
export function setMobilisation(s: GameState, pid: string, on: boolean) {
  econ(s);
  const p = getPlayer(s, pid), q = societyOf(p);
  if (!!q.mobilised === on) return;
  q.mobilised = on || undefined;
  if (on) q.approval = Math.max(0, q.approval - 3);
  log(s, on ? `📯 ${p.name} ordered a general mobilisation.` : `${p.name} stood down its mobilisation.`);
  news(s, { kind: 'mobilise', a: pid, tone: on ? -1 : 1, tag: on ? 'on' : 'off' });
}
