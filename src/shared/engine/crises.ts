// World crises (design: world events). Now and then something happens that every nation concerned must answer:
// an oil shock, a financial crisis, an earthquake, a breakthrough, refugees, a drought. Each answer has a
// price; a nation that does not answer by the next turn gets the first (passive) option.
import { rand } from '../rng';
import type { Crisis, CrisisKind, GameState, Player } from '../types';
import { activeHumans, addUnit, capitalLocation, check, cityTotal, getPlayer, log, money, news, newId, ownCities, priceOf, unfriendlyOwners } from './helpers';
import { placeNew } from './deploy';
import { TILES } from '../map';
import { finOf, nominalGdp, stabilityOf, steady } from './finance';
import { societyOf } from './society';
import { adjustRelation, relationOf } from './worldrules';

interface Choice { id: string; name: string; text: string }
export const CRISES: Record<CrisisKind, { name: string; icon: string; text: string; choices: Choice[] }> = {
  oil_shock: { name: 'Oil shock', icon: '🛢', text: 'Oil prices have doubled. Producers gain; everyone else faces rising prices.',
    choices: [{ id: 'ride', name: 'Ride it out', text: 'Inflation +1.5 points this year. Oil costs twice as much on the world market for two turns: sellers gain.' },
      { id: 'release', name: 'Release reserves', text: 'Spend 3 oil to hold prices down.' }] },
  financial_crisis: { name: 'Financial crisis', icon: '📉', text: 'Banks are failing around the world. Markets have fallen 12%.',
    choices: [{ id: 'wait', name: 'Let it run', text: 'Stability −3, markets fall another 5%, more households fall behind.' },
      { id: 'bailout', name: 'Bail out the banks', text: 'Costs 15% of a turn\'s output in money; stability +2.' },
      { id: 'austerity', name: 'Austerity', text: 'No cost now; approval −8, stability −2.' }] },
  earthquake: { name: 'Earthquake', icon: '🌋', text: 'A strong earthquake has struck. Next turn\'s income loses 3 money.',
    choices: [{ id: 'rebuild', name: 'Rebuild alone', text: 'Spend 4 money: stability +2, approval +4.' },
      { id: 'aid', name: 'Accept foreign aid', text: 'Friendly nations send 2 money each and relations warm; approval −2.' }] },
  breakthrough: { name: 'Scientific breakthrough', icon: '💡', text: 'Your scientists have made a discovery the world wants.',
    choices: [{ id: 'keep', name: 'Keep it', text: 'License it: +5 money; your tech stocks rise 8%.' },
      { id: 'share', name: 'Share it', text: 'Relations +8 with every nation, culture +5.' }] },
  refugees: { name: 'Refugee crisis', icon: '⛺', text: 'War and hunger have driven people from their homes. They are at your border.',
    choices: [{ id: 'refuse', name: 'Close the border', text: 'Relations −3 with their country; approval +2 if the right governs.' },
      { id: 'accept', name: 'Take them in', text: '+0.5 million people (most of working age); stability −1; relations +4 with everyone, culture +2.' }] },
  drought: { name: 'Drought', icon: '☀', text: 'The rains have failed. 40% of your grain stores are lost.',
    choices: [{ id: 'ration', name: 'Ration food', text: 'Stability −4, approval −5.' },
      { id: 'import', name: 'Buy grain abroad', text: 'Spend 4 money: half the lost grain comes back.' }] },
  flood: { name: 'Floods', icon: '🌊', text: 'Rivers have burst their banks. Next turn\'s income loses 2 money and a fifth of the grain is spoiled.',
    choices: [{ id: 'cope', name: 'Let towns cope', text: 'Approval −4.' },
      { id: 'relief', name: 'Send relief', text: 'Spend 3 money: approval +3, stability +1.' }] },
  scandal: { name: 'Government scandal', icon: '🗞', text: 'A bribery scandal has reached the cabinet. Approval −4.',
    choices: [{ id: 'deny', name: 'Deny everything', text: 'Approval −4 more, stability −1.' },
      { id: 'sack', name: 'Sack the minister', text: 'Stability −2, approval +3.' }] },
  strike: { name: 'General strike', icon: '✊', text: 'Unions have walked out across the country.',
    choices: [{ id: 'wait', name: 'Wait it out', text: 'Next turn\'s income loses 3 money; approval −2.' },
      { id: 'concede', name: 'Raise wages', text: 'Spend 3 money: inflation +0.5 points, approval +3.' },
      { id: 'crush', name: 'Break the strike', text: 'Stability −3, approval −6.' }] },
  protests: { name: 'Mass protests', icon: '📢', text: 'Crowds fill the squares demanding change. Stability −2.',
    choices: [{ id: 'ignore', name: 'Ignore them', text: 'Stability −2, approval −3.' },
      { id: 'talk', name: 'Open talks', text: 'Spend 2 money: approval +4.' },
      { id: 'police', name: 'Send in the police', text: 'Stability +1, approval −7.' }] },
  harvest: { name: 'Bumper harvest', icon: '🌾', text: 'Perfect weather: grain stores grow by 40%.',
    choices: [{ id: 'store', name: 'Store it', text: 'Keep the grain; approval +2.' },
      { id: 'export', name: 'Export the surplus', text: 'Sell 6 grain abroad for 4 money.' }] },
  discovery: { name: 'New deposits found', icon: '⛏', text: 'Geologists have found rich iron and oil deposits.',
    choices: [{ id: 'mine', name: 'Mine them ourselves', text: '+6 iron and +4 oil.' },
      { id: 'sell', name: 'Sell the rights', text: '+6 money.' }] },
  culture_wave: { name: 'Cultural wave', icon: '🎭', text: 'Your films and music are sweeping the world. Culture +2.',
    choices: [{ id: 'enjoy', name: 'Enjoy it', text: 'Approval +4.' },
      { id: 'promote', name: 'Promote it abroad', text: 'Spend 2 money: culture +4, relations +3 with every nation.' }] },
  investment: { name: 'Investment boom', icon: '💼', text: 'Foreign money is pouring in. Your market rises 6%.',
    choices: [{ id: 'welcome', name: 'Welcome it', text: '+5 money; inflation +0.5 points.' },
      { id: 'screen', name: 'Screen it carefully', text: '+2 money; stability +1.' }] },
  pandemic: { name: 'Pandemic', icon: '🦠', text: 'A new disease is spreading around the world. Approval −2.',
    choices: [{ id: 'open', name: 'Stay open', text: 'Population −0.4%, approval −4, stability −1.' },
      { id: 'lockdown', name: 'Lock down', text: 'Next turn\'s income loses 3 money; stability +1.' }] },
  last_stand: { name: 'Backs to the wall', icon: '🔥', text: 'The nation is losing. What was unthinkable yesterday can be done today.',
    choices: [{ id: 'hold', name: 'Hold on', text: 'Stability +3.' },
      { id: 'levee', name: 'Call the people to arms', text: 'Four infantry report at once, free of charge; war weariness +10.' },
      { id: 'reform', name: 'Reform everything', text: 'Stability +10, and the research nearest to its end is finished next turn; approval −6.' },
      { id: 'plea', name: 'Ask the world for help', text: 'Every nation that does not hate you sends 4 money and relations warm by 6.' }] },
  tech_boom: { name: 'Technology boom', icon: '🚀', text: 'A wave of new technology lifts every market 8%.',
    choices: [{ id: 'cash', name: 'Cash in', text: '+3 money.' },
      { id: 'reinvest', name: 'Reinvest', text: 'Tech stocks +10%, stability +1.' }] },
};

// A turn is a quarter: about two events a year reach each nation, good and bad alike.
const WORLD_CHANCE = 0.12;   // something every nation must answer (~0.5 a year)
const OWN_CHANCE = 0.38;     // something for one nation (~1.5 a year each)
const WORLD_KINDS: CrisisKind[] = ['oil_shock', 'financial_crisis', 'pandemic', 'tech_boom'];
const OWN_KINDS: CrisisKind[] = ['earthquake', 'drought', 'flood', 'scandal', 'strike', 'protests', 'refugees', 'breakthrough', 'harvest', 'discovery', 'culture_wave', 'investment'];
export const GOOD = new Set<CrisisKind>(['breakthrough', 'harvest', 'discovery', 'culture_wave', 'investment', 'tech_boom']);

/** Once a turn, after the world moves: settle last turn's events, maybe start new ones. */
export function crisisTurn(s: GameState) {
  const w = (s.world ??= { pollution: 10 });
  for (const c of w.crises ?? []) for (const id of c.nations) if (!c.choices[id]) choose(s, c, id, CRISES[c.kind].choices[0].id);
  w.crises = [];
  const all = activeHumans(s);
  if (all.length < 2 || s.turn < 3) return;
  if (rand(s) < WORLD_CHANCE) start(s, WORLD_KINDS[Math.floor(rand(s) * WORLD_KINDS.length)], all.map((p) => p.id));
  for (const p of all) {
    if (losing(s, p)) { p.stood = s.turn; start(s, 'last_stand', [p.id]); continue; }
    if (rand(s) >= OWN_CHANCE) continue;
    let kind = OWN_KINDS[Math.floor(rand(s) * OWN_KINDS.length)], origin: string | undefined;
    if (kind === 'refugees') {
      const from = all.filter((o) => o.id !== p.id).sort((a, b) => (b.soc?.weariness ?? 0) + (b.hunger ? 50 : 0) - (a.soc?.weariness ?? 0) - (a.hunger ? 50 : 0))[0];
      if (from && ((from.soc?.weariness ?? 0) >= 20 || from.hunger)) origin = from.id; else kind = 'drought';
    }
    start(s, kind, [p.id], origin);
  }
}

/** Two fifths of its cities gone, or far behind everyone else: at most once in ten turns. */
function losing(s: GameState, p: Player) {
  if (s.turn < 5 || s.turn - (p.stood ?? -99) < 10) return false;
  const mine = cityTotal(s, p.id), all = activeHumans(s), mean = all.reduce((n, x) => n + cityTotal(s, x.id), 0) / all.length;
  return mine <= (p.peak ?? 0) * 0.6 || (s.turn >= 8 && mine < mean * 0.4);
}

function start(s: GameState, kind: CrisisKind, nations: string[], origin?: string) {
  const w = s.world!;
  const c: Crisis = { id: newId(s, 'cr'), kind, turn: s.turn, nations, choices: {}, ...(origin ? { origin } : {}) };
  (w.crises ??= []).push(c);
  const mk = (id: string, k: number) => { if (s.markets?.[id]) s.markets[id] = Math.round(s.markets[id] * k * 10) / 10; };
  // what happens to everyone concerned straight away
  for (const id of nations) {
    const p = getPlayer(s, id), q = societyOf(p);
    const st = (d: number) => steady(p, d, 'crisis');
    switch (kind) {
      case 'oil_shock': s.oilShockUntil = s.turn + 2; break;
      case 'financial_crisis': mk(id, 0.88); break;
      case 'earthquake': p.pendingDevLoss += 3; st(-3); q.pop *= 0.995; break;
      case 'drought': p.res.grain = Math.floor(p.res.grain * 0.6); break;
      case 'flood': p.pendingDevLoss += 2; p.res.grain = Math.floor(p.res.grain * 0.8); break;
      case 'scandal': q.approval = Math.max(0, q.approval - 4); break;
      case 'protests': st(-2); break;
      case 'harvest': p.res.grain += Math.max(4, Math.floor(p.res.grain * 0.4)); break;
      case 'culture_wave': p.culture = (p.culture ?? 0) + 2; break;
      case 'investment': mk(id, 1.06); break;
      case 'pandemic': q.approval = Math.max(0, q.approval - 2); break;
      case 'tech_boom': mk(id, 1.08); break;
    }
  }
  const who = nations.length === 1 ? getPlayer(s, nations[0]).name : origin ? getPlayer(s, origin).name : 'the world';
  log(s, `${CRISES[kind].icon} ${CRISES[kind].name}: ${who}.`);
  news(s, { kind: 'crisis', a: origin ?? nations[0], tone: GOOD.has(kind) ? 1 : -1, tag: kind, ...(nations.length > 1 ? { b: 'world' } : {}) });
  // bots answer at once
  for (const id of nations) { const p = getPlayer(s, id); if (p.isBot || p.ousted) choose(s, c, id, botChoice(s, c, p)); }
}

function botChoice(s: GameState, c: Crisis, p: Player): string {
  const dev = p.res.dev;
  switch (c.kind) {
    case 'oil_shock': return p.res.oil >= 6 ? 'release' : 'ride';
    case 'financial_crisis': return dev > nominalGdp(p) * 0.4 ? 'bailout' : stabilityOf(p) > 60 ? 'austerity' : 'wait';
    case 'earthquake': return dev >= 10 ? 'rebuild' : 'aid';
    case 'breakthrough': return p.botStyle === 'dictator' || p.botStyle === 'expansionist' ? 'keep' : 'share';
    case 'refugees': return p.botStyle === 'dictator' || (p.soc?.foreign ?? 0) > 0.12 ? 'refuse' : 'accept';
    case 'drought': return dev >= 10 ? 'import' : 'ration';
    case 'flood': return dev >= 8 ? 'relief' : 'cope';
    case 'scandal': return p.botStyle === 'dictator' ? 'deny' : 'sack';
    case 'strike': return p.botStyle === 'dictator' ? 'crush' : dev >= 8 ? 'concede' : 'wait';
    case 'protests': return p.botStyle === 'dictator' ? 'police' : dev >= 6 ? 'talk' : 'ignore';
    case 'harvest': return p.res.grain > 30 ? 'export' : 'store';
    case 'discovery': return dev < 8 ? 'sell' : 'mine';
    case 'culture_wave': return dev >= 8 ? 'promote' : 'enjoy';
    case 'investment': return (finOf(p).inflation ?? 2) > 4 ? 'screen' : 'welcome';
    case 'pandemic': return stabilityOf(p) < 45 ? 'lockdown' : 'open';
    case 'tech_boom': return dev < 8 ? 'cash' : 'reinvest';
    case 'last_stand': return s.battles.length || p.botStyle === 'expansionist' || p.botStyle === 'dictator' ? 'levee' : stabilityOf(p) < 45 ? 'reform' : 'plea';
  }
}

export function respondCrisis(s: GameState, pid: string, id: string, choice: string) {
  const c = (s.world?.crises ?? []).find((x) => x.id === id);
  check(c, 'That crisis is over');
  check(c.nations.includes(pid), 'This crisis is not yours to answer');
  check(!c.choices[pid], 'You have already answered');
  check(CRISES[c.kind].choices.some((x) => x.id === choice), 'Unknown answer');
  choose(s, c, pid, choice);
}

function choose(s: GameState, c: Crisis, pid: string, choice: string) {
  const p = getPlayer(s, pid), f = finOf(p), q = societyOf(p);
  const spend = (dev: number) => { const x = Math.min(p.res.dev, dev * priceOf(p)); p.res.dev = money(p.res.dev - x); return x; };
  const st = (d: number) => steady(p, d, 'crisis');
  switch (`${c.kind}.${choice}`) {
    case 'oil_shock.ride': f.inflation = (f.inflation ?? 2) + 1.5; break;
    case 'oil_shock.release': if (p.res.oil >= 3) p.res.oil -= 3; else f.inflation = (f.inflation ?? 2) + 1.5; break;
    case 'financial_crisis.wait': st(-3); if (s.markets?.[pid]) s.markets[pid] = Math.round(s.markets[pid] * 0.95 * 10) / 10; f.delinq = (f.delinq ?? 0.6) + 1.5; break;
    case 'financial_crisis.bailout': spend(nominalGdp(p) * 0.15 / priceOf(p)); st(2); break;
    case 'financial_crisis.austerity': q.approval = Math.max(0, q.approval - 8); st(-2); break;
    case 'earthquake.rebuild': spend(4); st(2); q.approval = Math.min(100, q.approval + 4); break;
    case 'earthquake.aid': {
      const friends = activeHumans(s).filter((o) => o.id !== pid && relationOf(s, pid, o.id) >= 0);
      for (const o of friends) { p.res.dev = money(p.res.dev + 2 * priceOf(p)); adjustRelation(s, pid, o.id, 4, 'crisis'); }
      q.approval = Math.max(0, q.approval - 2);
      break;
    }
    case 'breakthrough.keep': p.res.dev = money(p.res.dev + 5 * priceOf(p)); { const t = f.sectors?.tech; if (t) t.idx = Math.round(t.idx * 1.08 * 10) / 10; } break;
    case 'breakthrough.share': for (const o of activeHumans(s)) if (o.id !== pid) adjustRelation(s, pid, o.id, 8, 'crisis'); p.culture = (p.culture ?? 0) + 5; break;
    case 'refugees.refuse': if (c.origin) adjustRelation(s, pid, c.origin, -3, 'crisis'); if (q.party === 'right') q.approval = Math.min(100, q.approval + 2); break;
    case 'refugees.accept': {
      const n = 0.5;
      q.foreign = (q.foreign * q.pop + n) / (q.pop + n); q.pop += n; q.old = Math.max(0.05, q.old - 0.004);
      st(-1); p.culture = (p.culture ?? 0) + 2;
      for (const o of activeHumans(s)) if (o.id !== pid) adjustRelation(s, pid, o.id, 4, 'crisis');
      if (c.origin) { const o = getPlayer(s, c.origin); if (o.soc) o.soc.pop = Math.max(0.5, o.soc.pop - n); }
      break;
    }
    case 'drought.ration': st(-4); q.approval = Math.max(0, q.approval - 5); break;
    case 'drought.import': spend(4); p.res.grain += Math.floor(p.res.grain / 0.6 * 0.4 / 2); break;
    case 'flood.cope': q.approval = Math.max(0, q.approval - 4); break;
    case 'flood.relief': spend(3); q.approval = Math.min(100, q.approval + 3); st(1); break;
    case 'scandal.deny': q.approval = Math.max(0, q.approval - 4); st(-1); break;
    case 'scandal.sack': st(-2); q.approval = Math.min(100, q.approval + 3); break;
    case 'strike.wait': p.pendingDevLoss += 3; q.approval = Math.max(0, q.approval - 2); break;
    case 'strike.concede': spend(3); f.inflation = (f.inflation ?? 2) + 0.5; q.approval = Math.min(100, q.approval + 3); break;
    case 'strike.crush': st(-3); q.approval = Math.max(0, q.approval - 6); break;
    case 'protests.ignore': st(-2); q.approval = Math.max(0, q.approval - 3); break;
    case 'protests.talk': spend(2); q.approval = Math.min(100, q.approval + 4); break;
    case 'protests.police': st(1); q.approval = Math.max(0, q.approval - 7); break;
    case 'harvest.store': q.approval = Math.min(100, q.approval + 2); break;
    case 'harvest.export': if (p.res.grain >= 6) { p.res.grain -= 6; p.res.dev = money(p.res.dev + 4 * priceOf(p)); } break;
    case 'discovery.mine': p.res.iron += 6; p.res.oil += 4; break;
    case 'discovery.sell': p.res.dev = money(p.res.dev + 6 * priceOf(p)); break;
    case 'culture_wave.enjoy': q.approval = Math.min(100, q.approval + 4); break;
    case 'culture_wave.promote': spend(2); p.culture = (p.culture ?? 0) + 4; for (const o of activeHumans(s)) if (o.id !== pid) adjustRelation(s, pid, o.id, 3, 'crisis'); break;
    case 'investment.welcome': p.res.dev = money(p.res.dev + 5 * priceOf(p)); f.inflation = (f.inflation ?? 2) + 0.5; break;
    case 'investment.screen': p.res.dev = money(p.res.dev + 2 * priceOf(p)); st(1); break;
    case 'pandemic.open': q.pop *= 0.996; q.approval = Math.max(0, q.approval - 4); st(-1); break;
    case 'pandemic.lockdown': p.pendingDevLoss += 3; st(1); break;
    case 'last_stand.hold': st(3); break;
    case 'last_stand.levee': {
      const safe = (t: number | null) => t !== null && TILES[t].kind === 'land' && ownCities(s, t, pid) > 0 && !unfriendlyOwners(s, t, pid, true).length;
      const cap = capitalLocation(s, p), at = safe(cap) ? cap! : s.tiles.findIndex((_, t) => safe(t));
      if (at >= 0) for (let i = 0; i < 4; i++) placeNew(s, addUnit(s, 'infantry', pid, at));
      q.weariness = Math.min(100, q.weariness + 10); break;
    }
    case 'last_stand.reform': { st(10); q.approval = Math.max(0, q.approval - 6); const x = [...(p.projects ?? [])].sort((a, b) => a.started - b.started)[0]; if (x) x.started = -99; break; }
    case 'last_stand.plea': for (const o of activeHumans(s)) if (o.id !== pid && relationOf(s, pid, o.id) > -40) { p.res.dev = money(p.res.dev + 4 * priceOf(p)); adjustRelation(s, pid, o.id, 6, 'crisis'); } break;
    case 'tech_boom.cash': p.res.dev = money(p.res.dev + 3 * priceOf(p)); break;
    case 'tech_boom.reinvest': { const t = f.sectors?.tech; if (t) t.idx = Math.round(t.idx * 1.1 * 10) / 10; } st(1); break;
  }
  c.choices[pid] = choice;
  if (c.nations.length === 1 || c.kind === 'refugees') news(s, { kind: 'crisis_choice', a: pid, tone: 0, tag: `${c.kind}.${choice}` });
}
