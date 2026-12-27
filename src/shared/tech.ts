/** The science tree: nodes with prerequisites. Research happens in the purchasing step, at most
 *  RESEARCH_PER_TURN nodes a turn (one more with the Scientific Method). Each node changes the rules a little. */
import type { Player, UnitType } from './types';
import { UNITS } from './data';

export type TechField = 'science' | 'physics' | 'military' | 'naval' | 'economy' | 'culture' | 'society';
export type TechId =
  | 'scientific_method' | 'electromagnetism' | 'radio' | 'radar_theory' | 'computing' | 'phased_array'
  | 'rocketry' | 'srbm' | 'mrbm' | 'irbm' | 'icbm' | 'guided_missiles' | 'solid_rocket_motors' | 'guidance_control' | 'hit_to_kill' | 'metallurgy' | 'composite_armor'
  | 'naval_engineering' | 'aegis' | 'sm2' | 'sm6' | 'sm3'
  | 'industrialization' | 'green_revolution' | 'banking' | 'central_bank' | 'stock_exchange'
  | 'printing' | 'philosophy' | 'fine_arts' | 'broadcasting' | 'internet'
  | 'public_health' | 'vaccines' | 'renewable_energy' | 'diplomatic_corps' | 'architecture' | 'power_grid' | 'nuclear_power';

export interface TechNode {
  id: TechId;
  name: string;
  field: TechField;
  requires: TechId[];
  cost: { dev: number; iron?: number; oil?: number; grain?: number };
  effect: string;
}

export const TECH_FIELDS: { id: TechField; name: string }[] = [
  { id: 'science', name: 'Science' }, { id: 'physics', name: 'Physics & electronics' }, { id: 'military', name: 'Weapons' },
  { id: 'naval', name: 'Navy' }, { id: 'economy', name: 'Economy & finance' }, { id: 'culture', name: 'Culture & arts' },
  { id: 'society', name: 'Health, environment & diplomacy' },
];

export const TECH: TechNode[] = [
  { id: 'scientific_method', name: 'Scientific Method', field: 'science', requires: [], cost: { dev: 12 }, effect: 'Research one more technology per turn.' },
  { id: 'electromagnetism', name: 'Electromagnetism', field: 'physics', requires: [], cost: { dev: 10, iron: 1 }, effect: 'Foundation of electronics: leads to radio and computing.' },
  { id: 'radio', name: 'Radio', field: 'physics', requires: ['electromagnetism'], cost: { dev: 12, iron: 2 }, effect: 'Radar sites detect 10% better. Leads to radar theory and broadcasting.' },
  { id: 'radar_theory', name: 'Radar Theory', field: 'physics', requires: ['radio'], cost: { dev: 16, iron: 3 }, effect: 'Radar sites detect another 10% better.' },
  { id: 'computing', name: 'Computing', field: 'physics', requires: ['electromagnetism'], cost: { dev: 18, iron: 2 }, effect: 'All research costs 10% less money.' },
  { id: 'phased_array', name: 'Phased-Array Radar', field: 'physics', requires: ['radar_theory', 'computing'], cost: { dev: 24, iron: 4 }, effect: 'Radar sites detect another 15% better. Needed for Aegis.' },
  { id: 'rocketry', name: 'Rocketry', field: 'military', requires: [], cost: { dev: 14, iron: 2, oil: 2 }, effect: 'Leads to guided missiles and the SM-3.' },
  { id: 'srbm', name: 'Short-Range Ballistic Missiles', field: 'military', requires: ['rocketry'], cost: { dev: 16, iron: 3, oil: 2 }, effect: 'Build SRBMs on your city territories: they strike enemy troops or facilities up to 3 territories away.' },
  { id: 'mrbm', name: 'Medium-Range Ballistic Missiles', field: 'military', requires: ['srbm'], cost: { dev: 20, iron: 3, oil: 2 }, effect: 'Build MRBMs: strike up to 5 territories away.' },
  { id: 'irbm', name: 'Intermediate-Range Ballistic Missiles', field: 'military', requires: ['mrbm', 'solid_rocket_motors'], cost: { dev: 24, iron: 4, oil: 3 }, effect: 'Build IRBMs: reach 8 territories and destroy up to two units.' },
  { id: 'icbm', name: 'Intercontinental Ballistic Missiles', field: 'military', requires: ['irbm', 'guidance_control'], cost: { dev: 34, iron: 6, oil: 4 }, effect: 'Build ICBMs: strike anywhere on Earth. Only SM-3 ships and THAAD batteries with Hit-to-Kill can stop them.' },
  { id: 'guided_missiles', name: 'Guided Missiles', field: 'military', requires: ['rocketry', 'radio'], cost: { dev: 20, iron: 3, oil: 2 }, effect: 'SAM batteries hit 10% more often.' },
  { id: 'solid_rocket_motors', name: 'Solid Rocket Motors', field: 'military', requires: ['rocketry'], cost: { dev: 18, iron: 3, oil: 2 }, effect: 'Launch vehicles: SAM batteries reach 250 km farther and climb to 40 km.' },
  { id: 'guidance_control', name: 'Guidance & Control', field: 'military', requires: ['guided_missiles', 'computing'], cost: { dev: 22, iron: 3, oil: 1 }, effect: 'Control: SAM batteries reach another 250 km, climb to 100 km and hit 5% more often.' },
  { id: 'hit_to_kill', name: 'Hit-to-Kill Interceptors', field: 'military', requires: ['solid_rocket_motors', 'guidance_control'], cost: { dev: 30, iron: 5, oil: 3 }, effect: 'SAM interceptors climb out of the atmosphere (600 km): a battery can shoot down an enemy low-orbit satellite passing within its reach. THAAD batteries can also stop ICBMs.' },
  { id: 'metallurgy', name: 'Metallurgy', field: 'military', requires: [], cost: { dev: 12, iron: 4 }, effect: 'Iron income +15%.' },
  { id: 'composite_armor', name: 'Composite Armor', field: 'military', requires: ['metallurgy', 'computing'], cost: { dev: 22, iron: 6 }, effect: 'Tanks, mechanized infantry and artillery use half the combat supplies.' },
  { id: 'naval_engineering', name: 'Naval Engineering', field: 'naval', requires: [], cost: { dev: 14, iron: 4 }, effect: 'Ships cost 10% less money.' },
  { id: 'aegis', name: 'Aegis Combat System', field: 'naval', requires: ['phased_array', 'guided_missiles', 'naval_engineering'], cost: { dev: 30, iron: 6, oil: 2 },
    effect: 'Your destroyers and cruisers become Aegis ships: their radar spots aircraft over their own and neighbouring tiles.' },
  { id: 'sm2', name: 'SM-2 Missile', field: 'naval', requires: ['aegis'], cost: { dev: 22, iron: 4, oil: 2 }, effect: 'Aegis ships fire SM-2 at aircraft over their own and neighbouring tiles (45% per salvo, 2 salvos a turn).' },
  { id: 'sm6', name: 'SM-6 Missile', field: 'naval', requires: ['sm2', 'computing'], cost: { dev: 26, iron: 5, oil: 3 }, effect: 'Aegis salvos hit 60%, reach two tiles, and stay as deadly against low flights.' },
  { id: 'sm3', name: 'SM-3 Missile', field: 'naval', requires: ['sm2', 'rocketry'], cost: { dev: 32, iron: 6, oil: 4 }, effect: 'Aegis ships can shoot down ballistic missiles, conventional or nuclear, passing within two tiles: 40% per ship, two ships at most.' },
  { id: 'industrialization', name: 'Industrialization', field: 'economy', requires: [], cost: { dev: 15, iron: 4 }, effect: 'Money income +10%.' },
  { id: 'green_revolution', name: 'Green Revolution', field: 'economy', requires: ['industrialization'], cost: { dev: 14, grain: 2, oil: 2 }, effect: 'Grain income +20%.' },
  { id: 'banking', name: 'Banking', field: 'economy', requires: [], cost: { dev: 10 }, effect: 'Issue government bonds and trade gold.' },
  { id: 'central_bank', name: 'Central Bank', field: 'economy', requires: ['banking'], cost: { dev: 16 }, effect: 'Set your policy interest rate. Bond yields 0.5 points lower.' },
  { id: 'stock_exchange', name: 'Stock Exchange', field: 'economy', requires: ['banking'], cost: { dev: 14 }, effect: 'Invest in the stock markets of other nations (and your own).' },
  { id: 'printing', name: 'Printing Press', field: 'culture', requires: [], cost: { dev: 8 }, effect: 'Culture +1 a turn.' },
  { id: 'philosophy', name: 'Philosophy', field: 'culture', requires: ['printing'], cost: { dev: 10 }, effect: 'Stability settles back to calm 50% faster after shocks.' },
  { id: 'fine_arts', name: 'Fine Arts', field: 'culture', requires: ['printing'], cost: { dev: 12 }, effect: 'Build cultural centers (museums, theatres) in your cities: +2 culture a turn each.' },
  { id: 'broadcasting', name: 'Broadcasting', field: 'culture', requires: ['radio', 'printing'], cost: { dev: 16, iron: 1 }, effect: 'Culture +50%.' },
  { id: 'architecture', name: 'Architecture', field: 'culture', requires: ['fine_arts', 'industrialization'], cost: { dev: 18, iron: 3 }, effect: 'Commission landmark buildings: great works that also draw tourists.' },
  { id: 'public_health', name: 'Public Health', field: 'society', requires: ['printing'], cost: { dev: 12, grain: 2 }, effect: 'Epidemics hit your nation half as hard and spread to it less.' },
  { id: 'vaccines', name: 'Vaccines', field: 'society', requires: ['public_health', 'computing'], cost: { dev: 20, grain: 2 }, effect: 'Epidemics end in your nation after one turn.' },
  { id: 'power_grid', name: 'Power Grid', field: 'economy', requires: ['electromagnetism', 'industrialization'], cost: { dev: 14, iron: 3 }, effect: 'Thermal power plants get 3 energy from each oil instead of 2.5.' },
  { id: 'renewable_energy', name: 'Renewable Energy', field: 'society', requires: ['power_grid'], cost: { dev: 20, iron: 3 }, effect: 'Build solar and wind farms (energy without fuel, less in bad weather). Your nation pollutes 60% less; money income +5%.' },
  { id: 'nuclear_power', name: 'Nuclear Power', field: 'physics', requires: ['power_grid', 'computing'], cost: { dev: 24, iron: 5 }, effect: 'Build nuclear power plants: 12 energy each from half a uranium a turn.' },
  { id: 'diplomatic_corps', name: 'Diplomatic Corps', field: 'society', requires: ['printing'], cost: { dev: 10 }, effect: 'Embassies cost half; +0.5 vote in the World Assembly.' },
  { id: 'internet', name: 'Internet', field: 'culture', requires: ['computing', 'broadcasting'], cost: { dev: 22, iron: 2 }, effect: 'Culture +50% more; research 10% cheaper.' },
];
export const TECH_BY_ID = Object.fromEntries(TECH.map((t) => [t.id, t])) as Record<TechId, TechNode>;
/** Laboratories: research projects that can run at once. */
export const RESEARCH_PER_TURN = 2;

export const has = (p: Pick<Player, 'research'> | undefined, id: TechId) => !!p?.research?.includes(id);
export function researchCost(p: Player, id: TechId) {
  const base = TECH_BY_ID[id].cost;
  const cut = (has(p, 'computing') ? 0.1 : 0) + (has(p, 'internet') ? 0.1 : 0);
  // science gets dearer the more a nation already knows
  const climb = 1.6 + 0.2 * (p.research?.length ?? 0);
  return { ...base, dev: Math.ceil(base.dev * climb * (1 - cut)) };
}
export const researchSlots = (p: Player) => RESEARCH_PER_TURN + (has(p, 'scientific_method') ? 1 : 0);
export const inResearch = (p: Player, id: TechId) => !!p.projects?.some((x) => x.tech === id);
export const canResearch = (p: Player, id: TechId) => !has(p, id) && !inResearch(p, id) && TECH_BY_ID[id].requires.every((r) => has(p, r));
/** Chance a project succeeds at the start of a turn, after `turns` turns of work (1 on the first roll).
 *  Cheap techs usually land in 2 turns, the dearest in 4-6; the Scientific Method and computers speed every lab. */
export function researchChance(p: Player, id: TechId, turns: number) {
  const k = Math.max(0.5, Math.min(1.4, 14 / TECH_BY_ID[id].cost.dev));
  const boost = (has(p, 'scientific_method') ? 0.05 : 0) + (has(p, 'computing') ? 0.05 : 0) + (p.path === 'culture' ? 0.1 : 0);
  return Math.min(0.95, Math.round(((0.1 + 0.2 * turns) * k + boost) * 100) / 100);
}

/** What a unit costs this nation (Naval Engineering makes ships cheaper). */
export function unitCost(p: Player, type: UnitType) {
  const c = UNITS[type].cost;
  const base = UNITS[type].domain === 'sea' && has(p, 'naval_engineering') ? { ...c, dev: Math.ceil(c.dev * 0.9) } : c;
  // a mobilised nation's land units are cheaper (conscripts, requisitioned factories)
  return p.soc?.mobilised && UNITS[type].domain === 'land' && base.dev > 1 ? { ...base, dev: base.dev - 1 } : base;
}
