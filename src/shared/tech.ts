/** The science tree: every technology of a nation, civil and military, with what each needs first. Research happens in
 *  the purchasing step: a project takes a laboratory and some turns. Each technology changes the rules a little.
 *  Trying things out (test flights, nuclear tests) is not research: that is in the Military tab. */
import type { GameState, Player, TechTrack, UnitType } from './types';
import { ENRICH_TECH_COSTS, UNITS } from './data';

export type TechField = 'basics' | 'energy' | 'economy' | 'society' | 'aerospace' | 'defense';
export type TechId =
  | 'scientific_method' | 'electromagnetism' | 'radio' | 'computing' | 'power_grid' | 'renewable_energy' | 'enrichment' | 'nuclear_power'
  | 'rocketry' | 'srbm' | 'mrbm' | 'irbm' | 'icbm' | 'guided_missiles' | 'solid_rocket_motors' | 'guidance_control' | 'metallurgy' | 'composite_armor'
  | 'naval_engineering' | 'aegis' | 'sm2' | 'sm6' | 'sm3'
  | 'industrialization' | 'green_revolution' | 'banking' | 'central_bank' | 'stock_exchange'
  | 'printing' | 'philosophy' | 'fine_arts' | 'broadcasting' | 'internet' | 'architecture' | 'public_health' | 'vaccines' | 'diplomatic_corps'
  | 'radar_1' | 'radar_2' | 'radar_3' | 'radar_4' | 'radar_5' | 'sam_1' | 'sam_2' | 'sam_3' | 'hit_to_kill'
  | 'avionics_1' | 'avionics_2' | 'avionics_3' | 'ecm_1' | 'ecm_2' | 'ecm_3' | 'stealth_1' | 'stealth_2';

export interface TechNode {
  id: TechId;
  name: string;
  requires: TechId[];
  cost: { dev: number; iron?: number; oil?: number; grain?: number };
  effect: string;
  tier?: [TechTrack, number];
}

export const TECH: TechNode[] = [
  // foundations and energy
  { id: 'scientific_method', name: 'Scientific Method', requires: [], cost: { dev: 12 }, effect: 'One more laboratory, and research succeeds more often.' },
  { id: 'electromagnetism', name: 'Electromagnetism', requires: [], cost: { dev: 10, iron: 1 }, effect: 'Foundation of electronics: leads to radio and computing.' },
  { id: 'radio', name: 'Radio', requires: ['electromagnetism'], cost: { dev: 12, iron: 2 }, effect: 'Radar sites detect 10% better. Leads to better radars, jamming and broadcasting.' },
  { id: 'computing', name: 'Computing', requires: ['electromagnetism'], cost: { dev: 18, iron: 2 }, effect: 'All research costs 10% less money. One more spy operation a turn, and cyber attacks.' },
  { id: 'power_grid', name: 'Power Grid', requires: ['electromagnetism', 'industrialization'], cost: { dev: 14, iron: 3 }, effect: 'Thermal power plants get 3 energy from each oil instead of 2.5.' },
  { id: 'renewable_energy', name: 'Renewable Energy', requires: ['power_grid'], cost: { dev: 20, iron: 3 }, effect: 'Build solar and wind farms (energy without fuel, less in bad weather). Your nation pollutes 60% less; money income +5%.' },
  { id: 'enrichment', name: 'Uranium Enrichment', requires: ['electromagnetism', 'metallurgy'], cost: ENRICH_TECH_COSTS[0], effect: 'Build enrichment centers: uranium for power plants, nuclear tests and warheads. Cheaper once other nations know how.' },
  { id: 'nuclear_power', name: 'Nuclear Power', requires: ['enrichment', 'power_grid', 'computing'], cost: { dev: 24, iron: 5 }, effect: 'Build nuclear power plants: 12 energy each from half a uranium a turn.' },
  // materials, rockets, missiles and ships
  { id: 'metallurgy', name: 'Metallurgy', requires: [], cost: { dev: 12, iron: 4 }, effect: 'Iron income +15%.' },
  { id: 'composite_armor', name: 'Composite Armor', requires: ['metallurgy', 'computing'], cost: { dev: 22, iron: 6 }, effect: 'Tanks, mechanized infantry and artillery use half the combat supplies.' },
  { id: 'rocketry', name: 'Rocketry', requires: [], cost: { dev: 14, iron: 2, oil: 2 }, effect: 'Build a launch pad and fly test rockets. Leads to ballistic missiles and SAM batteries.' },
  { id: 'solid_rocket_motors', name: 'Solid Rocket Motors', requires: ['rocketry'], cost: { dev: 18, iron: 3, oil: 2 }, effect: 'Launch vehicles: SAM batteries reach 250 km farther and climb to 40 km.' },
  { id: 'guided_missiles', name: 'Guided Missiles', requires: ['solid_rocket_motors', 'radio'], cost: { dev: 20, iron: 3, oil: 2 }, effect: 'SAM batteries hit 10% more often.' },
  { id: 'guidance_control', name: 'Guidance & Control', requires: ['guided_missiles', 'computing'], cost: { dev: 22, iron: 3, oil: 1 }, effect: 'Control: SAM batteries reach another 250 km, climb to 100 km and hit 5% more often.' },
  { id: 'srbm', name: 'Short-Range Ballistic Missiles', requires: ['rocketry'], cost: { dev: 16, iron: 3, oil: 2 }, effect: 'Build SRBMs on your city territories: they strike enemy troops or facilities up to 3 territories away.' },
  { id: 'mrbm', name: 'Medium-Range Ballistic Missiles', requires: ['srbm'], cost: { dev: 20, iron: 3, oil: 2 }, effect: 'Build MRBMs: strike up to 5 territories away.' },
  { id: 'irbm', name: 'Intermediate-Range Ballistic Missiles', requires: ['mrbm', 'solid_rocket_motors'], cost: { dev: 24, iron: 4, oil: 3 }, effect: 'Build IRBMs: reach 8 territories and destroy up to two units.' },
  { id: 'icbm', name: 'Intercontinental Ballistic Missiles', requires: ['irbm', 'guidance_control'], cost: { dev: 34, iron: 6, oil: 4 }, effect: 'Build ICBMs: strike anywhere on Earth. Only SM-3 ships and THAAD batteries with Hit-to-Kill can stop them.' },
  { id: 'naval_engineering', name: 'Naval Engineering', requires: [], cost: { dev: 14, iron: 4 }, effect: 'Ships cost 10% less money.' },
  { id: 'aegis', name: 'Aegis Combat System', requires: ['naval_engineering', 'radar_3', 'guided_missiles'], cost: { dev: 30, iron: 6, oil: 2 }, effect: 'Your destroyers and cruisers become Aegis ships: their radar spots aircraft over their own and neighbouring tiles.' },
  { id: 'sm2', name: 'SM-2 Missile', requires: ['aegis'], cost: { dev: 22, iron: 4, oil: 2 }, effect: 'Aegis ships fire SM-2 at aircraft over their own and neighbouring tiles (45% per salvo, 2 salvos a turn). In battle they stop missiles up to 6 km away: 50% a shot.' },
  { id: 'sm6', name: 'SM-6 Missile', requires: ['sm2', 'computing'], cost: { dev: 26, iron: 5, oil: 3 }, effect: 'Aegis salvos hit 60%, reach two tiles, and stay as deadly against low flights. In battle they stop missiles up to 10 km away: 65% a shot.' },
  { id: 'sm3', name: 'SM-3 Missile', requires: ['sm6'], cost: { dev: 32, iron: 6, oil: 4 }, effect: 'Aegis ships can shoot down ballistic missiles, conventional or nuclear, passing within two tiles: 40% per ship, two ships at most.' },
  // economy
  { id: 'industrialization', name: 'Industrialization', requires: [], cost: { dev: 15, iron: 4 }, effect: 'Money income +10%.' },
  { id: 'green_revolution', name: 'Green Revolution', requires: ['industrialization'], cost: { dev: 14, grain: 2, oil: 2 }, effect: 'Grain income +20%.' },
  { id: 'banking', name: 'Banking', requires: [], cost: { dev: 10 }, effect: 'Issue government bonds and trade gold.' },
  { id: 'central_bank', name: 'Central Bank', requires: ['banking'], cost: { dev: 16 }, effect: 'Set your policy interest rate. Bond yields 0.5 points lower.' },
  { id: 'stock_exchange', name: 'Stock Exchange', requires: ['banking'], cost: { dev: 14 }, effect: 'Invest in the stock markets of other nations (and your own).' },
  // culture and society
  { id: 'printing', name: 'Printing Press', requires: [], cost: { dev: 8 }, effect: 'Culture +1 a turn.' },
  { id: 'broadcasting', name: 'Broadcasting', requires: ['printing', 'radio'], cost: { dev: 16, iron: 1 }, effect: 'Culture +50%.' },
  { id: 'internet', name: 'Internet', requires: ['broadcasting', 'computing'], cost: { dev: 22, iron: 2 }, effect: 'Culture +50% more; research 10% cheaper.' },
  { id: 'fine_arts', name: 'Fine Arts', requires: ['printing'], cost: { dev: 12 }, effect: 'Build cultural centers (museums, theatres) in your cities: +2 culture a turn each.' },
  { id: 'architecture', name: 'Architecture', requires: ['fine_arts', 'industrialization'], cost: { dev: 18, iron: 3 }, effect: 'Commission landmark buildings: great works that also draw tourists.' },
  { id: 'philosophy', name: 'Philosophy', requires: ['printing'], cost: { dev: 10 }, effect: 'Stability settles back to calm 50% faster after shocks.' },
  { id: 'public_health', name: 'Public Health', requires: ['printing'], cost: { dev: 12, grain: 2 }, effect: 'Epidemics hit your nation half as hard and spread to it less.' },
  { id: 'vaccines', name: 'Vaccines', requires: ['public_health', 'computing'], cost: { dev: 20, grain: 2 }, effect: 'Epidemics end in your nation after one turn.' },
  { id: 'diplomatic_corps', name: 'Diplomatic Corps', requires: ['printing'], cost: { dev: 10 }, effect: 'Embassies cost half; +0.5 vote in the World Assembly.' },
  // the war in the air; `tier`: a step of a military track, kept in Player.tech
  { id: 'radar_1', name: 'Search Radar', requires: ['electromagnetism'], cost: { dev: 7, iron: 3, oil: 1 }, tier: ['radar', 1], effect: 'Build radar sites: 250 km, a 120° sector.' },
  { id: 'radar_2', name: 'Pulse-Doppler Radar', requires: ['radar_1', 'radio'], cost: { dev: 9, iron: 4, oil: 2 }, tier: ['radar', 2], effect: 'Radar sites reach 400 km over 180° and detect 10% better.' },
  { id: 'radar_3', name: 'Phased-Array Radar', requires: ['radar_2', 'computing'], cost: { dev: 12, iron: 5, oil: 3 }, tier: ['radar', 3], effect: 'Radar sites see 550 km all round and detect another 15% better. Needed for Aegis.' },
  { id: 'radar_4', name: 'Over-the-Horizon Radar', requires: ['radar_3'], cost: { dev: 14, iron: 6, oil: 4 }, tier: ['radar', 4], effect: 'Radar sites see 750 km all round.' },
  { id: 'radar_5', name: 'Early-Warning Network', requires: ['radar_4'], cost: { dev: 16, iron: 7, oil: 5 }, tier: ['radar', 5], effect: 'Radar sites see 1000 km all round.' },
  { id: 'sam_1', name: 'Patriot PAC-2', requires: ['rocketry'], cost: { dev: 7, iron: 3, oil: 1 }, tier: ['sam', 1], effect: 'Recruit SAM batteries. Each salvo hits aircraft 35% of the time and may stop SRBMs and MRBMs.' },
  { id: 'sam_2', name: 'Patriot PAC-3', requires: ['sam_1', 'guided_missiles'], cost: { dev: 9, iron: 4, oil: 2 }, tier: ['sam', 2], effect: 'Every battery is refitted: aircraft 50%, much better against SRBMs and MRBMs, and a small chance against IRBMs.' },
  { id: 'sam_3', name: 'THAAD', requires: ['sam_2', 'guidance_control'], cost: { dev: 12, iron: 5, oil: 3 }, tier: ['sam', 3], effect: 'Every battery is refitted: aircraft 65%, IRBMs 40%. Each shields territories up to two away.' },
  { id: 'hit_to_kill', name: 'Hit-to-Kill Interceptors', requires: ['sam_3'], cost: { dev: 30, iron: 5, oil: 3 }, effect: 'THAAD batteries can also stop ICBMs, and any battery can shoot down an enemy low-orbit satellite passing within its reach.' },
  { id: 'avionics_1', name: 'Airborne Radar', requires: ['electromagnetism'], cost: { dev: 7, iron: 3, oil: 1 }, tier: ['avionics', 1], effect: 'Fighters +1 in air combat; they intercept within 700 km.' },
  { id: 'avionics_2', name: 'Long-Range Air-to-Air Missiles', requires: ['avionics_1', 'radio'], cost: { dev: 9, iron: 4, oil: 2 }, tier: ['avionics', 2], effect: 'Fighters +2 in air combat; they intercept within 850 km.' },
  { id: 'avionics_3', name: 'Sensor Fusion', requires: ['avionics_2', 'computing'], cost: { dev: 12, iron: 5, oil: 3 }, tier: ['avionics', 3], effect: 'Fighters +3 in air combat; they intercept within 1000 km.' },
  { id: 'ecm_1', name: 'Radar Jammers', requires: ['radio'], cost: { dev: 7, iron: 3, oil: 1 }, tier: ['ecm', 1], effect: 'Enemy radars and missiles work 8% worse against your aircraft.' },
  { id: 'ecm_2', name: 'Decoys and Chaff', requires: ['ecm_1'], cost: { dev: 9, iron: 4, oil: 2 }, tier: ['ecm', 2], effect: 'Enemy radars and missiles work 15% worse against your aircraft.' },
  { id: 'ecm_3', name: 'Digital Jamming', requires: ['ecm_2', 'computing'], cost: { dev: 12, iron: 5, oil: 3 }, tier: ['ecm', 3], effect: 'Enemy radars and missiles work 22% worse against your aircraft.' },
  { id: 'stealth_1', name: 'Radar-Absorbing Skin', requires: ['metallurgy', 'radar_2'], cost: { dev: 7, iron: 3, oil: 1 }, tier: ['stealth', 1], effect: 'Your bombers are detected 35% less (half of that when fighters fly along).' },
  { id: 'stealth_2', name: 'Stealth Shaping', requires: ['stealth_1', 'composite_armor'], cost: { dev: 9, iron: 4, oil: 2 }, tier: ['stealth', 2], effect: 'Your bombers are detected 55% less (half of that when fighters fly along).' },
];
export const TECH_BY_ID = Object.fromEntries(TECH.map((t) => [t.id, t])) as Record<TechId, TechNode>;

/** One line of technology is one card: its steps are learned in order, each better than the last. */
export interface TechLine { id: string; name: string; icon: string; steps: TechId[] }
/** The fields are branches of knowledge, all on one level: not where a thing is used (a battle) nor what is built with it. */
export const TECH_FIELDS: { id: TechField; name: string; lines: TechLine[] }[] = [
  { id: 'basics', name: 'Basic science', lines: [
    { id: 'method', name: 'Research methods', icon: '🔬', steps: ['scientific_method'] },
    { id: 'electronics', name: 'Electronics', icon: '📻', steps: ['electromagnetism', 'radio'] },
    { id: 'computing', name: 'Computers', icon: '💻', steps: ['computing'] },
    { id: 'materials', name: 'Materials', icon: '⛓', steps: ['metallurgy'] },
  ] },
  { id: 'energy', name: 'Energy', lines: [
    { id: 'power', name: 'Electric power', icon: '💡', steps: ['power_grid', 'renewable_energy'] },
    { id: 'nuclear', name: 'Nuclear technology', icon: '⚛', steps: ['enrichment', 'nuclear_power'] },
  ] },
  { id: 'economy', name: 'Economy', lines: [
    { id: 'industry', name: 'Industry', icon: '🏭', steps: ['industrialization'] },
    { id: 'farming', name: 'Farming', icon: '🌾', steps: ['green_revolution'] },
    { id: 'finance', name: 'Finance', icon: '🏦', steps: ['banking', 'central_bank'] },
    { id: 'shares', name: 'Stock market', icon: '📈', steps: ['stock_exchange'] },
  ] },
  { id: 'society', name: 'Society and culture', lines: [
    { id: 'media', name: 'Media', icon: '📰', steps: ['printing', 'broadcasting', 'internet'] },
    { id: 'arts', name: 'Arts', icon: '🎨', steps: ['fine_arts', 'architecture'] },
    { id: 'thought', name: 'Thought', icon: '📜', steps: ['philosophy'] },
    { id: 'medicine', name: 'Medicine', icon: '🩺', steps: ['public_health', 'vaccines'] },
    { id: 'diplomacy', name: 'Diplomacy', icon: '🕊', steps: ['diplomatic_corps'] },
  ] },
  { id: 'aerospace', name: 'Aerospace', lines: [
    { id: 'rockets', name: 'Rockets', icon: '🚀', steps: ['rocketry', 'solid_rocket_motors', 'guided_missiles', 'guidance_control'] },
    { id: 'avionics', name: 'Fighter equipment', icon: '✈', steps: ['avionics_1', 'avionics_2', 'avionics_3'] },
    { id: 'stealth', name: 'Stealth', icon: '🌑', steps: ['stealth_1', 'stealth_2'] },
    { id: 'ecm', name: 'Jamming', icon: '〰', steps: ['ecm_1', 'ecm_2', 'ecm_3'] },
  ] },
  { id: 'defense', name: 'National defense', lines: [
    { id: 'radar', name: 'Radar', icon: '📡', steps: ['radar_1', 'radar_2', 'radar_3', 'radar_4', 'radar_5'] },
    { id: 'sam', name: 'Air-defense missiles', icon: '🛡', steps: ['sam_1', 'sam_2', 'sam_3', 'hit_to_kill'] },
    { id: 'ballistic', name: 'Ballistic missiles', icon: '🎯', steps: ['srbm', 'mrbm', 'irbm', 'icbm'] },
    { id: 'armour', name: 'Tank armor', icon: '🪖', steps: ['composite_armor'] },
    { id: 'ships', name: 'Warships', icon: '⚓', steps: ['naval_engineering', 'aegis'] },
    { id: 'standard', name: 'Ship missiles', icon: '🌊', steps: ['sm2', 'sm6', 'sm3'] },
  ] },
];
export const fieldOf = (id: TechId) => TECH_FIELDS.find((f) => f.lines.some((l) => l.steps.includes(id)))!.id;
/** Laboratories: research projects that can run at once. */
export const LABS = 3;

type Knows = Pick<Player, 'research'> & Partial<Pick<Player, 'tech' | 'hasEnrichTech'>>;
export function has(p: Knows | undefined, id: TechId): boolean {
  if (!p) return false;
  if (id === 'enrichment') return !!p.hasEnrichTech;
  const tier = TECH_BY_ID[id]?.tier;
  return tier ? (p.tech?.[tier[0]] ?? 0) >= tier[1] : !!p.research?.includes(id);
}
/** A technology becomes known, by research or by theft. */
export function learn(p: Player, id: TechId) {
  const tier = TECH_BY_ID[id].tier;
  if (id === 'enrichment') p.hasEnrichTech = true;
  else if (tier) (p.tech ??= {})[tier[0]] = Math.max(p.tech[tier[0]] ?? 0, tier[1]);
  else if (!has(p, id)) (p.research ??= []).push(id);
}
/** How many technologies a nation knows, civil and military. */
export const techCount = (p: Knows) => TECH.reduce((n, t) => n + (has(p, t.id) ? 1 : 0), 0);
export function researchCost(s: Pick<GameState, 'enrichTechBuyers'>, p: Player, id: TechId): TechNode['cost'] {
  // the secret of enrichment gets out: cheaper for those who come later
  if (id === 'enrichment') return ENRICH_TECH_COSTS[Math.min(s.enrichTechBuyers.length, ENRICH_TECH_COSTS.length - 1)];
  const base = TECH_BY_ID[id].cost;
  const cut = (has(p, 'computing') ? 0.1 : 0) + (has(p, 'internet') ? 0.1 : 0);
  // science gets dearer the more a nation already knows
  const climb = 1.5 + 0.13 * techCount(p);
  return { ...base, dev: Math.ceil(base.dev * climb * (1 - cut)) };
}
export const researchSlots = (p: Player) => LABS + (has(p, 'scientific_method') ? 1 : 0);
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

/** Games saved while radar theory and phased arrays were technologies of their own: they are steps of radar now. */
export function mendResearch(s: GameState) {
  const old: Record<string, number> = { radar_theory: 2, phased_array: 3 };
  for (const p of s.players) {
    for (const [id, n] of Object.entries(old)) if ((p.research as string[] | undefined)?.includes(id)) (p.tech ??= {}).radar = Math.max(p.tech.radar ?? 0, n);
    if (p.research) p.research = p.research.filter((id) => id in TECH_BY_ID);
    if (p.projects) p.projects = p.projects.filter((x) => x.tech in TECH_BY_ID);
  }
}
