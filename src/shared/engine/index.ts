import type { Action, GameState, Player } from '../types';
import { alliesOf } from './worldrules';
import { buildPlant, setEnergy } from './energy';
import { setTaxes } from './taxes';
import { setImmigration, setMobilisation, setPress } from './society';
import { pledge, speech, statement, stateVisit } from './leader';
import { setTariff } from './trade';
import { cyberDefense, dropOp, prepareOp, runOp, setGuard, spyOp } from './intel';
import { respondCrisis } from './crises';
import { RuleError, activeHumans, check, getPlayer, money, payUpkeep, upkeepOf } from './helpers';
import {
  addBot, autoPlaceUnits, bindEconomy, confirmResources, placeCapital, placeCityStack, placeUnit, removeBot, rerollResources,
  setBotMemory, setBotStyle, setColor, startGame, updateSettings,
} from './setup';
import { samAsat, setAirPolicy, setRadar } from './airdefense';
import { buildMarine, closeLane, establishLane } from './maritime';
import { answerReferendum, callReferendum } from './referendum';
import { answerCase, complyRuling, defyRuling, fileCase, hireCounsel } from './court';
import { creditSupport, quantitativeEasing, divest, invest, issueBonds, setBondBid, repayBond, research, cancelResearch, rushResearch, setPolicyRate, tradeGold } from './finance';
import { dumpBonds, holdFestival } from './comeback';
import { deploy } from './deploy';
import { buy, disband, fixCapital, raze, buildWell, setSubphase, startEconomicPhase } from './economy';
import { capitalToGeneral, endMovement, endNonCombat, recallTick, recallsDue, loadCargo, moveUnits, sackCapital, startMilitaryPhase, unloadCargo } from './military';
import { battleMove, battlePass, battlePeace, battleRetreat, battleSetup, battleSkipFollowUp, wegoAuto, wegoOrders, wegoReinforce, wegoSupport, wegoTick, battlesDue } from './battle';
import { redactLog, wegoView } from '../wego/view';
import { aimSatellite, coveredBy, launchAsat, buildLaunchPad, launchSatellite, testLaunch, observedTiles, researchSpace } from './space';
import { testNuke } from './warhead';
import { icbmMove, icbmRespond, launchICBMs, launchNuke, moveNuke, stealNuke } from './nukes';
import { armMissile, buyMissile, fireMissile } from './missiles';
import { cancelTrade, chat, endNegotiation, grantPermission, negotiationActive, proposeTrade, requestNegotiation, respondTrade } from './diplomacy';
import { resolveIndependentGifts } from './independents';
import { declineTreaty, proposeTreaty, renounceTreaty, signTreaty } from './treaties';
import { choosePath } from './paths';
import { exileAct, exileDeciding, liberate } from './exile';
import { tally } from './annals';
import { commissionWork, denounce, openEmbassy, propose, resolveAssembly, sendAid, vote } from './assembly';

bindEconomy(startEconomicPhase);

export { RuleError };
export { createGame, addPlayer, removePerson, setColor } from './setup';

export interface ApplyResult { ok: boolean; error?: string; state: GameState }

/** Validates and applies an action on a copy of the state. The original is never mutated. */
export function applyAction(state: GameState, pid: string, a: Action, now = Date.now()): ApplyResult {
  const s = structuredClone(state);
  try {
    const deal = a.t === 'respondTrade' && a.accept ? s.trades.find((t) => t.id === a.tradeId)?.from : undefined;
    dispatch(s, pid, a, now);
    tally(s, pid, a, deal);
    tryAdvance(s, now);
    trimHistory(s);
    s.version++;
    return { ok: true, state: s };
  } catch (e) {
    if (e instanceof RuleError) return { ok: false, error: e.message, state };
    console.error(e);
    return { ok: false, error: (e as Error).message || 'Internal error', state };
  }
}

const PITCH = /^(The Supreme Leader graciously|.+) offers (to buy )?\d+ (grain|iron|oil) for [\d.]+( grain| iron| oil)?\.( A fair deal for both of us\.)?$/;   // computer nations used to announce their trade offers in the chat: left out of games saved then

/** Old log lines, chat and air reports are dropped so the state sent to every player stays small. */
function trimHistory(s: GameState) {
  if (s.log.length > 400) s.log = s.log.slice(-400);
  if (s.chat.length > 300) s.chat = s.chat.slice(-300);
  if (s.airEvents && s.airEvents.length > 150) s.airEvents = s.airEvents.slice(-150);
}

function requireAlive(s: GameState, pid: string) {
  const p = getPlayer(s, pid);
  check(!p.isIndependent, 'Not a player');
  check(p.alive || s.phase === 'mil_combat', 'Your nation has fallen');
}

function dispatch(s: GameState, pid: string, a: Action, now: number) {
  check(s.phase !== 'gameover' || a.t === 'chat', 'The game is over');
  switch (a.t) {
    case 'chat': return chat(s, pid, a.text, a.to);
    case 'setImmigration': requireAlive(s, pid); return setImmigration(s, pid, a.policy);
    case 'setPress': requireAlive(s, pid); return setPress(s, pid, a.level);
    case 'setMobilisation': requireAlive(s, pid); return setMobilisation(s, pid, a.on);
    case 'statement': requireAlive(s, pid); return statement(s, pid, a.theme, a.stage, a.text);
    case 'speech': requireAlive(s, pid); return speech(s, pid, a.theme, a.stage, a.delivery, a.pledge);
    case 'stateVisit': requireAlive(s, pid); return stateVisit(s, pid, a.nation);
    case 'pledge': requireAlive(s, pid); return pledge(s, pid, a.kind);
    case 'setTariff': requireAlive(s, pid); return setTariff(s, pid, a.nation, a.rate);
    case 'spyOp': requireAlive(s, pid); spyOp(s, pid, a.nation, a.op, a.style); return;
    case 'prepareOp': requireAlive(s, pid); return prepareOp(s, pid, a.nation, a.op, a.style);
    case 'runOp': requireAlive(s, pid); return runOp(s, pid, a.id);
    case 'dropOp': requireAlive(s, pid); return dropOp(s, pid, a.id);
    case 'guard': requireAlive(s, pid); return setGuard(s, pid, a.place);
    case 'cyberDefense': requireAlive(s, pid); return cyberDefense(s, pid);
    case 'buildPlant': requireAlive(s, pid); return buildPlant(s, pid, a.kind);
    case 'setEnergy': requireAlive(s, pid); return setEnergy(s, pid, a.reserveTurns, a.sell);
    case 'respondCrisis': requireAlive(s, pid); return respondCrisis(s, pid, a.id, a.choice);
    case 'updateSettings': return updateSettings(s, pid, a.settings);
    case 'addBot': return addBot(s, pid, a.style);
    case 'removeBot': return removeBot(s, pid, a.id);
    case 'setBotStyle': return setBotStyle(s, pid, a.id, a.style);
    case 'botMemory': return setBotMemory(s, pid, a);
    case 'setAirPolicy': return setAirPolicy(s, pid, a.policy);
    case 'deploy': requireAlive(s, pid); return deploy(s, pid, a);
    case 'setColor': return setColor(s, pid, a.color);
    case 'startGame': return startGame(s, pid);
    case 'rerollResources': return rerollResources(s, pid);
    case 'requestNegotiation': requireAlive(s, pid); return requestNegotiation(s, pid, now);
    case 'endNegotiation': return endNegotiation(s, pid);
    case 'grantPermission': requireAlive(s, pid); return grantPermission(s, pid, a.to, a.tile, a.grant);
    case 'battlePeace': return battlePeace(s, pid, a.battleId, a.agree);
    case 'battleSetup': return battleSetup(s, pid, a.battleId, a.placement);
    case 'battleMove': return battleMove(s, pid, a.battleId, a.move);
    case 'battlePass': return battlePass(s, pid, a.battleId);
    case 'wegoOrders': return wegoOrders(s, pid, a.battleId, a.orders, a.ready, a.tasks);
    case 'researchSpace': return researchSpace(s, pid);
    case 'research': requireAlive(s, pid); return research(s, pid, a.tech);
    case 'cancelResearch': requireAlive(s, pid); return cancelResearch(s, pid, a.tech);
    case 'rushResearch': requireAlive(s, pid); return rushResearch(s, pid, a.tech);
    case 'holdFestival': requireAlive(s, pid); return holdFestival(s, pid);
    case 'dumpBonds': requireAlive(s, pid); return dumpBonds(s, pid, a.nation);
    case 'setBondBid': requireAlive(s, pid); return setBondBid(s, pid, a.budget, a.minYield);
    case 'issueBonds': requireAlive(s, pid); return issueBonds(s, pid, a.amount);
    case 'repayBond': requireAlive(s, pid); return repayBond(s, pid, a.bondId);
    case 'setTaxes': requireAlive(s, pid); return setTaxes(s, pid, a.rates);
    case 'setPolicyRate': requireAlive(s, pid); return setPolicyRate(s, pid, a.rate);
    case 'tradeGold': requireAlive(s, pid); return tradeGold(s, pid, a.tonnes);
    case 'invest': requireAlive(s, pid); return invest(s, pid, a.nation, a.dev, a.sector);
    case 'divest': requireAlive(s, pid); return divest(s, pid, a.nation, a.shares);
    case 'proposeTreaty': requireAlive(s, pid); return proposeTreaty(s, pid, a.kind, a.with, a.signature);
    case 'signTreaty': requireAlive(s, pid); return signTreaty(s, pid, a.treatyId, a.signature);
    case 'declineTreaty': return declineTreaty(s, pid, a.treatyId);
    case 'renounceTreaty': requireAlive(s, pid); return renounceTreaty(s, pid, a.treatyId);
    case 'propose': requireAlive(s, pid); return propose(s, pid, a.kind, a.target, a.share);
    case 'vote': requireAlive(s, pid); return vote(s, pid, a.proposalId, a.vote, a.speech);
    case 'openEmbassy': requireAlive(s, pid); return openEmbassy(s, pid, a.nation);
    case 'sendAid': requireAlive(s, pid); return sendAid(s, pid, a.nation, a.dev);
    case 'denounce': requireAlive(s, pid); return denounce(s, pid, a.nation);
    case 'exile': check(!getPlayer(s, pid).alive, 'You are not in exile'); return exileAct(s, pid, a.op, a.tile, a.nation);
    case 'liberate': requireAlive(s, pid); return liberate(s, pid, a.tile, a.to);
    case 'choosePath': requireAlive(s, pid); return choosePath(s, pid, a.path);
    case 'commissionWork': requireAlive(s, pid); return commissionWork(s, pid, a.kind, a.design, a.tile);
    case 'creditSupport': requireAlive(s, pid); return creditSupport(s, pid, a.dev);
    case 'quantitativeEasing': requireAlive(s, pid); return quantitativeEasing(s, pid, a.amount);
    case 'buildLaunchPad': requireAlive(s, pid); return buildLaunchPad(s, pid, a.tile);
    case 'testLaunch': requireAlive(s, pid); return testLaunch(s, pid, a.orbit);
    case 'testNuke': requireAlive(s, pid); return testNuke(s, pid);
    case 'launchSatellite': return launchSatellite(s, pid, a.kind, a.tile);
    case 'aimSatellite': return aimSatellite(s, pid, a.satId, a.tile);
    case 'callReferendum': requireAlive(s, pid); return callReferendum(s, pid, a.tile);
    case 'answerReferendum': requireAlive(s, pid); return answerReferendum(s, pid, a.id, a.allow);
    case 'fileCase': requireAlive(s, pid); fileCase(s, pid, a.kind, a.vs, a.tile, a.evidence); return;
    case 'answerCase': requireAlive(s, pid); return answerCase(s, pid, a.id, a.accept);
    case 'hireCounsel': requireAlive(s, pid); return hireCounsel(s, pid, a.id);
    case 'complyRuling': requireAlive(s, pid); return complyRuling(s, pid, a.id);
    case 'defyRuling': requireAlive(s, pid); return defyRuling(s, pid, a.id);
    case 'buildMarine': requireAlive(s, pid); return buildMarine(s, pid, a.tile, a.kind);
    case 'establishLane': requireAlive(s, pid); return establishLane(s, pid, a.to);
    case 'closeLane': return closeLane(s, pid, a.laneId);
    case 'samAsat': requireAlive(s, pid); return samAsat(s, pid, a.samId, a.satId);
    case 'launchAsat': return launchAsat(s, pid, a.satId, a.from);
    case 'wegoSupport': return wegoSupport(s, pid, a.battleId, a.unitIds, a.side);
    case 'wegoReinforce': return wegoReinforce(s, pid, a.battleId, a.unitIds);
    case 'wegoAuto': return wegoAuto(s, pid, a.battleId, a.on);
    case 'battleRetreat': return battleRetreat(s, pid, a.battleId);
    case 'battleSkipFollowUp': return battleSkipFollowUp(s, pid, a.battleId);
    default: break;
  }
  if (a.t === 'setReady' && s.phase === 'econ_purchase' && getPlayer(s, pid).exile) return setReady(s, pid, a.ready, now);
  requireAlive(s, pid);
  switch (a.t) {
    case 'setReady': return setReady(s, pid, a.ready, now);
    case 'placeCapital': return placeCapital(s, pid, a.tile);
    case 'placeCityStack': return placeCityStack(s, pid, a.tile);
    case 'placeUnit': return placeUnit(s, pid, a.unitType, a.tile);
    case 'autoPlaceUnits': return autoPlaceUnits(s, pid);
    case 'buildWell': requireAlive(s, pid); return buildWell(s, pid, a.tile, a.source);
    case 'raze': return raze(s, pid, a.tile);
    case 'disband': return disband(s, pid, a.unitIds);
    case 'buy': return buy(s, pid, a);
    case 'setRadar': return setRadar(s, pid, a.tile, a.radarId, a.facing, a.emitting, a.mode);
    case 'fixCapital': return fixCapital(s, pid);
    case 'move': return moveUnits(s, pid, a.unitIds, a.dest, a.raid, a.altitude);
    case 'load': return loadCargo(s, pid, a.cargo, a.carrier);
    case 'unload': return unloadCargo(s, pid, a.cargo);
    case 'sack': return sackCapital(s, pid, a.unitId);
    case 'capitalToGeneral': return capitalToGeneral(s, pid, a.generalId);
    case 'launchNuke': return launchNuke(s, pid, a.nukeId, a.target);
    case 'buyMissile': return buyMissile(s, pid, a.tile, a.kind, a.warhead);
    case 'armMissile': return armMissile(s, pid, a.id, a.warhead);
    case 'fireMissile': return fireMissile(s, pid, a.missileId, a.target, a.aim, a.victim);
    case 'launchICBMs': return launchICBMs(s, pid, a.nukeIds);
    case 'icbmRespond': return icbmRespond(s, pid, a.nukeIds);
    case 'icbmMove': return icbmMove(s, pid, a.moves);
    case 'moveNuke': return moveNuke(s, pid, a.nukeId, a.dest, a.subId);
    case 'stealNuke': return stealNuke(s, pid, a.nukeId);
    case 'proposeTrade': return proposeTrade(s, pid, a.to, a.give, a.take);
    case 'respondTrade': return respondTrade(s, pid, a.tradeId, a.accept);
    case 'cancelTrade': return cancelTrade(s, pid, a.tradeId);
    default: throw new RuleError('Unknown action');
  }
}

const SIMULTANEOUS = new Set(['econ_reconstitute', 'econ_upkeep', 'econ_purchase', 'mil_move', 'mil_noncombat']);

function setReady(s: GameState, pid: string, ready: boolean, now: number) {
  const p = getPlayer(s, pid);
  if (s.phase === 'setup_resources') {
    check(pid === s.hostId, 'The host confirms the resource layout');
    confirmResources(s);
    return;
  }
  check(SIMULTANEOUS.has(s.phase), 'Nothing to ready up for right now');
  if (s.phase === 'econ_upkeep' && ready && !p.upkeepPaid) {
    const due = upkeepOf(s, pid);
    check(payUpkeep(s, p), `Upkeep is ${due} money — disband units first`);
  }
  p.ready = ready;
  if (ready) p.recalled = p.recallDue = undefined;
  void now;
}

/** A government in exile has its say in the Buy step too, unless its leader has left or only watches. */
const allReady = (s: GameState) => activeHumans(s).every((p) => p.ready) && (s.phase !== 'econ_purchase' || s.players.every((p) => p.ready || !exileDeciding(p)));
/** Advances simultaneous sub-phases once every surviving player is ready. */
export function tryAdvance(s: GameState, now = Date.now()) {
  for (let guard = 0; guard < 10; guard++) {
    if (!SIMULTANEOUS.has(s.phase)) return;
    if (negotiationActive(s, now)) return;
    if (!allReady(s) || s.icbm) return;
    switch (s.phase) {
      case 'econ_reconstitute': setSubphase(s, 'econ_upkeep'); break;
      case 'econ_upkeep': setSubphase(s, 'econ_purchase'); break;
      case 'econ_purchase': resolveIndependentGifts(s); resolveAssembly(s); startMilitaryPhase(s); break;
      case 'mil_move': endMovement(s); break;
      case 'mil_noncombat': endNonCombat(s); break;
      default: return;
    }
  }
}

/** Timer tick from the server: ends expired negotiation time and runs the clocks of battles. Returns the new state if anything changed. */
export function tick(state: GameState, now: number): GameState | null {
  const talk = !!state.negotiation?.endsAt && state.negotiation.endsAt <= now;
  const wego = battlesDue(state, now);
  const on = SIMULTANEOUS.has(state.phase) && !state.icbm && !negotiationActive(state, now) && allReady(state);   // the last one waited for has gone
  const answer = recallsDue(state, now);
  if (!talk && !wego && !on && !answer) return null;
  const s = structuredClone(state);
  if (talk) {
    s.negotiation = null;
    s.chat.push({ id: (s.chat.at(-1)?.id ?? 0) + 1, from: 'system', to: null, text: 'Negotiation time is over.', at: now });
  }
  if (wego) wegoTick(s, now);
  if (answer) recallTick(s, now);
  tryAdvance(s, now);
  s.version++;
  return s;
}

/** Another nation as outsiders may know it. Its stores and finances are open (trade and market screens show them);
 *  its spying, its laboratories and an AI's private conversations are not. Allies share what their agents watch. */
function withoutSecrets(p: Player, ally: boolean): Player {
  if (p.exile) p = { ...p, exile: { ...p.exile, power: 0, unrest: {}, done: undefined } };   // what the exiles plan is theirs to know
  if (!p.intel && !p.projects && !p.botMemory && !p.brief && !p.tally && !p.deeds) return p;
  const o: Player = { ...p, projects: undefined, brief: undefined, tally: undefined, deeds: undefined };
  if (p.intel) o.intel = { nets: {}, cyber: p.intel.cyber, gridDown: p.intel.gridDown, airDown: p.intel.airDown, watch: ally ? p.intel.watch : undefined };
  if (p.botMemory) o.botMemory = { ...p.botMemory, talk: undefined, focus: undefined };
  return o;
}

/** Hide information a player should not see (opponents' hidden battle setups, others' private chat & trades). */
export function redactFor(state: GameState, pid: string): GameState {
  const s: GameState = { ...state };
  s.relWhy = undefined;
  if (state.phase !== 'gameover') s.chron = undefined;   // how the world stands is told when it is over
  s.rngState = 0; // knowing it would tell every future roll of the dice
  const friends = new Set(alliesOf(state, pid));
  s.players = state.players.map((p) => (p.id === pid ? p : withoutSecrets(p, friends.has(p.id))));
  s.chat = state.chat.filter((m) => (!m.to || m.to.includes(pid)) && (m.from === 'system' || !PITCH.test(m.text)));
  s.trades = state.trades.filter((t) => t.from === pid || t.to === pid);
  if (state.dealLog) s.dealLog = state.dealLog.filter((d) => d.a === pid || d.b === pid);
  if (state.phase !== 'lobby') {
    // fog of war on the world map: other nations' forces are known only where you can see (§8)
    const seen = observedTiles(state, pid);
    s.units = Object.fromEntries(Object.entries(state.units).filter(([, u]) => u.owner === pid || seen.has(u.tile)));
    s.nukes = Object.fromEntries(Object.entries(state.nukes).filter(([, n]) => n.owner === pid || seen.has(n.tile)));
    s.missiles = Object.fromEntries(Object.entries(state.missiles ?? {}).filter(([, m]) => m.owner === pid || seen.has(m.tile)));
    s.satellites = state.satellites?.map((x) => (x.owner === pid || x.aim === undefined ? x : { ...x, aim: undefined }));   // what it was sent to watch
    // a launch is seen by those who watch the place it came from; the rest see the missile come down
    const spot = (t: number, by: string) => (by === pid || seen.has(t) ? t : -1);
    s.missileEvents = state.missileEvents?.map((e) => ({ ...e, from: spot(e.from, e.owner), to: e.leg === 'up' ? spot(e.to, e.owner) : e.to, shots: e.shots?.map((x) => ({ ...x, from: spot(x.from, x.by) })), sat: e.sat && { ...e.sat, body: { ...e.sat.body, aim: undefined } } }));
    // the weather forecast reaches only nations with a satellite over the territory
    const sat = coveredBy(state, pid);
    s.weatherNext = Object.fromEntries(Object.entries(state.weatherNext ?? {}).filter(([t]) => sat.has(+t)));
  }
  s.battles = state.battles.map((b) => {
    if (b.wego) {
      // fog of war: each side gets only what its units have seen; those who watch see both armies, but no orders
      const actor = (o: string) => b.controller?.[o] ?? o;
      const lent = b.support?.find((x) => x.by === pid)?.side; // a supporter sees the side it fights for
      const a = actor(b.attacker) === pid || lent === 'A', d = actor(b.defender) === pid || lent === 'D';
      if (a && d) return b;
      const view = wegoView(b.wego, a ? 'A' : d ? 'D' : null);
      const shown = new Set(view.units.map((u) => u.id));
      const hidden = new Set(b.wego.units.filter((u) => !shown.has(u.id)).map((u) => u.id));
      return { ...b, wego: view, log: redactLog(b.log, hidden) };
    }
    if (b.stage !== 'setup') return b;
    const setup: typeof b.setup = {};
    for (const [o, v] of Object.entries(b.setup)) {
      const actor = b.controller?.[o] ?? o;
      setup[o] = actor === pid ? v : {};
    }
    return { ...b, setup };
  });
  return s;
}

export { startEconomicPhase, startMilitaryPhase };
