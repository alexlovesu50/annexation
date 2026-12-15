// World crises (design: world events). Now and then something happens that every nation concerned must answer:
// an oil shock, a financial crisis, an earthquake, a breakthrough, refugees, a drought. Each answer has a
// price; a nation that does not answer by the next turn gets the first (passive) option.
import { rand } from '../rng';
import type { Crisis, CrisisKind, GameState, Player } from '../types';
import { activeHumans, check, getPlayer, log, money, news, newId, priceOf } from './helpers';
import { finOf, nominalGdp, stabilityOf } from './finance';
import { societyOf } from './society';
import { adjustRelation, relationOf } from './worldrules';

interface Choice { id: string; name: string; text: string }
export const CRISES: Record<CrisisKind, { name: string; icon: string; text: string; choices: Choice[] }> = {
  oil_shock: { name: 'Oil shock', icon: '🛢', text: 'Oil prices have doubled. Producers gain; everyone else faces rising prices.',
    choices: [{ id: 'ride', name: 'Ride it out', text: 'Inflation +1.5 points this year. Oil costs twice as much on the world market for two turns: sellers gain.' },
      { id: 'release', name: 'Release reserves', text: 'Spend 3 oil to hold prices down.' }] },
  financial_crisis: { name: 'Financial crisis', icon: '📉', text: 'Banks are failing around the world. Markets have fallen 12%.',
    choices: [{ id: 'wait', name: 'Let it run', text: 'Stability −3, markets fall another 5%, more households fall behind.' },
      { id: 'bailout', name: 'Bail out the banks', text: 'Costs 15% of a turn\'s output in development; stability +2.' },
      { id: 'austerity', name: 'Austerity', text: 'No cost now; approval −8, stability −2.' }] },
  earthquake: { name: 'Earthquake', icon: '🌋', text: 'A strong earthquake has struck. Next turn\'s income loses 3 development.',
    choices: [{ id: 'rebuild', name: 'Rebuild alone', text: 'Spend 4 development: stability +2, approval +4.' },
      { id: 'aid', name: 'Accept foreign aid', text: 'Friendly nations send 2 development each and relations warm; approval −2.' }] },
  breakthrough: { name: 'Scientific breakthrough', icon: '💡', text: 'Your scientists have made a discovery the world wants.',
    choices: [{ id: 'keep', name: 'Keep it', text: 'License it: +5 development; your tech stocks rise 8%.' },
      { id: 'share', name: 'Share it', text: 'Relations +8 with every nation, culture +5.' }] },
  refugees: { name: 'Refugee crisis', icon: '⛺', text: 'War and hunger have driven people from their homes. They are at your border.',
    choices: [{ id: 'refuse', name: 'Close the border', text: 'Relations −3 with their country; approval +2 if the right governs.' },
      { id: 'accept', name: 'Take them in', text: '+0.5 million people (most of working age); stability −1; relations +4 with everyone, culture +2.' }] },
  drought: { name: 'Drought', icon: '☀', text: 'The rains have failed. 40% of your grain stores are lost.',
    choices: [{ id: 'ration', name: 'Ration food', text: 'Stability −4, approval −5.' },
      { id: 'import', name: 'Buy grain abroad', text: 'Spend 4 development: half the lost grain comes back.' }] },
};

const CHANCE = 0.3;
/** Once a turn, after the world moves: settle last turn's crises, maybe start a new one. */
export function crisisTurn(s: GameState) {
  const w = (s.world ??= { pollution: 10 });
  for (const c of w.crises ?? []) for (const id of c.nations) if (!c.choices[id]) choose(s, c, id, CRISES[c.kind].choices[0].id);
  w.crises = [];
  const all = activeHumans(s);
  if (all.length < 2 || s.turn < 3 || rand(s) >= CHANCE) return;
  const kinds = Object.keys(CRISES) as CrisisKind[];
  const kind = kinds[Math.floor(rand(s) * kinds.length)];
  const pick = () => all[Math.floor(rand(s) * all.length)];
  let nations: string[] = [], origin: string | undefined;
  switch (kind) {
    case 'oil_shock': case 'financial_crisis': nations = all.map((p) => p.id); break;
    case 'earthquake': case 'drought': nations = [pick().id]; break;
    case 'breakthrough': nations = [[...all].sort((a, b) => (b.research?.length ?? 0) - (a.research?.length ?? 0))[Math.floor(rand(s) * Math.min(2, all.length))].id]; break;
    case 'refugees': {
      const from = [...all].sort((a, b) => (b.soc?.weariness ?? 0) + (b.hunger ? 50 : 0) - (a.soc?.weariness ?? 0) - (a.hunger ? 50 : 0))[0];
      if (!from || ((from.soc?.weariness ?? 0) < 20 && !from.hunger)) return;
      origin = from.id; nations = all.filter((p) => p.id !== from.id).map((p) => p.id);
      break;
    }
  }
  const c: Crisis = { id: newId(s, 'cr'), kind, turn: s.turn, nations, choices: {}, ...(origin ? { origin } : {}) };
  w.crises.push(c);
  // what happens to everyone concerned straight away
  for (const id of nations) {
    const p = getPlayer(s, id), f = finOf(p);
    if (kind === 'oil_shock') { s.oilShockUntil = s.turn + 2; void f; }
    if (kind === 'financial_crisis') { if (s.markets?.[id]) s.markets[id] = Math.round(s.markets[id] * 0.88 * 10) / 10; }
    if (kind === 'earthquake') { p.pendingDevLoss += 3; p.stability = Math.max(5, stabilityOf(p) - 3); societyOf(p).pop *= 0.995; }
    if (kind === 'drought') p.res.grain = Math.floor(p.res.grain * 0.6);
  }
  const who = nations.length === 1 ? getPlayer(s, nations[0]).name : origin ? getPlayer(s, origin).name : 'the world';
  log(s, `${CRISES[kind].icon} ${CRISES[kind].name}: ${who}.`);
  news(s, { kind: 'crisis', a: origin ?? nations[0], tone: kind === 'breakthrough' ? 1 : -1, tag: kind, ...(nations.length > 1 ? { b: 'world' } : {}) });
  // bots answer at once
  for (const id of nations) { const p = getPlayer(s, id); if (p.isBot) choose(s, c, id, botChoice(s, c, p)); }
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
  const st = (d: number) => { p.stability = Math.max(5, Math.min(100, stabilityOf(p) + d)); };
  switch (`${c.kind}.${choice}`) {
    case 'oil_shock.ride': f.inflation = (f.inflation ?? 2) + 1.5; break;
    case 'oil_shock.release': if (p.res.oil >= 3) p.res.oil -= 3; else f.inflation = (f.inflation ?? 2) + 1.5; break;
    case 'financial_crisis.wait': st(-3); if (s.markets?.[pid]) s.markets[pid] = Math.round(s.markets[pid] * 0.95 * 10) / 10; f.delinq = (f.delinq ?? 0.6) + 1.5; break;
    case 'financial_crisis.bailout': spend(nominalGdp(p) * 0.15 / priceOf(p)); st(2); break;
    case 'financial_crisis.austerity': q.approval = Math.max(0, q.approval - 8); st(-2); break;
    case 'earthquake.rebuild': spend(4); st(2); q.approval = Math.min(100, q.approval + 4); break;
    case 'earthquake.aid': {
      const friends = activeHumans(s).filter((o) => o.id !== pid && relationOf(s, pid, o.id) >= 0);
      for (const o of friends) { p.res.dev = money(p.res.dev + 2 * priceOf(p)); adjustRelation(s, pid, o.id, 4); }
      q.approval = Math.max(0, q.approval - 2);
      break;
    }
    case 'breakthrough.keep': p.res.dev = money(p.res.dev + 5 * priceOf(p)); { const t = f.sectors?.tech; if (t) t.idx = Math.round(t.idx * 1.08 * 10) / 10; } break;
    case 'breakthrough.share': for (const o of activeHumans(s)) if (o.id !== pid) adjustRelation(s, pid, o.id, 8); p.culture = (p.culture ?? 0) + 5; break;
    case 'refugees.refuse': if (c.origin) adjustRelation(s, pid, c.origin, -3); if (q.party === 'right') q.approval = Math.min(100, q.approval + 2); break;
    case 'refugees.accept': {
      const n = 0.5;
      q.foreign = (q.foreign * q.pop + n) / (q.pop + n); q.pop += n; q.old = Math.max(0.05, q.old - 0.004);
      st(-1); p.culture = (p.culture ?? 0) + 2;
      for (const o of activeHumans(s)) if (o.id !== pid) adjustRelation(s, pid, o.id, 4);
      if (c.origin) { const o = getPlayer(s, c.origin); if (o.soc) o.soc.pop = Math.max(0.5, o.soc.pop - n); }
      break;
    }
    case 'drought.ration': st(-4); q.approval = Math.max(0, q.approval - 5); break;
    case 'drought.import': spend(4); p.res.grain += Math.floor(p.res.grain / 0.6 * 0.4 / 2); break;
  }
  c.choices[pid] = choice;
  if (c.nations.length === 1 || c.kind === 'refugees') news(s, { kind: 'crisis_choice', a: pid, tone: 0, tag: `${c.kind}.${choice}` });
}
