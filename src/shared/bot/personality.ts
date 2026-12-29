// How each AI personality feels about other nations: who it attacks, what it remembers, how it trades
// and talks. Pure functions over the game state.
import { foodReserveTarget } from '../engine/food';
import type { Action, BotMemory, BotStyle, GameState, Player, Trade, TradeBundle, UnitType } from '../types';
import { cityTotal, money, priceOf } from '../engine/helpers';
import { fx } from '../engine/finance';
import { mayStrike } from '../engine/paths';
import { alliesOf, bound, relationOf, sanctioned } from '../engine/worldrules';
import { DEFAULT_BOT_STYLE } from './styles';

export const VALUE: Record<UnitType, number> = {
  infantry: 1, mech: 2, general: 3.5, tank: 3, artillery: 2.5, sam: 2.5, aaa: 1.5,
  cruiser: 3, destroyer: 2, battleship: 4, carrier: 1, submarine: 2.5, transport: 0.2,
  fighter: 3.5, bomber: 3,
};

export interface StyleParams {
  attackRatio: number;   // our strength / their defense needed to attack
  unitShare: number;     // land units wanted per city
  upkeepShare: number;   // share of income we allow for upkeep
  advance: boolean;      // marches toward enemies when idle
  amphibious: boolean;   // invades across the sea
  proposeTrades: boolean;
  generosity: number;    // accepts trades losing up to this share of what it gives
}

const PARAMS: Record<BotStyle, StyleParams> = {
  neutral:      { attackRatio: 1.4,  unitShare: 0.75, upkeepShare: 0.75,  advance: false, amphibious: false, proposeTrades: true,  generosity: 0.25 },
  merchant:     { attackRatio: 1.5,  unitShare: 0.35, upkeepShare: 0.65, advance: false, amphibious: false, proposeTrades: true,  generosity: -0.1 },
  opportunist:  { attackRatio: 1.3,  unitShare: 0.6,  upkeepShare: 0.8,  advance: true,  amphibious: true,  proposeTrades: false, generosity: 0 },
  expansionist: { attackRatio: 1.15, unitShare: 0.9,  upkeepShare: 0.9,  advance: true,  amphibious: true,  proposeTrades: false, generosity: -0.3 },
  dictator:     { attackRatio: 1.25, unitShare: 0.8,  upkeepShare: 0.85, advance: true,  amphibious: true,  proposeTrades: true,  generosity: 0 },
};

export const styleOf = (p: Player): BotStyle => p.botStyle ?? DEFAULT_BOT_STYLE;

export function params(p: Player): StyleParams {
  const base = PARAMS[styleOf(p)];
  if (styleOf(p) !== 'dictator') return base;
  // the dictator's mood swings its whole posture
  const cordial = p.botMemory?.mood === 'cordial';
  return { ...base, generosity: cordial ? 0.2 : -0.5, proposeTrades: cordial, attackRatio: cordial ? 1.5 : 1.15 };
}

export function memoryOf(p: Player): BotMemory {
  return structuredClone(p.botMemory ?? { grudges: {}, proposed: {}, turnSeen: -1, cities: 0, stability: 0 });
}

/** Deterministic pseudo-random number in [0, 1) so AI "whims" don't consume the game's RNG. */
export function whim(...parts: (string | number)[]) {
  let h = 2166136261;
  for (const ch of parts.join('|')) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 10000) / 10000;
}

export function strength(s: GameState, pid: string) {
  let v = 0;
  for (const u of Object.values(s.units)) if (u.owner === pid) v += VALUE[u.type];
  return v;
}

const atWarWithOthers = (s: GameState, o: string, me: string) =>
  s.battles.some((b) => b.stage !== 'done' && (b.attacker === o || b.defender === o) && b.attacker !== me && b.defender !== me);

/** Would this AI start (or continue) a fight with `o`? */
export function isTarget(s: GameState, p: Player, o: string): boolean {
  if (o === p.id) return false;
  const op = s.players.find((x) => x.id === o);
  if (!op) return false;
  const mem = p.botMemory;
  const grudge = (mem?.grudges[o] ?? -99) >= s.turn - 3;
  if (op.isIndependent) {
    if (!op.alive) return false;
    if (grudge) return true;
    return op.allegiance?.[p.id] === 'hostile' && ['opportunist', 'expansionist', 'dictator'].includes(styleOf(p));
  }
  if (!op.alive) return false;
  if (!mayStrike(s, p, o)) return false; // a trading neutral only strikes back
  if (bound(s, p.id, o)) return false;   // a treaty in force: renounce it first
  if (grudge) return true;
  if (mem?.focus?.id === o && mem.focus.until >= s.turn) return true;
  // a promise made in talks holds for a couple of turns (a new attack voids it via the grudge above)
  if ((mem?.pacts?.[o] ?? -99) >= s.turn - 2) return false;
  // preventive war: a nation about to win the world is everyone's problem (peaceful styles join once it is close)
  const held = Math.max(0, ...Object.entries(s.victoryTrack?.hold ?? {}).filter(([k]) => k.startsWith(o + ':')).map(([, v]) => v));
  if (held >= (['neutral', 'merchant'].includes(styleOf(p)) ? 3 : 1)) return true;
  switch (styleOf(p)) {
    case 'neutral': case 'merchant': return false;
    case 'expansionist': return true;
    case 'opportunist': return relationOf(s, p.id, o) < 40 && (strength(s, o) < strength(s, p.id) * 0.75 || atWarWithOthers(s, o, p.id) || relationOf(s, p.id, o) <= -60);
    case 'dictator':
      return o === mem?.enemy || (mem?.stability ?? 0) <= -2 || (mem?.mood === 'hostile' && whim(p.id, s.turn, o) < 0.25);
    default: return false;
  }
}

// ---------------------------------------------------------------- memory & announcements

/** Updates what the AI remembers. Returns a bookkeeping action when something changed. */
export function observe(s: GameState, p: Player): Action | null {
  const mem = memoryOf(p);
  const says: string[] = [];
  const style = styleOf(p);
  const name = (id: string) => s.players.find((x) => x.id === id)?.name ?? id;

  // who attacked us this military phase
  for (const b of s.battles) {
    const hit = b.defender === p.id || (b.pool.includes(p.id) && b.attacker !== p.id);
    if (!hit || b.attacker === p.id || mem.grudges[b.attacker] === s.turn) continue;
    const isNew = (mem.grudges[b.attacker] ?? -99) < s.turn - 3;
    mem.grudges[b.attacker] = s.turn;
    const attacker = s.players.find((x) => x.id === b.attacker);
    if (!isNew || attacker?.isIndependent) continue;
    if (style === 'neutral') says.push(`${name(b.attacker)} has attacked a peaceful nation. We will defend ourselves, but our door stays open to peace.`);
    if (style === 'merchant') says.push(`${name(b.attacker)} attacks our trade. Their contracts are cancelled.`);
    if (style === 'dictator') says.push(`${name(b.attacker)} dares to strike the Motherland! They will be crushed.`);
    if (style === 'expansionist') says.push(`${name(b.attacker)} has chosen war. So be it.`);
  }
  // allies stand together: whoever attacks an ally is our enemy too
  for (const b of s.battles) {
    if (b.attacker === p.id || mem.grudges[b.attacker] === s.turn || !alliesOf(s, p.id).includes(b.defender)) continue;
    if (s.players.find((x) => x.id === b.attacker)?.isIndependent || bound(s, p.id, b.attacker)) continue;
    const isNew = (mem.grudges[b.attacker] ?? -99) < s.turn - 3;
    mem.grudges[b.attacker] = s.turn;
    if (isNew) says.push(`${name(b.attacker)} attacked our ally ${name(b.defender)}. We stand with our ally.`);
  }
  for (const r of s.raids) {
    if (r.owner === p.id || (s.tiles[r.tile].cities[p.id] ?? 0) === 0 || mem.grudges[r.owner] === s.turn) continue;
    mem.grudges[r.owner] = s.turn;
  }

  // once per turn: dictatorship politics
  if (mem.turnSeen !== s.turn && s.phase.startsWith('econ_')) {
    const cities = cityTotal(s, p.id);
    if (style === 'dictator') {
      if (mem.turnSeen >= 0) {
        if (cities < mem.cities - 1) {
          mem.stability -= 1;
          if (mem.stability === -2) says.push(`Traitors and foreign plots everywhere! ${p.name} mobilizes against all its neighbours.`);
        } else mem.stability = Math.min(2, mem.stability + 0.5);
      }
      const rivals = s.players.filter((x) => !x.isIndependent && x.alive && x.id !== p.id);
      const enemyGone = !mem.enemy || !rivals.some((x) => x.id === mem.enemy);
      const tenure = 2 + Math.floor(whim(p.id, 'tenure', mem.enemySince ?? 0) * 3);
      if (rivals.length && (enemyGone || s.turn - (mem.enemySince ?? 0) >= tenure)) {
        const pool = rivals.filter((x) => x.id !== mem.enemy && !alliesOf(s, p.id).includes(x.id));
        const next = (pool.length ? pool : rivals)[Math.floor(whim(p.id, 'enemy', s.turn) * (pool.length || rivals.length))];
        mem.enemy = next.id;
        mem.enemySince = s.turn;
        says.push(`The Supreme Leader of ${p.name} declares ${next.name} an enemy of the people!`);
      }
      const prevMood = mem.mood ?? 'hostile';
      mem.mood = whim(p.id, 'mood', s.turn) < 0.35 ? (prevMood === 'hostile' ? 'cordial' : 'hostile') : prevMood;
      if (mem.mood !== prevMood) {
        says.push(mem.mood === 'cordial'
          ? `By the boundless generosity of the Supreme Leader, ${p.name} welcomes trade with friendly nations.`
          : `${p.name} closes its borders. Foreign merchants are spies.`);
      }
    }
    mem.turnSeen = s.turn;
    mem.cities = cities;
  }

  if (JSON.stringify(mem) === JSON.stringify(p.botMemory)) return null;
  return { t: 'botMemory', memory: mem, say: says.join(' ') || undefined };
}

// ---------------------------------------------------------------- trades

const RES_KEYS = ['grain', 'iron', 'oil'] as const;

function bundleValue(s: GameState, p: Player, b: TradeBundle, payer?: Player) {
  let v = 0;
  for (const [k, n] of Object.entries(b.res ?? {})) {
    // money: what it is worth in their own prices; a treasury running dry makes it dearer
    if (k === 'dev') { v += ((n ?? 0) * (payer ? fx(payer, p) : 1)) / priceOf(p) * (1 + Math.max(0, (10 - p.res.dev / priceOf(p)) / 40)); continue; }
    const stock = p.res[k as 'grain'] ?? 0;
    const need = k === 'uranium' ? 3 : 1 + Math.max(0, (20 - stock) / 20);
    v += (n ?? 0) * need;
  }
  for (const id of b.units ?? []) { const u = s.units[id]; if (u) v += VALUE[u.type] * 2; }
  for (const c of b.cities ?? []) v += c.count * 6;
  return v;
}

function canAfford(s: GameState, p: Player, b: TradeBundle) {
  for (const [k, n] of Object.entries(b.res ?? {})) if ((p.res[k as 'grain'] ?? 0) < (n ?? 0)) return false;
  if ((b.units ?? []).some((id) => s.units[id]?.owner !== p.id || s.units[id]?.battle)) return false;
  if ((b.cities ?? []).some((c) => (s.tiles[c.tile]?.cities[p.id] ?? 0) <= c.count || c.tile === p.capitalTile)) return false;
  return true;
}

export function judgeTrade(s: GameState, p: Player, t: Trade): boolean {
  if (p.ousted && (t.take.cities?.length || t.take.units?.length)) return false;   // not theirs to sell
  return explainTrade(s, p, t).accept;
}

/** How this AI judges an offer, in words a person can act on. */
export function explainTrade(s: GameState, p: Player, t: Trade): { accept: boolean; reasons: string[]; gets: number; gives: number } {
  const style = styleOf(p);
  const gets = bundleValue(s, p, t.give, s.players.find((x) => x.id === t.from));
  const gives = bundleValue(s, p, t.take);
  const reasons: string[] = [];
  if (!canAfford(s, p, t.take)) return { accept: false, gets, gives, reasons: ['They do not have what you ask for.'] };
  if (style !== 'neutral' && isTarget(s, p, t.from)) {
    const g = (p.botMemory?.grudges[t.from] ?? -99) >= s.turn - 3;
    reasons.push(g ? 'You attacked them recently: they will not trade with you for a few turns (or until you make peace in chat).'
      : 'They are planning war against you, so they refuse any deal. Promising peace in chat can change that.');
    return { accept: false, gets, gives, reasons };
  }
  if (style === 'dictator' && p.botMemory?.enemy === t.from) return { accept: false, gets, gives, reasons: ['You are the declared enemy of their regime.'] };
  // soft power: a nation with far more culture is admired, and gets a little more slack (up to 10%)
  const from = s.players.find((x) => x.id === t.from);
  const admire = Math.max(0, Math.min(0.1, ((from?.culture ?? 0) - (p.culture ?? 0)) / 400));
  // relations: friends give a little more slack, rivals want more (up to ±8%)
  const rel = relationOf(s, p.id, t.from) / 1250;
  const tol = params(p).generosity + 0.05 + admire + rel;   // every nation wants the market to work
  const need = -tol * gives;
  if (admire >= 0.03) reasons.push('They admire your culture, which makes them a little more generous.');
  if (rel >= 0.02) reasons.push('Good relations make them more generous.');
  if (rel <= -0.02) reasons.push('Poor relations make them drive a harder bargain.');
  const accept = gets - gives >= need;
  reasons.push(`They value your side at ${gets.toFixed(1)} and their side at ${gives.toFixed(1)}.`);
  reasons.push(tol > 0 ? `As ${style === 'dictator' ? 'a cordial dictatorship' : 'a ' + style + ' nation'} they accept losing up to ${Math.round(tol * 100)}%.`
    : tol < 0 ? `As ${style === 'dictator' ? 'a hostile dictatorship' : 'a ' + style + ' nation'} they want at least ${Math.round(-tol * 100)}% profit.`
    : 'They want an even deal.');
  if (!accept) reasons.push(`Offer about ${Math.max(1, Math.ceil(gives + need - gets))} more value (a resource they are short of counts double).`);
  return { accept, gets, gives, reasons };
}

/** Offers surplus for something we lack to a friendly nation (once per partner per turn). */
export function tradeOffer(s: GameState, p: Player): Action | null {
  const prm = params(p);
  const hungry = p.res.grain < foodReserveTarget(s, p.id);
  if (!prm.proposeTrades && !hungry) return null;   // every government buys food when its people need it
  const mem = memoryOf(p);
  const offersThisTurn = Object.values(mem.proposed).filter((t) => t === s.turn).length;
  if (offersThisTurn >= 2) return null;
  // food first: a nation short of its grain reserve buys grain
  const lack = hungry ? 'grain' : [...RES_KEYS].sort((a, b) => p.res[a] - p.res[b])[0];
  const surplus = [...RES_KEYS].filter((k) => k !== lack).sort((a, b) => p.res[b] - p.res[a])[0];
  if (!hungry && p.res[lack] >= 15) return null;
  // nothing to barter with: pay for it, if there is money to spare
  const cash = surplus === lack || p.res[surplus] < (hungry ? 16 : 30);
  if (cash && p.res.dev < (hungry ? 14 : 24) * priceOf(p)) return null;
  const partners = s.players.filter((x) => !x.isIndependent && x.alive && x.id !== p.id && mem.proposed[x.id] !== s.turn
    && !isTarget(s, p, x.id) && x.res[lack] >= 12 + (lack === 'grain' ? foodReserveTarget(s, x.id) / 2 : 0) && !sanctioned(s, x.id) && !sanctioned(s, p.id))
    .sort((a, b) => b.res[lack] - a.res[lack]);
  const partner = partners[0];
  if (!partner) return null;
  const style = styleOf(p);
  const give = 8;
  const take = style === 'neutral' ? 6 : style === 'merchant' ? 8 : 7;
  mem.proposed[partner.id] = s.turn;
  if (cash) {
    const dev = money(take * 1.35 * priceOf(p));
    return {
      t: 'botMemory', memory: mem, say: `${p.name} offers to buy ${take} ${lack} for ${dev}.`, sayTo: [partner.id],
      trade: { to: partner.id, give: { res: { dev }, units: [], cities: [] }, take: { res: { [lack]: take }, units: [], cities: [] } },
    };
  }
  const pitch = style === 'merchant' ? `${p.name} offers ${give} ${surplus} for ${take} ${lack}. A fair deal for both of us.`
    : style === 'neutral' ? undefined
    : `The Supreme Leader graciously offers ${give} ${surplus} for ${take} ${lack}.`;
  return {
    t: 'botMemory', memory: mem, say: pitch, sayTo: [partner.id],
    trade: { to: partner.id, give: { res: { [surplus]: give }, units: [], cities: [] }, take: { res: { [lack]: take }, units: [], cities: [] } },
  };
}

// ---------------------------------------------------------------- peace

export function wantsPeace(s: GameState, p: Player, mine: number, theirs: number, asAttacker: boolean): boolean {
  if (asAttacker) return false;
  switch (styleOf(p)) {
    case 'neutral': case 'merchant': return true;
    case 'opportunist': return mine < theirs * 0.9;
    case 'expansionist': return mine < theirs * 0.5;
    case 'dictator': return p.botMemory?.mood === 'cordial' && whim(p.id, 'peace', s.turn) < 0.6;
    default: return false;
  }
}
