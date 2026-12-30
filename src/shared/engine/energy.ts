// Energy (design: power and oil). The economy runs on energy: demand grows with output and industry. Power
// comes from solar and wind farms (free, weaker in bad weather), nuclear plants (uranium) and burning oil —
// in thermal plants (2.5 energy an oil, 3 with Power Grid) or the old grid (2), which can make only OLD_GRID
// energy a turn. Demand beyond what the plants can make goes unmet: a nation must build power from the start. Oil short? It is bought on the world market at
// whatever the market asks; a shortage that cannot be bought stops factories (income falls) and pushes prices
// up. Every nation offers the oil it holds above its reserve, so a market forms whatever its politics.
import { has } from '../tech';
import type { Energy, GameState, Player, PlantKind } from '../types';
import { activeHumans, check, getPlayer, log, money, news, pay, priceOf, systemChat } from './helpers';
import { fuelThrift } from './taxes';
import { finOf, nominalGdp, stabilityOf, steady } from './finance';

export const OIL_BASE = 1.2;
/** Energy a turn the old grid every nation starts with can make (from oil, 2 energy each). */
export const OLD_GRID = 6;
/** Energy a turn one thermal plant can make. */
export const THERMAL_CAP = 6;
export const thermalEff = (p: Player) => (has(p, 'power_grid') ? 3 : 2.5);
export const PLANTS: Record<PlantKind, { name: string; icon: string; cost: { dev: number; iron: number }; tech?: 'renewable_energy' | 'nuclear_power'; text: string }> = {
  thermal: { name: 'Thermal plant', icon: '🏭', cost: { dev: 8, iron: 3 }, text: 'Up to 6 energy a turn from oil (2.5 energy an oil, 3 with Power Grid). Dear when oil is dear, dark when it runs out.' },
  renewable: { name: 'Solar & wind farm', icon: '🌬', cost: { dev: 12, iron: 2 }, tech: 'renewable_energy', text: '4 energy a turn without fuel; less under clouds and storms.' },
  nuclear: { name: 'Nuclear plant', icon: '⚛', cost: { dev: 25, iron: 6 }, tech: 'nuclear_power', text: '12 energy a turn from half a uranium.' },
};
const r2 = (x: number) => Math.round(x * 100) / 100;

export function energyOf(p: Player): Energy {
  p.energy ??= { plants: { thermal: 0, renewable: 0, nuclear: 0 }, reserveTurns: 3, sell: true };
  return p.energy;
}
/** Energy the economy needs this turn. */
export const energyDemand = (p: Player) => r2(0.12 * finOf(p).gdp * (has(p, 'industrialization') ? 1.15 : 1) * (p.soc?.mobilised ? 1.1 : 1) * fuelThrift(p));
/** Share of solar and wind output the weather allows over the nation's cities. */
export function weatherFactor(s: GameState, p: Player) {
  let n = 0, k = 0;
  s.tiles.forEach((ts, t) => { if ((ts.cities[p.id] ?? 0) > 0) { n++; const w = s.weather?.[t]; k += w === 'storm' ? 0.3 : w === 'cloudy' ? 0.6 : 1; } });
  return n ? k / n : 1;
}
/** Oil a nation burns for a turn's energy once its farms and reactors have run (and the plan for it). */
export function oilPlan(s: GameState, p: Player) {
  const e = energyOf(p), d = energyDemand(p);
  const renewable = e.plants.renewable * 4 * weatherFactor(s, p);
  const uNeed = Math.ceil(e.plants.nuclear / 2);
  const runs = uNeed ? Math.min(e.plants.nuclear, Math.floor((p.res.uranium / uNeed) * e.plants.nuclear)) : 0;
  const nuclear = runs * 12;
  const rest = Math.max(0, d - renewable - nuclear);
  const thermal = Math.min(rest, e.plants.thermal * THERMAL_CAP), grid = Math.min(rest - thermal, OLD_GRID);
  const unserved = r2(rest - thermal - grid);   // no plant to make it, whatever the oil
  const oil = thermal / thermalEff(p) + grid / 2;
  return { demand: d, renewable, nuclear, uranium: runs ? Math.ceil(runs / 2) : 0, rest, oil, unserved };
}
/** Energy the nation's plants can make in a turn (with fuel). */
export function capacityOf(s: GameState, p: Player) {
  const x = oilPlan(s, p);
  return r2(x.renewable + x.nuclear + energyOf(p).plants.thermal * THERMAL_CAP + OLD_GRID);
}
/** Turns of oil the nation holds at today's burn. */
export const reserveCover = (s: GameState, p: Player) => { const o = oilPlan(s, p).oil; return o > 0 ? p.res.oil / o : 99; };

/** Once a turn after the harvest: burn, buy and sell oil; shortages stop factories. */
export function energyTurn(s: GameState) {
  const all = activeHumans(s);
  const plan = new Map(all.map((p) => [p.id, oilPlan(s, p)]));
  const want = new Map<string, number>(), offer = new Map<string, number>(), burnt = new Map<string, number>();
  const shock = (s.oilShockUntil ?? -1) >= s.turn ? 2 : 1;
  for (const p of all) {
    const e = energyOf(p), x = plan.get(p.id)!;
    p.res.uranium -= x.uranium;
    const burn = Math.min(p.res.oil, x.oil);
    p.res.oil = Math.floor((p.res.oil - burn) * 100) / 100;
    burnt.set(p.id, burn);
    const short = x.oil - burn;
    const target = e.reserveTurns * x.oil;
    want.set(p.id, short + Math.max(0, target - p.res.oil) * 0.3);
    offer.set(p.id, e.sell ? Math.max(0, p.res.oil - target) * 0.5 / shock : 0);   // in an oil shock exporters hold back half
  }
  const D = [...want.values()].reduce((a, b) => a + b, 0), S = [...offer.values()].reduce((a, b) => a + b, 0);
  const price = r2(OIL_BASE * shock * (S > 0 ? Math.max(0.6, Math.min(4, (D / S) ** 0.6)) : D > 0 ? 4 : 0.6));
  s.oilPrice = price;
  (s.oilHistory ??= []).push(price);
  if (s.oilHistory.length > 40) s.oilHistory.splice(0, s.oilHistory.length - 40);
  const fill = D > 0 ? Math.min(1, S / D) : 0, sellFrac = S > 0 ? Math.min(1, D / S) : 0;
  const unit = (p: Player) => price * priceOf(p) * (100 / finOf(p).currency);   // a barrel in this nation's money
  for (const p of all) {
    const e = energyOf(p), x = plan.get(p.id)!;
    // buying: as much as the market has and the treasury can pay
    let bought = (want.get(p.id) ?? 0) * fill;
    bought = Math.min(bought, Math.max(0, p.res.dev) / Math.max(0.01, unit(p)));
    const cost = money(bought * unit(p));
    p.res.dev = money(p.res.dev - cost);
    const short = Math.max(0, x.oil - (burnt.get(p.id) ?? 0));
    const covered = Math.min(short, bought);
    p.res.oil = Math.floor((p.res.oil + bought - covered) * 100) / 100;
    // selling: the share of its offer the market took
    const sold = (offer.get(p.id) ?? 0) * sellFrac;
    const revenue = money(sold * unit(p));
    p.res.oil = Math.floor(Math.max(0, p.res.oil - sold) * 100) / 100;
    p.res.dev = money(p.res.dev + revenue);
    const unmetOil = short - covered;
    const served = x.rest - x.unserved;
    const dark = unmetOil > 0 ? Math.min(served, unmetOil * (x.oil > 0 ? served / x.oil : 2)) : 0;   // plants without fuel
    const missing = x.unserved + dark;
    const shortFrac = x.demand > 0 ? r2(missing / x.demand) : 0;
    const thermalOut = served - dark;
    e.last = { demand: x.demand, thermal: r2(thermalOut), renewable: r2(x.renewable), nuclear: r2(x.nuclear), oilBurned: r2((burnt.get(p.id) ?? 0) + covered),
      uranium: x.uranium, bought: r2(bought), cost, sold: r2(sold), revenue, short: shortFrac, price };
    if (shortFrac > 0) {
      steady(p, Math.round(stabilityOf(p) - shortFrac * 10) - stabilityOf(p), 'power');
      if (shortFrac >= 0.15) { log(s, `🔌 ${p.name} ran out of energy: ${Math.round(shortFrac * 100)}% of demand unmet${x.unserved > 0 ? ' (too few power plants)' : ''}. Factories stand still.`); news(s, { kind: 'blackout', a: p.id, n: Math.round(shortFrac * 100), tone: -2 }); systemChat(s, `🔌 Energy shortage: ${Math.round(shortFrac * 100)}% of demand went unmet and factories stand still.`, [p.id]); }
    }
    (e.hist ??= []).push({ turn: s.turn, demand: x.demand, supply: r2(x.demand - missing), stock: p.res.oil, price });
    if (e.hist.length > 40) e.hist.splice(0, e.hist.length - 40);
  }
  if (price >= OIL_BASE * 2.2) news(s, { kind: 'oil_price', a: 'world', n: price, tone: -1 });
}

/** Income lost to last turn's energy shortage (factories without power). */
export const energyFactor = (p: Player) => 1 - 0.6 * (p.energy?.last?.short ?? 0);
/** Inflation from paying abroad for energy and from dear oil (points a year). */
export function energyInflation(s: GameState, p: Player) {
  const l = p.energy?.last;
  if (!l) return 0;
  return Math.min(4, (l.cost / Math.max(1, nominalGdp(p))) * 25 + Math.max(0, l.price / OIL_BASE - 1) * 0.8 + l.short * 6);
}

export function buildPlant(s: GameState, pid: string, kind: PlantKind) {
  check(s.phase === 'econ_purchase', 'Power plants are built in the purchasing step');
  const spec = PLANTS[kind];
  check(spec, 'Unknown plant');
  const p = getPlayer(s, pid);
  check(!spec.tech || has(p, spec.tech), `Requires ${spec.tech?.replace(/_/g, ' ')}`);
  pay(p, spec.cost, spec.name.toLowerCase());
  energyOf(p).plants[kind]++;
  log(s, `${spec.icon} ${p.name} built a ${spec.name.toLowerCase()}.`);
}
export function setEnergy(s: GameState, pid: string, reserveTurns: number, sell: boolean) {
  check(Number.isFinite(reserveTurns) && reserveTurns >= 0 && reserveTurns <= 20, 'Keep 0-20 turns of oil');
  const e = energyOf(getPlayer(s, pid));
  e.reserveTurns = Math.round(reserveTurns); e.sell = !!sell;
}
