/** AI nations in the World Assembly and in diplomacy: they table resolutions that suit their temperament,
 *  vote by self-interest and friendship (with a short speech), open embassies, send aid, denounce rivals
 *  and commission great works. */
import { worksLeft } from '../paths';
import { accordGain, onCouncil, strikesOf, struckFirst } from '../engine/assembly';
import { TECH_WIN, hegemony } from '../engine/victory';
import { nearWin } from './comeback';
import type { Action, ArtKind, BotStyle, GameState, Player, Proposal, ResolutionKind, Vote } from '../types';
import { has, techCount } from '../tech';
import { canPay, priceOf } from '../engine/helpers';
import { debtOf, finOf, nominalGdp, stabilityOf } from '../engine/finance';
import { sessionOpen, embassyCost, worldOf, assemblyOf } from '../engine/assembly';
import { ART, ART_ORDER, RESOLUTIONS, artCost, allied, hasEmbassy, inForce, relationOf } from '../engine/worldrules';
import { memoryOf, strength, styleOf, whim } from './personality';

const alive = (s: GameState) => s.players.filter((x) => x.alive && !x.isIndependent);
const attackedBy = (s: GameState, p: Player, o: string) => (memoryOf(p).grudges[o] ?? -99) >= s.turn - 3;
const aggressor = (s: GameState, o: string) => s.battles.some((b) => b.attacker === o && !s.players.find((x) => x.id === b.defender)?.isIndependent);
/** Testing alarms the neighbours before the first weapon is built. */
const goesNuclear = (s: GameState, id: string) => hasNukes(s, id) || (s.players.find((p) => p.id === id)?.warhead?.tests ?? 0) > 0;
const hasNukes = (s: GameState, id: string) => Object.values(s.nukes).some((n) => n.owner === id);

/** How much this AI likes a resolution (positive: vote yes). */
export function judgeResolution(s: GameState, p: Player, r: Pick<Proposal, 'kind' | 'by' | 'target'> & Partial<Pick<Proposal, 'share' | 'votes'>>): number {
  const st = styleOf(p);
  const pick = (m: Partial<Record<BotStyle, number>>, d = 0) => m[st] ?? d;
  const w = worldOf(s);
  const me = p.id, t = r.target;
  const enemy = t && t !== me && (attackedBy(s, p, t) || memoryOf(p).enemy === t);
  const gdps = alive(s).map((x) => finOf(x).gdp).sort((a, b) => a - b);
  const poor = finOf(p).gdp <= gdps[Math.floor(gdps.length / 2)];
  const strongest = alive(s).every((x) => strength(s, x.id) <= strength(s, me));
  let v = 0;
  switch (r.kind) {
    case 'world_expo': case 'olympics':
      v = t === me ? 4 : 0.3 + relationOf(s, me, t!) / 40 + pick({ neutral: 0.5, merchant: 0.4 });
      if (r.kind === 'olympics' && t !== me) v += pick({ expansionist: -0.6, dictator: -0.6 });
      break;
    case 'cultural_exchange': v = pick({ neutral: 1.5, merchant: 1, opportunist: 0.4, expansionist: 0, dictator: -0.8 }); break;
    case 'climate_accord': v = pick({ neutral: 1.4, merchant: 0, opportunist: 0.2, expansionist: -0.5, dictator: -1 }) + (w.pollution - 35) / 25 - (finOf(p).lastOil ?? 0) / 30; break;
    case 'reforestation': v = pick({ neutral: 1, merchant: 0.2 }, -0.2) + (w.pollution - 30) / 20; break;
    case 'free_trade': v = pick({ merchant: 2.2, opportunist: 1, neutral: 0.8, expansionist: 0, dictator: -1.2 }); break;
    case 'development_fund': v = (poor ? 2 : -1.2) + pick({ neutral: 0.6 }); break;
    case 'pandemic_preparedness': v = pick({ neutral: 1.4, merchant: 0.6, opportunist: 0.3 }, 0) + (w.epidemic ? 1.5 : 0) - 0.3; break;
    case 'global_vaccination': v = w.epidemic?.cases[me] !== undefined ? 4 : 1.5; break;
    case 'sanctions': case 'condemn_aggression':
      if (t === me) return -5;
      v = (enemy ? 2.5 : 0) - relationOf(s, me, t!) / 25 + (aggressor(s, t!) ? pick({ neutral: 1.2, merchant: 0.6 }, 0.3) : -0.6);
      if (r.kind === 'sanctions') v += pick({ merchant: -0.6, dictator: 0.3 });
      if (r.kind === 'condemn_aggression') v += pick({ dictator: -0.8, expansionist: -0.4 });
      break;
    case 'tech_controls': {
      if (t === me) return -5;
      // a nation racing ahead worries everyone, those far behind the most
      const q = s.players.find((x) => x.id === t)!, ahead = techCount(q) - techCount(p);
      v = (enemy ? 1.5 : 0) - relationOf(s, me, t!) / 40 + (ahead > 0 ? Math.min(1.5, ahead / 8) : -1) + (techCount(q) >= TECH_WIN - 3 ? 1.5 : 0) + pick({ merchant: -0.4 });
      break;
    }
    case 'maritime_task_force': v = pick({ merchant: 2, neutral: 1.4, opportunist: 0.8, expansionist: 0.2, dictator: -0.5 }) + (p.lanes?.length ?? 0) * 0.5; break;
    case 'law_of_the_sea': v = pick({ neutral: 1.6, merchant: 1.2, opportunist: 0.4, expansionist: -0.8, dictator: -1 }); break;
    case 'arms_limitation': v = (strongest ? -2 : 1) + pick({ neutral: 1.5, merchant: 0.8, expansionist: -2, dictator: -2.5 }); break;
    case 'nuclear_censure':
      if (t === me) return -5;
      // the bomb frightens everyone; allies look away, and a nation that only struck back is judged less harshly
      v = 1.6 - relationOf(s, me, t!) / 40 + (enemy ? 1.5 : 0) + (strikesOf(s, t!).some((x) => x.victim === me) ? 3 : 0)
        - (allied(s, me, t!) ? 2.5 : 0) - (struckFirst(s, t!) ? 1.8 : 0) + pick({ neutral: 0.8, merchant: 0.3, dictator: -0.9 });
      break;
    case 'council_seat': {
      if (t === me) { v = 5; break; }
      if (enemy) return -5;
      // members guard their privilege; others welcome friends to the table
      v = (relationOf(s, me, t!) - 20) / 15 + (allied(s, me, t!) ? 2 : 0) - (onCouncil(s, me) ? 1.2 : 0) + pick({ neutral: 0.6, merchant: 0.3, dictator: -0.8 });
      break;
    }
    case 'reserve_currency': {
      if (t === me) { v = 5; break; }
      if (enemy) return -5;
      // a strong, friendly economy's money is a convenience; a rival about to dominate the world is not
      const lead = alive(s).every((x) => finOf(x).gdp <= finOf(s.players.find((y) => y.id === t)!).gdp);
      const h = hegemony(s, s.players.find((y) => y.id === t)!);
      const marks = [h.lowestYield, h.topIndex, h.held].filter(Boolean).length;
      v = (relationOf(s, me, t!) - 28) / 12 + (allied(s, me, t!) ? 2 : 0) + (lead ? 0.6 : -0.6)
        + pick({ merchant: 0.6, neutral: 0.3, expansionist: -0.8, dictator: -1.2 }) - (marks >= 3 && !allied(s, me, t!) ? 1.5 : 0);
      // what a yes brings: a share of the issuer's output, cheaper loans, and its word not to attack
      const issuer = s.players.find((y) => y.id === t)!, sharers = alive(s).filter((x) => x.id !== t && x.id !== me && r.votes?.[x.id] === 'yes').length + 1;
      v += Math.min(2.5, (120 * accordGain(issuer, p, r.share, sharers)) / nominalGdp(p)) + (debtOf(p) > 0 ? 0.4 : 0.1) + (strength(s, t!) > strength(s, me) ? 0.3 : 0);
      break;
    }
    case 'nuclear_test_ban': v = (hasNukes(s, me) ? -2 : 0.8) + pick({ neutral: 1.8, merchant: 0.8, dictator: -2, expansionist: -0.6 }); break;
  }
  if (r.by !== me && r.by !== t) v += relationOf(s, me, r.by) / 60 + (allied(s, me, r.by) ? 1.5 : 0);
  if (t && t !== me && allied(s, me, t) && (r.kind === 'sanctions' || r.kind === 'condemn_aggression' || r.kind === 'tech_controls')) v -= 4;
  return v;
}

const SPEECH: Record<ResolutionKind, [string, string]> = {
  world_expo: ['An Expo brings nations together and shows the best of what we make.', 'An Expo is a costly show; the money is needed at home.'],
  cultural_exchange: ['Nations that know each other’s art and people rarely go to war.', 'Our culture is our own; we will not dilute it.'],
  olympics: ['Let the world compete in stadiums, not on battlefields.', 'Games and truces only tie the hands of honest nations.'],
  climate_accord: ['Pollution knows no borders. We must act together, now.', 'Our industry and oil feed our people; we will not cut them.'],
  reforestation: ['Every tree planted is a harvest saved for our grandchildren.', 'We cannot afford new levies this year.'],
  maritime_task_force: ['Pirates threaten all our ships; let our navies guard the sea lanes together.', 'Our navy answers to us alone.'],
  law_of_the_sea: ['The seas should be shared under law, not by force.', 'Our waters are ours; no convention will decide that.'],
  free_trade: ['Open markets make every nation richer.', 'Free trade only serves the richest nations.'],
  council_seat: ['A nation that keeps the peace deserves a voice in keeping it.', 'More vetoes mean a Council that can decide nothing.'],
  nuclear_censure: ['Whoever drops the bomb cannot sit in judgment over peace.', 'Punishment will not rebuild a single city. We need talks.'],
  reserve_currency: ['A trusted money everyone holds makes trade cheaper for all of us.', 'No single nation should print the world\'s money.'],
  sanctions: ['Aggression must have a price. No trade with the aggressor.', 'Sanctions punish ordinary people, not their rulers.'],
  development_fund: ['A poorer neighbor is a dangerous neighbor. Let us share.', 'Each nation must stand on its own feet.'],
  pandemic_preparedness: ['Disease does not wait. Preparation saves lives.', 'This is a needless expense in a healthy world.'],
  global_vaccination: ['Vaccinate everyone, everywhere, or no one is safe.', 'We will manage our own health.'],
  condemn_aggression: ['The world must name aggression for what it is.', 'We will not take sides in other nations’ quarrels.'],
  tech_controls: ['One nation must not own the future. We will keep our best instruments at home.', 'Knowledge has never stopped at a border, and it should not.'],
  arms_limitation: ['Fewer weapons, fewer wars.', 'Disarmament is surrender by another name.'],
  nuclear_test_ban: ['Nuclear weapons threaten every nation on earth. Ban them.', 'Our deterrent keeps the peace. We will not give it up.'],
};
const SPEECH_SELF_TARGET = 'This resolution is an insult to our nation. We reject it.';
const SPEECH_HOST = 'We would be honored to host the world.';

function voteAction(s: GameState, p: Player): Action | null {
  if (!sessionOpen(s)) return null;
  const todo = assemblyOf(s).proposals.find((x) => !x.votes[p.id]);
  if (!todo) return null;
  const v = judgeResolution(s, p, todo);
  const accused = RESOLUTIONS[todo.kind].judged && todo.target === p.id;
  const vote: Vote = accused ? 'abstain' : v > 0.5 ? 'yes' : v < -0.5 ? 'no' : 'abstain';
  // speak on about half the motions (always when it concerns us)
  const concerns = todo.target === p.id;
  const speak = concerns || whim(p.id, todo.id, 'speak') < 0.5;
  let speech: string | undefined;
  if (accused) speech = 'We did what we had to do to survive.';
  else if (speak && vote !== 'abstain') {
    speech = concerns ? (vote === 'yes' ? SPEECH_HOST : SPEECH_SELF_TARGET) : SPEECH[todo.kind][vote === 'yes' ? 0 : 1];
  }
  return { t: 'vote', proposalId: todo.id, vote, speech };
}

/** What this AI would table this session (null: nothing). */
function proposalFor(s: GameState, p: Player): { kind: ResolutionKind; target?: string; share?: number } | null {
  const st = styleOf(p);
  const w = worldOf(s);
  const others = alive(s).filter((x) => x.id !== p.id);
  const foe = others.find((o) => attackedBy(s, p, o.id) || memoryOf(p).enemy === o.id);
  const ideas: { kind: ResolutionKind; target?: string; share?: number }[] = [];
  if (w.epidemic) ideas.push({ kind: 'global_vaccination' });
  if (w.pollution > 45 && st !== 'dictator') ideas.push({ kind: 'climate_accord' }, { kind: 'reforestation' });
  if (foe) {
    if (st === 'neutral' || st === 'merchant') ideas.push({ kind: 'condemn_aggression', target: foe.id });
    ideas.push({ kind: 'sanctions', target: foe.id });
  }
  const gdps = alive(s).map((x) => finOf(x).gdp).sort((a, b) => a - b);
  const poor = finOf(p).gdp <= gdps[Math.floor(gdps.length / 2)];
  switch (st) {
    case 'merchant': ideas.push({ kind: 'free_trade' }, { kind: 'world_expo', target: p.id }); if (poor) ideas.push({ kind: 'development_fund' }); break;
    case 'neutral': ideas.push({ kind: 'cultural_exchange' }, { kind: 'pandemic_preparedness' });
      if (others.some((o) => goesNuclear(s, o.id))) ideas.push({ kind: 'nuclear_test_ban' });
      if (!others.every((o) => strength(s, o.id) <= strength(s, p.id))) ideas.push({ kind: 'arms_limitation' });
      break;
    case 'dictator': ideas.push({ kind: 'olympics', target: p.id }); break;
    case 'expansionist': ideas.push({ kind: 'world_expo', target: p.id }); break;
    case 'opportunist': if (poor) ideas.push({ kind: 'development_fund' }); ideas.push({ kind: 'free_trade' }); break;
  }
  // a nation without a Council seat asks for one
  if (s.assembly?.council && !onCouncil(s, p.id) && !inForce(s, 'nuclear_censure', p.id)) ideas.unshift({ kind: 'council_seat', target: p.id });
  // a nation with most of the marks of financial hegemony asks the world to adopt its money
  { const h = hegemony(s, p); if ([h.lowestYield, h.topIndex, h.held].filter(Boolean).length >= 2 && !inForce(s, 'reserve_currency', p.id)) ideas.unshift({ kind: 'reserve_currency', target: p.id, share: st === 'merchant' || st === 'neutral' ? 0.04 : st === 'dictator' ? 0 : 0.02 }); }
  // a rival about to win by science: the world can slow it down
  { const near = nearWin(s, p.id); if (near?.road === 'science') ideas.unshift({ kind: 'tech_controls', target: near.id }); }
  const a = assemblyOf(s);
  return ideas.find((i) => !inForce(s, i.kind, i.target) && !a.proposals.some((x) => x.kind === i.kind && x.target === i.target)
    && (i.kind !== 'global_vaccination' || !!w.epidemic) && judgeResolution(s, p, { ...i, by: p.id }) > 0.5) ?? null;
}

/** Votes and speeches at any point of the economic phase on a session turn. */
export function assemblyAction(s: GameState, p: Player): Action | null {

  if (!s.phase.startsWith('econ_')) return null;
  return voteAction(s, p);
}

/** In the purchasing step: table a resolution early; diplomacy and the arts late, from what the armies left over. */
export function diplomacyAction(s: GameState, p: Player, threatened: boolean, stage: 'early' | 'late'): Action | null {
  if (p.ousted) return null;

  const st = styleOf(p);
  if (sessionOpen(s) && !assemblyOf(s).proposals.some((x) => x.by === p.id) && whim(p.id, s.turn, 'table') < 0.7) {
    const idea = proposalFor(s, p);
    if (idea) return { t: 'propose', kind: idea.kind, target: idea.target, share: idea.share };
  }
  if (threatened) return null;
  const px = priceOf(p);
  // early (before armies) only the cultured spend, and only from plenty; late, anyone spends what is left
  const cultured = st === 'neutral' || st === 'merchant';
  if (stage === 'early' && !cultured && p.res.dev < 40 * px) return null;
  const keep = stage === 'early' ? 25 : 6;
  const spare = (dev: number) => p.res.dev - dev * px >= keep * px;
  // embassies: the sociable open them everywhere, the rest only with nations they do not hate
  const peers = alive(s).filter((o) => o.id !== p.id && !hasEmbassy(p, o.id));
  const want = peers.find((o) => (st === 'merchant' || st === 'neutral' || st === 'opportunist' || relationOf(s, p.id, o.id) > -10) && !attackedBy(s, p, o.id));
  if (want && spare(embassyCost(p).dev) && canPay(p, embassyCost(p))) return { t: 'openEmbassy', nation: want.id };
  // a dictator denounces the enemy of the state
  const mem = memoryOf(p);
  if (st === 'dictator' && mem.enemy && alive(s).some((o) => o.id === mem.enemy) && (p.denounced?.[mem.enemy] ?? -99) < s.turn - 3) return { t: 'denounce', nation: mem.enemy };
  // aid: neutrals help friends struck by epidemics or disasters
  if (st === 'neutral' && spare(6)) {
    const sick = alive(s).find((o) => o.id !== p.id && worldOf(s).epidemic?.cases[o.id] !== undefined && relationOf(s, p.id, o.id) >= 0);
    if (sick && whim(p.id, s.turn, sick.id, 'aid') < 0.5) return { t: 'sendAid', nation: sick.id, dev: Math.round(4 * px * 10) / 10 };
  }
  // great works: the cultured nations most, others when rich
  if (worksLeft(p, s.turn) > 0) {
    const keen = st === 'neutral' || st === 'merchant' ? 1 : st === 'dictator' ? 0.6 : 0.35;
    if (whim(p.id, s.turn, 'art') < keen) {
      const kinds = ART_ORDER.filter((k) => has(p, ART[k].needs)).sort((a, b) => (ART[b].tourism + ART[b].culture) - (ART[a].tourism + ART[a].culture));
      const k = kinds.find((x: ArtKind) => canPay(p, artCost(p, x)) && spare(artCost(p, x).dev));
      if (k && stabilityOf(p) > 30) return { t: 'commissionWork', kind: k };
    }
  }
  return null;
}
