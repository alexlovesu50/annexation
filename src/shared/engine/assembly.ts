/** The World Assembly, diplomacy and the world around the nations.
 *  - The Assembly meets every SESSION_EVERY turns, during the economic phase. Each nation may table one resolution;
 *    nations vote (weighted by influence) and may speak. Resolutions are decided when the purchasing step ends.
 *  - Relations between nations warm with trade, aid, embassies and shared votes, and sour with attacks and denunciations.
 *  - Pollution builds up from oil and industry; epidemics break out and spread. Both are subjects for the Assembly.
 *  - Great works of art add culture, tourism and influence. */
import { rand } from '../rng';
import { has } from '../tech';
import type { ArtKind, GameState, Player, Proposal, ResolutionKind, Vote } from '../types';
import { activeHumans, check, getPlayer, log, money, newId, news, pay, payNominal, priceOf, systemChat } from './helpers';
import { onPath, worksLeft } from '../paths';
import { rememberAttack } from './paths';
import { charm } from './leader';
import { LANDMARK_NAME, landmarkSite, landmarksOf, nextDesign } from '../landmarks';
import { finOf, fx, nominalGdp, stabilityOf, steady } from './finance';
import {
  ACCORD_SHARES, ART, RESOLUTIONS, adjustRelation, cooperationPartners, artCost, hasEmbassy, inForce, relationBaseline, relationOf, sanctioned, tourismOf, votesOf,
} from './worldrules';

export const SESSION_EVERY = 2;
export const ARMS_LIMIT = 3;
/** The Security Council is founded at the first session from this turn: the nations with the most Assembly votes take permanent seats. */
export const COUNCIL_FROM = 10;
/** A nuclear strike can be brought before the Assembly for this many turns; the first session after it does so by itself. */
export const STRIKE_MEMORY = 12;
const CENSURE_SANCTIONS = 6;
export const strikesOf = (s: GameState, pid: string) => (s.assembly?.strikes ?? []).filter((x) => x.by === pid && x.turn >= s.turn - STRIKE_MEMORY);
/** It answered a nuclear attack on itself. */
export const struckFirst = (s: GameState, pid: string) => { const own = strikesOf(s, pid)[0]; return !!own && (s.assembly?.strikes ?? []).some((x) => x.victim === pid && x.by !== pid && x.turn <= own.turn && x.turn >= own.turn - STRIKE_MEMORY && s.assembly!.strikes!.indexOf(x) < s.assembly!.strikes!.indexOf(own)); };
export const councilSeats = (n: number) => (n >= 5 ? 3 : 2);
export const councilOf = (s: GameState) => s.assembly?.council ?? [];
export const onCouncil = (s: GameState, pid: string) => councilOf(s).includes(pid);
const EMBASSY_COST = { dev: 6 };

export function assemblyOf(s: GameState) {
  s.assembly ??= { proposals: [], active: [], history: [] };
  return s.assembly;
}
export function worldOf(s: GameState) {
  s.world ??= { pollution: 10 };
  return s.world;
}
export const sessionTurn = (turn: number) => turn >= 2 && turn % SESSION_EVERY === 0;
export const sessionOpen = (s: GameState) => sessionTurn(s.turn) && s.phase.startsWith('econ_');
export const nextSession = (s: GameState) => { let t = Math.max(2, s.turn); while (!sessionTurn(t) || (t === s.turn && !sessionOpen(s) && s.phase !== 'lobby')) t++; return t; };
const nameOf = (s: GameState, id?: string) => s.players.find((x) => x.id === id)?.name ?? '?';
const nations = (s: GameState) => activeHumans(s);

// ---------- the Assembly ----------
export function propose(s: GameState, pid: string, kind: ResolutionKind, target?: string, share?: number) {
  check(sessionOpen(s), `The World Assembly meets on turn ${nextSession(s)}`);
  const spec = RESOLUTIONS[kind];
  check(spec, 'Unknown resolution');
  const a = assemblyOf(s);
  check(!a.proposals.some((x) => x.by === pid), 'You have already tabled a resolution this session');
  if (spec.target) {
    check(target, 'Choose a nation');
    const t = getPlayer(s, target!);
    check(t.alive && !t.isIndependent, 'That nation is gone');
    if (spec.target === 'nation') check(target !== pid, 'Choose another nation');
  } else target = undefined;
  check(!a.proposals.some((x) => x.kind === kind && x.target === target), 'That is already on the agenda');
  check(!inForce(s, kind, target), 'That resolution is already in force');
  if (kind === 'council_seat') { check(!!s.assembly?.council, `The Security Council is founded at the first session from turn ${COUNCIL_FROM}`); check(!onCouncil(s, target!), 'Already a permanent member'); check(!inForce(s, 'nuclear_censure', target), 'Barred from the Security Council for using a nuclear weapon'); }
  if (kind === 'nuclear_censure') check(strikesOf(s, target!).length > 0, 'That nation has not used a nuclear weapon lately');
  if (kind === 'global_vaccination') check(Object.keys(worldOf(s).epidemic?.cases ?? {}).length > 0, 'There is no epidemic to fight');
  check(share === undefined || (kind === 'reserve_currency' && target === pid && ACCORD_SHARES.includes(share)), 'You cannot promise that');
  const p: Proposal = { ...(share ? { share } : {}), id: newId(s, 'r'), kind, by: pid, target, turn: s.turn, votes: { [pid]: 'yes' }, speeches: [] };
  a.proposals.push(p);
  log(s, `🏛 ${nameOf(s, pid)} tabled a resolution: ${spec.name}${target ? ` (${nameOf(s, target)})` : ''}.`);
}

export function vote(s: GameState, pid: string, proposalId: string, v: Vote, speech?: string) {
  check(sessionOpen(s), 'The World Assembly is not in session');
  const p = assemblyOf(s).proposals.find((x) => x.id === proposalId);
  check(p, 'No such resolution');
  check(v === 'yes' || v === 'no' || v === 'abstain', 'Vote yes, no or abstain');
  check(!(p!.by === pid && v !== 'yes'), 'You must support your own resolution');
  check(!(RESOLUTIONS[p!.kind].judged && p!.target === pid && v !== 'abstain'), 'The accused may speak but not vote');
  p!.votes[pid] = v;
  const text = (speech ?? '').trim().slice(0, 240);
  if (text) {
    p!.speeches = p!.speeches.filter((x) => x.by !== pid);
    p!.speeches.push({ by: pid, stance: v, text });
  }
}

/** What the issuer pays a turn (in its own money), and what each of `n` members receives (in `to`'s money). */
export const accordDue = (host: Player, share = 0) => money(Math.min(Math.max(0, host.res.dev), nominalGdp(host) * share));
export const accordGain = (host: Player, to: Player, share: number | undefined, n: number) => money((nominalGdp(host) * (share ?? 0)) / Math.max(1, n) * fx(host, to));

/** Weighted tally. A resolution passes with more yes than no, and yes worth at least 40% of all votes in the hall;
 *  a grand one (the reserve currency) needs two thirds of all votes, and nobody can veto it. */
export function tally(s: GameState, p: Proposal) {
  let yes = 0, no = 0, total = 0;
  const spec = RESOLUTIONS[p.kind];
  for (const n of nations(s)) {
    if (spec.judged && n.id === p.target) continue;
    const w = votesOf(n);
    total += w;
    const v = p.votes[n.id];
    if (v === 'yes') yes += w; else if (v === 'no') no += w;
  }
  const r1 = (x: number) => Math.round(x * 10) / 10;
  const vetoedBy = spec.veto ? councilOf(s).filter((id) => p.votes[id] === 'no') : [];
  const passes = spec.grand ? yes >= total * (2 / 3) : spec.judged ? yes > 0 && yes >= total * (2 / 3) : spec.veto ? !vetoedBy.length && yes >= total * (2 / 3) : yes > no && yes >= total * 0.4;
  return { yes: r1(yes), no: r1(no), total: r1(total), passes, vetoedBy };
}

/** Founding the Security Council, and seats lost under sanctions. */
function councilTurn(s: GameState) {
  const a = assemblyOf(s);
  if (!a.council && s.turn >= COUNCIL_FROM) {
    const all = nations(s).filter((x) => !inForce(s, 'nuclear_censure', x.id));
    a.council = [...all].sort((x, y) => votesOf(y) - votesOf(x) || (y.fin?.gdp ?? 0) - (x.fin?.gdp ?? 0)).slice(0, councilSeats(all.length)).map((x) => x.id);
    log(s, `🏛 The Security Council is founded. Permanent members: ${a.council.map((id) => nameOf(s, id)).join(', ')}.`);
    systemChat(s, `🏛 Security Council founded: ${a.council.map((id) => nameOf(s, id)).join(', ')}.`);
  }
  for (const id of [...(a.council ?? [])]) {
    const p = s.players.find((x) => x.id === id);
    if (!p?.alive || sanctioned(s, id)) { a.council = a.council!.filter((x) => x !== id); if (p) log(s, `🏛 ${p.name} lost its permanent seat on the Security Council.`); }
  }
}

/** End of the purchasing step on a session turn: decide everything on the agenda. */
export function resolveAssembly(s: GameState) {
  const a = assemblyOf(s);
  if (sessionTurn(s.turn)) councilTurn(s);
  a.active = a.active.filter((r) => r.until >= s.turn);
  if (!sessionTurn(s.turn) || !a.proposals.length) { a.proposals = []; return; }
  for (const p of a.proposals) {
    const t = tally(s, p);
    const spec = RESOLUTIONS[p.kind];
    a.history.push({ turn: s.turn, kind: p.kind, by: p.by, target: p.target, passed: t.passes, yes: t.yes, no: t.no });
    // a vote is remembered: siding with the author warms relations, opposing cools them
    for (const [id, v] of Object.entries(p.votes)) {
      if (id === p.by) continue;
      if (p.by === 'assembly') { /* nobody to thank or blame */ } else if (v === 'yes') adjustRelation(s, id, p.by, 3, 'vote'); else if (v === 'no') adjustRelation(s, id, p.by, -3, 'vote');
      if (p.target && p.target !== id && spec.target === 'nation') adjustRelation(s, id, p.target, v === 'yes' ? -8 : v === 'no' ? 4 : 0, 'vote');
    }
    const what = `${spec.name}${p.target ? ` (${nameOf(s, p.target)})` : ''}`;
    if (!t.passes) { log(s, t.vetoedBy?.length ? `🏛 ${what} was vetoed by ${t.vetoedBy.map((id) => nameOf(s, id)).join(', ')}.` : `🏛 The Assembly rejected ${what}: ${t.yes} for, ${t.no} against.`); continue; }
    log(s, `🏛 The Assembly adopted ${what}: ${t.yes} for, ${t.no} against.`);
    const author = s.players.find((x) => x.id === p.by);
    if (author) charm(author, 3);
    systemChat(s, `🏛 Resolution adopted: ${what}. ${spec.text}`);
    if (p.kind === 'reserve_currency') a.active = a.active.filter((r) => r.kind !== 'reserve_currency');   // one reserve currency at a time
    a.active.push({ id: p.id, kind: p.kind, by: p.by, target: p.target, from: s.turn, until: s.turn + spec.turns,
      ...(p.kind === 'reserve_currency' ? { share: p.share ?? 0, members: nations(s).filter((n) => n.id !== p.target && p.votes[n.id] === 'yes').map((n) => n.id) } : {}) });
    adopt(s, p);
  }
  a.proposals = [];
  if (a.history.length > 40) a.history.splice(0, a.history.length - 40);
}

function adopt(s: GameState, p: Proposal) {
  const target = p.target ? s.players.find((x) => x.id === p.target) : undefined;
  switch (p.kind) {
    case 'world_expo':
      if (target) { const fee = money(Math.min(target.res.dev, 8 * priceOf(target))); target.res.dev = money(target.res.dev - fee); }
      break;
    case 'olympics':
      if (target) { target.culture = (target.culture ?? 0) + 10; steady(target, 5, 'games'); }
      break;
    case 'global_vaccination':
      for (const n of nations(s)) {
        n.res.dev = money(Math.max(0, n.res.dev - 3 * priceOf(n)));
        steady(n, 3, 'health');
      }
      if (s.world) s.world.epidemic = undefined;
      break;
    case 'council_seat':
      if (target && !onCouncil(s, target.id)) { assemblyOf(s).council = [...councilOf(s), target.id]; news(s, { kind: 'council', a: target.id, tone: 1 }); }
      break;
    case 'nuclear_censure':
      if (target) {
        const a = assemblyOf(s), seat = onCouncil(s, target.id);
        if (seat) { a.council = councilOf(s).filter((x) => x !== target.id); log(s, `🏛 ${target.name} lost its permanent seat on the Security Council.`); }
        a.active = a.active.filter((r) => !(r.kind === 'sanctions' && r.target === target.id && r.until < s.turn + CENSURE_SANCTIONS));
        if (!sanctioned(s, target.id)) a.active.push({ id: newId(s, 'r'), kind: 'sanctions', by: 'assembly', target: target.id, from: s.turn, until: s.turn + CENSURE_SANCTIONS });
        news(s, { kind: 'censure', a: target.id, tone: -1, tag: seat ? 'seat' : undefined });
      }
      break;
    case 'condemn_aggression':
      if (target) steady(target, -10, 'censure');
      break;
  }
}

/** A nuclear weapon was used in anger: the world will not forget. */
export function recordStrike(s: GameState, by: string, victim?: string) {
  const a = assemblyOf(s);
  a.strikes = [...(a.strikes ?? []).filter((x) => x.turn >= s.turn - STRIKE_MEMORY * 2), { by, victim, turn: s.turn }];
}
/** A session opens: every nation that used a nuclear weapon since the last one is brought before it. */
export function tableStrikes(s: GameState) {
  if (!sessionTurn(s.turn)) return;
  const a = s.assembly;
  for (const x of a?.strikes ?? []) {
    if (x.tabled) continue;
    x.tabled = true;
    const who = s.players.find((p) => p.id === x.by);
    if (!who?.alive || inForce(s, 'nuclear_censure', x.by) || a!.proposals.some((p) => p.kind === 'nuclear_censure' && p.target === x.by)) continue;
    a!.proposals.push({ id: newId(s, 'r'), kind: 'nuclear_censure', by: 'assembly', target: x.by, turn: s.turn, votes: {}, speeches: [] });
    systemChat(s, `🏛 ${who.name} stands before the World Assembly for using a nuclear weapon. Vote this turn.`);
  }
}

/** A nuclear weapon was fired: under the treaty, sanctions follow automatically. */
export function nuclearViolation(s: GameState, pid: string) {
  if (!inForce(s, 'nuclear_test_ban') || sanctioned(s, pid)) return;
  const a = assemblyOf(s);
  a.active.push({ id: newId(s, 'r'), kind: 'sanctions', by: 'assembly', target: pid, from: s.turn, until: s.turn + 8 });
  for (const n of nations(s)) adjustRelation(s, n.id, pid, -25, 'nuclear');
  systemChat(s, `🏛 ${nameOf(s, pid)} broke the Non-Proliferation Treaty: it is under sanctions for 8 turns.`);
}

// ---------- income effects ----------
/** Multiplier on money income from the world: sanctions, free trade, epidemics, renewables. */
export function worldDevFactor(s: GameState, p: Player) {
  let k = 1;
  if (sanctioned(s, p.id)) k *= onPath(p, 'self') ? 1 : 0.8;
  else if (inForce(s, 'free_trade')) k *= 1.04;
  if (has(p, 'renewable_energy')) k *= 1.05;
  k *= 1 + 0.03 * Math.min(3, cooperationPartners(s, p.id));
  if (s.world?.epidemic?.cases[p.id] !== undefined) k *= has(p, 'public_health') ? 0.92 : 0.85;
  return k;
}
export const worldOilFactor = (s: GameState) => (inForce(s, 'climate_accord') ? 0.85 : 1);
/** Pollution spoils harvests above 30. */
export const worldGrainFactor = (s: GameState) => 1 - Math.max(0, (s.world?.pollution ?? 0) - 30) / 140;

// ---------- the turn ----------
/** After income and finance: relations drift, resolutions take effect, pollution and epidemics move, tourism pays. */
export function worldTurn(s: GameState) {
  const all = nations(s);
  const w = worldOf(s);
  const events: string[] = [];
  for (const p of all) p.boughtUnits = 0;

  // last turn's battles: attackers lose the goodwill of their victims (and of everyone, during an Olympic truce)
  const seen = new Set<string>();
  for (const b of s.battles) {
    const att = s.players.find((x) => x.id === b.attacker), def = s.players.find((x) => x.id === b.defender);
    if (!att || att.isIndependent || !def || def.isIndependent || seen.has(att.id + def.id)) continue;
    seen.add(att.id + def.id);
    adjustRelation(s, att.id, def.id, -12, 'attack');
    rememberAttack(s, att.id, def.id);
    if (inForce(s, 'olympics') && !seen.has('olympic' + att.id)) {
      seen.add('olympic' + att.id);
      steady(att, -8, 'truce');
      for (const n of all) adjustRelation(s, n.id, att.id, -10, 'truce');
      events.push(`${att.name} broke the Olympic truce.`);
    }
  }
  // relations settle toward their baseline
  for (const a of all) for (const b of all) {
    if (a.id >= b.id) continue;
    const r = relationOf(s, a.id, b.id), base = relationBaseline(s, a, b) + (inForce(s, 'cultural_exchange') ? 5 : 0);
    adjustRelation(s, a.id, b.id, Math.round((base - r) * 0.08), 'time');
  }

  // resolutions in force
  const active = assemblyOf(s).active.filter((r) => r.until >= s.turn);
  for (const r of active) {
    const host = r.target ? s.players.find((x) => x.id === r.target && x.alive) : undefined;
    switch (r.kind) {
      case 'world_expo':
        if (host) { host.culture = (host.culture ?? 0) + 3; host.res.dev = money(host.res.dev + 2 * priceOf(host)); steady(host, 1, 'games'); }
        break;
      case 'cultural_exchange':
        for (const p of all) {
          const peace = all.filter((o) => o.id !== p.id && !s.battles.some((b) => (b.attacker === p.id && b.defender === o.id) || (b.attacker === o.id && b.defender === p.id))).length;
          p.culture = (p.culture ?? 0) + peace;
        }
        break;
      case 'reforestation':
        for (const p of all) p.res.dev = money(Math.max(0, p.res.dev - 1.5 * priceOf(p)));
        w.pollution = Math.max(0, w.pollution - 3);
        break;
      case 'pandemic_preparedness':
        for (const p of all) p.res.dev = money(Math.max(0, p.res.dev - priceOf(p)));
        break;
      case 'reserve_currency': {
        const members = all.filter((x) => r.members?.includes(x.id)), due = host ? accordDue(host, r.share) : 0;
        if (!host || !members.length || due <= 0) break;
        host.res.dev = money(host.res.dev - due);
        for (const p of members) p.res.dev = money(p.res.dev + (due / members.length) * fx(host, p));
        break;
      }
      case 'development_fund': {
        const sorted = [...all].sort((a, b) => finOf(b).gdp - finOf(a).gdp);
        const half = Math.floor(sorted.length / 2);
        const rich = sorted.slice(0, half), poor = sorted.slice(sorted.length - half);
        let pot = 0;
        for (const p of rich) { const fee = money(Math.min(p.res.dev, finOf(p).gdp * priceOf(p) * 0.04)); p.res.dev = money(p.res.dev - fee); pot += fee; }
        for (const p of poor) p.res.dev = money(p.res.dev + pot / Math.max(1, poor.length));
        break;
      }
    }
  }

  // tourism from great works
  for (const p of all) { const t = tourismOf(s, p); if (t) p.res.dev = money(p.res.dev + t * priceOf(p)); }

  // pollution: oil burned and industry, less with renewables and the climate accord; nature recovers slowly
  let emit = 0;
  for (const p of all) emit += ((finOf(p).lastOil ?? 0) * 0.02 + (p.energy?.last?.oilBurned ?? 0) * 0.03 + (has(p, 'industrialization') ? 0.25 : 0)) * (has(p, 'renewable_energy') ? 0.4 : 1);
  if (inForce(s, 'climate_accord')) emit *= 0.5;
  w.pollution = Math.round(Math.max(0, Math.min(100, w.pollution + emit - w.pollution * 0.045)) * 10) / 10;
  if (w.pollution > 50 && rand(s) < w.pollution / 400) {
    const p = all[Math.floor(rand(s) * all.length)];
    if (p) {
      steady(p, -5, 'climate');
      p.res.grain = Math.floor(p.res.grain * 0.75);
      events.push(`A climate disaster struck ${p.name}: harvests lost and people shaken.`);
    }
  }
  if (w.pollution > 60) for (const p of all) steady(p, -1, 'climate');

  // epidemics
  const prepared = inForce(s, 'pandemic_preparedness') ? 0.5 : 1;
  const ep = w.epidemic;
  if (!ep) {
    const chance = (0.02 + w.pollution / 1500 + (s.battles.length ? 0.015 : 0)) * prepared;
    if (all.length && rand(s) < chance) {
      const p = all[Math.floor(rand(s) * all.length)];
      w.epidemic = { cases: { [p.id]: s.turn } };
      events.push(`🦠 An epidemic broke out in ${p.name}.`);
    }
  } else {
    for (const p of all) {
      const since = ep.cases[p.id];
      if (since === undefined) {
        // spreads to other nations (not to those who already recovered)
        if (ep.recovered?.includes(p.id)) continue;
        if (rand(s) < 0.35 * prepared * (has(p, 'public_health') ? 0.5 : 1)) { ep.cases[p.id] = s.turn; events.push(`🦠 The epidemic reached ${p.name}.`); }
        continue;
      }
      steady(p, has(p, 'public_health') ? -1.5 : -3, 'epidemic');
      if (s.turn - since >= (has(p, 'vaccines') ? 1 : 3)) { delete ep.cases[p.id]; (ep.recovered ??= []).push(p.id); }
    }
    for (const id of Object.keys(ep.cases)) if (!all.some((p) => p.id === id)) delete ep.cases[id];
    if (!Object.keys(ep.cases).length) { w.epidemic = undefined; events.push('The epidemic is over.'); }
  }
  for (const p of all) p.stability = Math.round(stabilityOf(p));
  if (events.length) {
    w.events = [...(w.events ?? []), ...events.map((text) => ({ turn: s.turn, text }))].slice(-20);
    for (const e of events) log(s, e);
  }
}

// ---------- diplomacy (purchasing step) ----------
const inPurchase = (s: GameState) => check(s.phase === 'econ_purchase', 'Diplomacy and the arts happen in the purchasing step');
const otherNation = (s: GameState, pid: string, id: string) => {
  check(id !== pid, 'Choose another nation');
  const o = getPlayer(s, id);
  check(o.alive && !o.isIndependent, 'That nation is gone');
  return o;
};

export const embassyCost = (p: Player) => ({ dev: has(p, 'diplomatic_corps') ? EMBASSY_COST.dev / 2 : EMBASSY_COST.dev });
export function openEmbassy(s: GameState, pid: string, nation: string) {
  inPurchase(s);
  const p = getPlayer(s, pid), o = otherNation(s, pid, nation);
  check(!hasEmbassy(p, nation), 'You already have an embassy there');
  pay(p, embassyCost(p), 'an embassy');
  (p.embassies ??= []).push(nation);
  adjustRelation(s, pid, nation, 10, 'embassy');
  log(s, `${p.name} opened an embassy in ${o.name}.`);
}

export function sendAid(s: GameState, pid: string, nation: string, dev: number) {
  inPurchase(s);
  const p = getPlayer(s, pid), o = otherNation(s, pid, nation);
  check(!sanctioned(s, nation), 'That nation is under sanctions');
  check(Number.isFinite(dev) && dev >= 0.5 && Math.abs(dev * 10 - Math.round(dev * 10)) < 1e-6, 'Send at least 0.5');
  payNominal(p, { dev }, 'aid');
  const real = dev / priceOf(p);
  o.res.dev = money(o.res.dev + real * priceOf(o));
  p.aidGiven = Math.round(((p.aidGiven ?? 0) + real) * 10) / 10;
  adjustRelation(s, pid, nation, Math.min(25, real * 2), 'aid');
  charm(p, Math.min(2, real / 5));
  log(s, `${p.name} sent ${money(dev)} in aid to ${o.name}.`);
}

export function denounce(s: GameState, pid: string, nation: string) {
  inPurchase(s);
  const p = getPlayer(s, pid), o = otherNation(s, pid, nation);
  check((p.denounced?.[nation] ?? -99) < s.turn - 1, 'You denounced them very recently');
  (p.denounced ??= {})[nation] = s.turn;
  adjustRelation(s, pid, nation, -20, 'denounced');
  steady(o, -2, 'denounced');
  log(s, `📢 ${p.name} publicly denounced ${o.name}.`);
}

/** Great works: one a turn, each kind needs its technology. */
export function commissionWork(s: GameState, pid: string, kind: ArtKind, design?: string, tile?: number) {
  inPurchase(s);
  const p = getPlayer(s, pid);
  const spec = ART[kind];
  check(spec, 'Unknown art form');
  check(has(p, spec.needs), `Requires ${spec.needs.replace(/_/g, ' ')}`);
  check(worksLeft(p, s.turn) > 0, onPath(p, 'culture') ? 'Two great works a turn' : 'One great work a turn');
  pay(p, artCost(p, kind), spec.name);
  if (kind === 'architecture') {
    const d = nextDesign(p, design), site = landmarkSite(s, p, tile);
    const nth = landmarksOf(p).filter((w) => w.design === d).length + 1, title = LANDMARK_NAME[d] + (nth > 1 ? ` ${nth}` : '');
    (p.works ??= []).push({ id: newId(s, 'w'), kind, title, turn: s.turn, design: d, ...(site !== null ? { tile: site } : {}) });
    log(s, `🏛 ${p.name} built a landmark: ${title}.`);
    return;
  }
  const n = s.players.reduce((a, x) => a + (x.works ?? []).filter((w) => w.kind === kind).length, 0) + 1;
  const title = `${spec.title} No. ${n}`;
  (p.works ??= []).push({ id: newId(s, 'w'), kind, title, turn: s.turn });
  log(s, `🎨 ${p.name} unveiled a great work: ${title}.`);
}

/** Arms limitation: at most ARMS_LIMIT new units a turn. */
export function countUnitBought(s: GameState, p: Player) {
  if (inForce(s, 'arms_limitation')) check((p.boughtUnits ?? 0) < ARMS_LIMIT, `The Arms Limitation Treaty allows ${ARMS_LIMIT} new units a turn`);
  p.boughtUnits = (p.boughtUnits ?? 0) + 1;
}
