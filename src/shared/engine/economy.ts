// Economic phase, Manual 6.4.0 §II A / §III.
import { energyTurn } from './energy';
import { societyTurn } from './society';
import { TAX_IDS, taxShares } from './taxes';
import { tradeTurn } from './trade';
import { crisisTurn } from './crises';
import { buyAirStructure } from './airdefense';
import { BUNKER_COST, ENRICHMENT_COST, ENRICH_TECH_COSTS, INFRA_COSTS, INFRA_MAX, MAX_BUNKERS, UNITS, cityCost, maxWells, tileYield, wellCost } from '../data';
import { TILES, hexDistance, isLand, isSea } from '../map';
import type { Action, GameState, Player, SourceKey, UnitType } from '../types';
import {
  activeHumans, addUnit, check, cityCap, cityOwners, domainOf, contested, getPlayer, killCapital, log, newId, ownCities,
  money, pay, priceOf, removeUnit, soleCityOwner, systemChat, totalCities, unfriendlyOwners, unitsAt, upkeepOf, payUpkeep, welcomes, withinCapitalReach,
} from './helpers';
import { missileAlarm } from './arsenal';
import { clearBlast, irradiated, outputShare, stun } from './blast';
import { unitCost } from '../tech';
import { CULTURAL_COST, canBuildCultural, devMultiplier, financeTurn, finOf, grainMultiplier, ironMultiplier, researchTurn } from './finance';
import { checkVictory, trackVictory } from './victory';
import { clearMarineNotes, maritimeTurn } from './maritime';
import { onPath } from '../paths';
import { briefTurn } from './brief';
import { pathTurn, rememberAttack } from './paths';
import { feedNations } from './food';
import { referendumTurn } from './referendum';
import { courtTurn } from './court';
import { tableStrikes, countUnitBought, worldDevFactor, worldGrainFactor, worldOilFactor, worldTurn } from './assembly';
import { inForce } from './worldrules';
import { reserveTurn } from './reserve';
import { treatyTurn } from './treaties';
import { chronicle } from './annals';
import { digIn, placeNew } from './deploy';
import { dropTalkCall } from './diplomacy';

export function startEconomicPhase(s: GameState, first = false) {
  if (!first) { chronicle(s, s.turn); s.turn++; }
  s.negotiationsThisTurn = 0; dropTalkCall(s);
  s.trades = [];
  for (const t of s.tiles) { t.placedThisTurn = 0; t.razedThisTurn = {}; }
  digIn(s);
  for (const u of Object.values(s.units)) {
    u.moveUsed = 0; u.moveBonus = 0; u.fought = false; u.battle = undefined; u.raid = false; u.enteredFrom = undefined;
    stun(s, u);
  }
  clearBlast(s);
  for (const p of s.players) { p.capitalMovedThisTurn = false; p.upkeepPaid = false; }
  annexCities(s);
  collectResources(s, first);
  if (!first) feedNations(s);
  referendumTurn(s);
  if (!first) courtTurn(s);
  if (!first) { researchTurn(s); societyTurn(s); energyTurn(s); tradeTurn(s); missileAlarm(s); }
  financeTurn(s);
  worldTurn(s);
  reserveTurn(s);
  if (!first) pathTurn(s);
  tableStrikes(s);
  if (!first) crisisTurn(s);
  clearMarineNotes(s);
  maritimeTurn(s);
  treatyTurn(s);
  // combat supplies owed from last turn come out of the new income first
  for (const p of s.players) if (p.warDebt) { const pay = Math.min(p.res.dev, p.warDebt); p.res.dev = money(p.res.dev - pay); p.warDebt = money(p.warDebt - pay); if (!p.warDebt) p.warDebt = undefined; }
  briefTurn(s);
  if (first) chronicle(s, 0);
  trackVictory(s);
  if (checkVictory(s)) return;
  setSubphase(s, 'econ_reconstitute');
}

export function setSubphase(s: GameState, phase: GameState['phase']) {
  s.phase = phase;
  for (const p of s.players) p.ready = p.isIndependent || !p.alive;
  if (phase === 'econ_reconstitute') {
    // only a player who can raze an occupied city has a decision here; everyone else moves straight on
    for (const p of activeHumans(s)) if (!canRazeAnywhere(s, p.id)) p.ready = true;
  }
  if (phase === 'econ_upkeep') {
    // pay automatically for everyone who can afford it
    for (const p of activeHumans(s)) {
      const due = upkeepOf(s, p.id);
      if (payUpkeep(s, p)) p.ready = true;
      else systemChat(s, `Upkeep due: ${due} money, you have ${Math.round(p.res.dev * 10) / 10}. Disband units until you can pay.`, [p.id]);
    }
  }
}

/** Infantry standing on a tile convert 2 enemy cities each (or have razed instead). */
function annexCities(s: GameState) {
  for (let tile = 0; tile < s.tiles.length; tile++) {
    if (!isLand(tile)) continue;
    const ts = s.tiles[tile];
    const inf = unitsAt(s, tile).filter((u) => u.type === 'infantry' && !u.carriedBy);
    if (!inf.length) continue;
    const byOwner = new Map<string, number>();
    for (const u of inf) byOwner.set(u.owner, (byOwner.get(u.owner) ?? 0) + 1);
    for (const [pid, count] of byOwner) {
      const pl = s.players.find((p) => p.id === pid);
      if (!pl || pl.isIndependent || !pl.alive) continue;
      // annexation only when no unfriendly units remain on the tile
      if (unfriendlyOwners(s, tile, pid, true).length) continue;
      let quota = count * 2;
      const victims = cityOwners(s, tile).filter((o) => o !== pid && !welcomes(s, o, pid, tile))
        .sort((a, b) => (ts.cities[b] ?? 0) - (ts.cities[a] ?? 0));
      for (const v of victims) {
        if (quota <= 0) break;
        const take = Math.min(quota, ts.cities[v] ?? 0);
        if (!take) continue;
        rememberAttack(s, pid, v);
        ts.cities[v] -= take;
        ts.cities[pid] = (ts.cities[pid] ?? 0) + take;
        quota -= take;
        log(s, `${getPlayer(s, pid).name} annexed ${take} ${take === 1 ? 'city' : 'cities'} of ${getPlayer(s, v).name} in ${TILES[tile].name}.`);
        const vp = getPlayer(s, v);
        if (vp.isIndependent && vp.indepHome === tile && (ts.cities[v] ?? 0) === 0) {
          vp.allegiance![pid] = 'neutral';
          vp.capitalTile = null;
          vp.alive = false;
          log(s, `${vp.name} has lost its capital and becomes passive.`);
        }
      }
    }
  }
}

/** Money the nation's cities make in a quarter, before taxes decide how much of it is the treasury's. */
export function moneyOutput(s: GameState, p: Player) {
  let n = 0;
  s.tiles.forEach((ts, tile) => { const mine = ts.cities[p.id] ?? 0; if (mine && !contested(s, tile)) n += mine * 2 * outputShare(s, tile); });
  return money(n * devMultiplier(p) * worldDevFactor(s, p) * priceOf(p));
}
function collectResources(s: GameState, first: boolean) {
  for (const p of activeHumans(s)) {
    let dev = moneyOutput(s, p), grain = 0, iron = 0, oil = 0, uranium = 0;
    for (let tile = 0; tile < s.tiles.length; tile++) {
      const ts = s.tiles[tile];
      const mine = ts.cities[p.id] ?? 0;
      if (!mine || contested(s, tile)) continue;
      const t = TILES[tile], k = outputShare(s, tile);
      grain += tileYield(t.deposit, t.richness, ts.sources.grain, 'grain') * k;
      iron += tileYield(t.deposit, t.richness, ts.sources.iron, 'iron') * k;
      oil += tileYield(t.deposit, t.richness, ts.sources.oil, 'oil') * k;
      uranium += ts.enrichment * k;
    }
    grain = Math.floor(grain * grainMultiplier(p) * worldGrainFactor(s)); iron = Math.floor(iron * ironMultiplier(p));
    if (onPath(p, 'self')) { grain = Math.floor(grain * 1.2); iron = Math.floor(iron * 1.2); oil *= 1.2; }
    oil = Math.floor(oil * worldOilFactor(s)); uranium = Math.floor(uranium);
    const f = finOf(p);
    f.lastOil = oil;
    f.lastIncome = { grain, iron, oil, uranium };
    f.prevGdp = f.gdp; f.gdp = money(dev / priceOf(p) + (grain + iron + oil) / 2); // real output
    // the treasury's part of that output: the taxes
    const part = taxShares(p), made = dev;
    f.taxed = Object.fromEntries(TAX_IDS.map((id) => [id, money(made * part[id])])) as typeof part;
    dev = money(Math.max(0, made * TAX_IDS.reduce((a, id) => a + part[id], 0) - p.pendingDevLoss * priceOf(p)));
    p.pendingDevLoss = 0;
    p.res.dev += dev; p.res.grain += grain; p.res.iron += iron; p.res.oil += oil; p.res.uranium += uranium;
  }
}

// ---------- Actions ----------
/** Invest in a well or mine on land rich in that resource (purchase step, uses a placement slot). */
export function buildWell(s: GameState, pid: string, tile: number, source: SourceKey) {
  check(s.phase === 'econ_purchase', 'Wells and mines are built in the purchasing step');
  const p = getPlayer(s, pid);
  check(isLand(tile), 'Land tiles only');
  const t = TILES[tile], ts = s.tiles[tile];
  const max = maxWells(t.deposit, t.richness, source);
  check(max > 0, `${t.name} has no ${source} in the ground`);
  check(ts.sources[source] < max, `${t.name} is fully developed for ${source} (${max} max)`);
  sourceTileOk(s, pid, tile);
  pay(p, wellCost(ts.sources[source] + 1), source === 'oil' ? 'an oil well' : source === 'iron' ? 'an iron mine' : 'farmland');
  ts.sources[source]++;
  ts.placedThisTurn++;
  log(s, `${p.name} built ${source === 'oil' ? 'an oil well' : source === 'iron' ? 'an iron mine' : 'new farmland'} in ${t.name}.`);
}

/** Has this nation infantry standing on a tile with an enemy city it could raze? */
export function canRazeAnywhere(s: GameState, pid: string) {
  for (let tile = 0; tile < s.tiles.length; tile++) {
    if (!isLand(tile)) continue;
    const inf = unitsAt(s, tile, pid).filter((u) => u.type === 'infantry' && !u.carriedBy).length;
    if (!inf || (s.tiles[tile].razedThisTurn[pid] ?? 0) >= inf) continue;
    if (unfriendlyOwners(s, tile, pid, true).length) continue;
    if (cityOwners(s, tile).some((o) => o !== pid && !welcomes(s, o, pid, tile))) return true;
  }
  return false;
}

export function raze(s: GameState, pid: string, tile: number) {
  check(s.phase === 'econ_reconstitute', 'Razing happens right after resource collection');
  const ts = s.tiles[tile];
  const inf = unitsAt(s, tile, pid).filter((u) => u.type === 'infantry' && !u.carriedBy).length;
  check(inf > 0, 'Needs your infantry on the tile');
  check((ts.razedThisTurn[pid] ?? 0) < inf, 'Each infantry razes one city per turn');
  check(unfriendlyOwners(s, tile, pid, true).length === 0, 'Enemy units still hold the tile');
  const victim = cityOwners(s, tile).find((o) => o !== pid && !welcomes(s, o, pid, tile));
  check(victim, 'No enemy city to raze');
  ts.cities[victim] -= 1;
  ts.razedThisTurn[pid] = (ts.razedThisTurn[pid] ?? 0) + 1;
  log(s, `${getPlayer(s, pid).name} razed a city of ${getPlayer(s, victim).name} in ${TILES[tile].name}.`);
}

export function disband(s: GameState, pid: string, ids: string[]) {
  check(s.phase.startsWith('econ_'), 'Disband during the economic phase');
  for (const id of ids) {
    const u = s.units[id];
    check(u && u.owner === pid, 'Not your unit');
    removeUnit(s, id, 'its general was disbanded');
  }
  const p = getPlayer(s, pid);
  if (s.phase === 'econ_upkeep' && !p.upkeepPaid) {
    if (payUpkeep(s, p)) p.ready = true;
  }
}

function sourceTileOk(s: GameState, pid: string, via: number) {
  const p = getPlayer(s, pid);
  check(ownCities(s, via, pid) > 0, 'Items are built from your cities');
  check(!contested(s, via), 'Nothing can be produced in a contested tile');
  check(!irradiated(s, via), 'Radiation: nothing can be built here yet');
  check(unfriendlyOwners(s, via, pid, true).length === 0, 'Enemy units occupy that tile');
  check(withinCapitalReach(s, p, via), 'Your floating capital limits building to the general\'s tile and its neighbours');
  check(s.tiles[via].placedThisTurn < ownCities(s, via, pid), `This tile can place at most ${ownCities(s, via, pid)} items per turn`);
}

export function ownedEnrichment(s: GameState, pid: string) {
  let n = 0;
  for (let t = 0; t < s.tiles.length; t++) if (soleCityOwner(s, t) === pid) n += s.tiles[t].enrichment;
  return n;
}

export function buy(s: GameState, pid: string, a: Extract<Action, { t: 'buy' }>) {
  check(s.phase === 'econ_purchase', 'Purchasing happens in the purchasing sub-phase');
  const p = getPlayer(s, pid);
  const { item, tile } = a;
  const tdata = TILES[tile];
  check(tdata, 'Bad tile');

  if (item === 'cultural') {
    check(isLand(tile), 'Cultural centers go in your cities');
    sourceTileOk(s, pid, tile);
    check(canBuildCultural(s, p, tile), 'Needs Fine Arts, and at most one cultural center per city here (3 max)');
    pay(p, CULTURAL_COST, 'a cultural center');
    (s.tiles[tile].cultural ??= {})[pid] = (s.tiles[tile].cultural?.[pid] ?? 0) + 1;
    s.tiles[tile].placedThisTurn++;
    log(s, `${p.name} opened a cultural center in ${tdata.name}.`);
    return;
  }
  if (item === 'city' && a.via === undefined && ownCities(s, tile, pid) === 0) {
    // a beachhead: troops holding empty land can found the first city there
    check(isLand(tile), 'Cities go on land');
    check(!irradiated(s, tile), 'Radiation: nothing can be built here yet');
    check(totalCities(s, tile) === 0, 'Foreign cities here are annexed by your infantry at the start of each turn (2 per infantry)');
    check(unfriendlyOwners(s, tile, pid, true).length === 0, 'Enemy units still hold this land');
    check(unitsAt(s, tile, pid).some((u) => domainOf(u.type) === 'land' && !u.carriedBy), 'Your land units must hold this territory to found a city');
    check(withinCapitalReach(s, p, tile), 'Your floating capital limits building to the general\'s tile and its neighbours');
    check(s.tiles[tile].placedThisTurn === 0, 'One new settlement per territory per turn');
    pay(p, cityCost(0), 'a city');
    s.tiles[tile].cities[pid] = 1;
    s.tiles[tile].placedThisTurn++;
    log(s, `${p.name} founded a city in ${tdata.name}.`);
    return;
  }
  if (item === 'city') {
    const via = a.via ?? tile;
    sourceTileOk(s, pid, via);
    const total = totalCities(s, tile);
    if (via === tile) {
      check(total < cityCap(s, tile), `${tdata.name} is full (${total}/${cityCap(s, tile)} cities)${(s.tiles[tile].infra ?? 0) < INFRA_MAX ? '. Infrastructure makes room for more' : ''}`);
    } else {
      check(tdata.neighbors.includes(via), 'New cities go in or adjacent to your city tile');
      check(isLand(tile), 'Cities go on land');
      check(!irradiated(s, tile), 'Radiation: nothing can be built here yet');
      check(total === 0 && unfriendlyOwners(s, tile, pid).length === 0, 'Adjacent target must be empty');
    }
    pay(p, cityCost(total), 'a city');
    s.tiles[tile].cities[pid] = (s.tiles[tile].cities[pid] ?? 0) + 1;
    s.tiles[via].placedThisTurn++;
    return;
  }
  if (item === 'enrichment') {
    check(!inForce(s, 'nuclear_test_ban'), 'The Non-Proliferation Treaty forbids new nuclear weapons and enrichment');
    check(p.hasEnrichTech, 'Requires Enrichment Technology');
    sourceTileOk(s, pid, tile);
    pay(p, ENRICHMENT_COST, 'an enrichment center');
    s.tiles[tile].enrichment++;
    s.tiles[tile].placedThisTurn++;
    return;
  }
  if (item === 'infra') {
    sourceTileOk(s, pid, tile);
    const ts = s.tiles[tile], lv = ts.infra ?? 0;
    check(lv < INFRA_MAX, 'The infrastructure here is complete');
    pay(p, INFRA_COSTS[lv], 'infrastructure');
    ts.infra = lv + 1;
    ts.placedThisTurn++;
    log(s, `${p.name} raised the infrastructure of ${tdata.name} to level ${lv + 1}.`);
    return;
  }
  if (item === 'bunker') {
    sourceTileOk(s, pid, tile);
    const ts = s.tiles[tile];
    const total = Object.values(ts.bunkers).reduce((x, y) => x + y, 0);
    check(total < MAX_BUNKERS, 'At most 3 bunkers per tile');
    pay(p, BUNKER_COST, 'a bunker');
    ts.bunkers[pid] = (ts.bunkers[pid] ?? 0) + 1;
    ts.placedThisTurn++;
    return;
  }
  if (item === 'airbase' || item === 'radar') return buyAirStructure(s, pid, item, tile, a.facing);
  // units
  const type = item as UnitType;
  const spec = UNITS[type];
  check(spec, 'Unknown item');
  const via = a.via ?? (spec.domain === 'sea' ? tdata.neighbors.find((n) => ownCities(s, n, pid) > 0 && !contested(s, n)) ?? tile : tile);
  if (a.forIndependent) {
    const ind = getPlayer(s, a.forIndependent);
    check(ind.isIndependent && ind.alive && ind.indepHome !== undefined, 'Not an active independent nation');
    sourceTileOk(s, pid, via);
    check(spec.domain === 'land', 'Gift land units to independent nations');
    check(hexDistance(via, ind.indepHome!, spec.move) <= spec.move, 'Your producing city must be within the unit\'s move distance of the nation');
    countUnitBought(s, p);
    pay(p, unitCost(p, type), spec.name);
    addUnit(s, type, ind.id, ind.indepHome!);
    s.tiles[via].placedThisTurn++;
    ind.indepGifts![pid] = (ind.indepGifts![pid] ?? 0) + 1;
    return;
  }
  sourceTileOk(s, pid, via);
  countUnitBought(s, p);
  if (type === 'sam') check((p.tech?.sam ?? 0) > 0, 'Requires SAM 1 technology');
  if (spec.domain === 'sea') {
    check(isSea(tile), 'Sea units go in a sea tile');
    check(tdata.neighbors.includes(via), 'Sea units go in a sea tile adjacent to the producing city');
    check(unfriendlyOwners(s, tile, pid, true).length === 0, 'Enemy units are in that sea tile');
  } else {
    check(tile === via, 'Land and air units are placed in the producing city tile');
  }
  pay(p, unitCost(p, type), spec.name);
  placeNew(s, addUnit(s, type, pid, tile));
  s.tiles[via].placedThisTurn++;
}

export function buyEnrichTech(s: GameState, pid: string) {
  check(s.phase === 'econ_purchase', 'Purchasing sub-phase only');
  const p = getPlayer(s, pid);
  check(!p.hasEnrichTech, 'Already researched');
  check(!inForce(s, 'nuclear_test_ban'), 'The Non-Proliferation Treaty forbids enrichment');
  const cost = ENRICH_TECH_COSTS[Math.min(s.enrichTechBuyers.length, ENRICH_TECH_COSTS.length - 1)];
  pay(p, cost, 'Enrichment Technology');
  p.hasEnrichTech = true;
  s.enrichTechBuyers.push(pid);
  log(s, `${p.name} acquired Enrichment Technology.`);
  systemChat(s, `☢ ${p.name} acquired Enrichment Technology.`);
}

export function fixCapital(s: GameState, pid: string) {
  check(s.phase === 'econ_purchase', 'The capital is re-fixed at the end of your economic turn');
  const p = getPlayer(s, pid);
  check(p.capitalGeneral, 'Your capital is not floating');
  const g = s.units[p.capitalGeneral];
  check(g, 'General missing');
  check(ownCities(s, g.tile, pid) > 0, 'The general must stand on a tile with your cities');
  p.capitalTile = g.tile;
  p.capitalGeneral = null;
  log(s, `${p.name} re-established their capital in ${TILES[g.tile].name}.`);
}

export function capitalAlive(s: GameState, pid: string) {
  const p = getPlayer(s, pid);
  if (p.capitalTile === null && p.capitalGeneral === null) killCapital(s, p, 'no capital');
}
