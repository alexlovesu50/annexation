/** Rules other modules ask about: relations between nations, which World Assembly resolutions are in force,
 *  influence (soft power) and great works of art. No turn processing here (see assembly.ts). */
import { pathGoodwill } from '../paths';
import { has, type TechId } from '../tech';
import type { ArtKind, GameState, Player, ResolutionKind, TreatyKind } from '../types';

// ---------- relations ----------
const key = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
export const relationOf = (s: GameState, a: string, b: string) => (a === b ? 100 : s.relations?.[key(a, b)] ?? 0);
/** `why` names the cause for the chief of staff's report. */
export function adjustRelation(s: GameState, a: string, b: string, d: number, why = 'other') {
  if (a === b) return;
  s.relations ??= {};
  const k = key(a, b);
  const was = s.relations[k] ?? 0;
  s.relations[k] = Math.round(Math.max(-100, Math.min(100, was + d)));
  if (s.relations[k] !== was) { const w = ((s.relWhy ??= {})[k] ??= {}); w[why] = (w[why] ?? 0) + s.relations[k] - was; }
}
export const hasEmbassy = (p: Player, other: string) => !!p.embassies?.includes(other);
/** Where relations settle without new events: embassies on both or either side keep them warmer. */
export const relationBaseline = (s: GameState, a: Player, b: Player) => (hasEmbassy(a, b.id) ? 8 : 0) + (hasEmbassy(b, a.id) ? 8 : 0) + treatyBaseline(s, a.id, b.id) + pathGoodwill(a) + pathGoodwill(b);
export function relationLabel(r: number) {
  return r >= 50 ? 'Allied' : r >= 20 ? 'Friendly' : r > -20 ? 'Neutral' : r > -50 ? 'Tense' : 'Hostile';
}

// ---------- resolutions ----------
export type Field = 'culture' | 'environment' | 'economy' | 'health' | 'military';
export interface ResolutionSpec {
  name: string;
  field: Field;
  target?: 'host' | 'nation';   // host: any nation (yourself too); nation: another nation
  grand?: boolean;              // needs two thirds of all the votes; no veto
  judged?: boolean;             // a judgment on its target: two thirds of the votes of all the others, and no veto
  veto?: boolean;               // needs two thirds of the votes, and any permanent Security Council member can block it
  turns: number;               // how long it stays in force
  text: string;
}
export const RESOLUTIONS: Record<ResolutionKind, ResolutionSpec> = {
  world_expo: { name: 'World Expo', field: 'culture', target: 'host', turns: 4, text: 'The host pays 8 money and gains 3 culture, tourism income and a little stability each turn.' },
  cultural_exchange: { name: 'Cultural Exchange Program', field: 'culture', turns: 8, text: 'Every nation gains 1 culture a turn for each nation it is at peace with; relations warm a little each turn.' },
  olympics: { name: 'Olympic Games', field: 'culture', target: 'host', turns: 2, text: 'The host gains 10 culture and 5 stability. Olympic truce for 2 turns: an attacker loses 8 stability and the goodwill of every nation.' },
  climate_accord: { name: 'Climate Accord', field: 'environment', turns: 8, text: 'Every nation produces 15% less oil; pollution builds up half as fast.' },
  reforestation: { name: 'Reforestation Pact', field: 'environment', turns: 6, text: 'Every nation pays 1.5 money a turn; pollution falls by 3 a turn.' },
  free_trade: { name: 'Free Trade Agreement', field: 'economy', turns: 8, text: 'Money income +4% for every nation not under sanctions; trades build twice the goodwill.' },
  sanctions: { name: 'Economic Sanctions', field: 'economy', target: 'nation', turns: 6, text: 'The target earns 20% less money, cannot trade or take foreign investment, and pays 2 points more on its bonds.' },
  development_fund: { name: 'Development Fund', field: 'economy', turns: 6, text: 'Each turn the richer half of nations pays 4% of its money income to the poorer half.' },
  pandemic_preparedness: { name: 'Pandemic Preparedness', field: 'health', turns: 8, text: 'Every nation pays 1 money a turn; epidemics break out and spread half as often.' },
  global_vaccination: { name: 'Global Vaccination Campaign', field: 'health', turns: 1, text: 'Every nation pays up to 3 money; the epidemic ends at once and stability rises by 3.' },
  condemn_aggression: { name: 'Condemn Aggression', field: 'military', target: 'nation', turns: 4, text: 'The target loses 10 stability and the goodwill of those who voted for it, and pays 1.5 points more on its bonds.' },
  arms_limitation: { name: 'Arms Limitation Treaty', field: 'military', turns: 8, text: 'No nation may build more than 3 new units a turn.' },
  maritime_task_force: { name: 'Combined Maritime Task Force', field: 'military', turns: 8, text: 'Every navy escorts every nation\'s merchant shipping, and patrols drive pirates out faster.' },
  law_of_the_sea: { name: 'Law of the Sea Convention', field: 'economy', turns: 10, text: 'Disputed EEZs are shared in peace: working them no longer sours relations, and only a hostile navy can blockade sea facilities.' },
  council_seat: { name: 'Security Council Seat', field: 'military', target: 'host', turns: 1, veto: true, text: 'Gives the nation a permanent seat on the Security Council. Needs two thirds of the votes, and any permanent member can veto it. A seat is lost under sanctions.' },
  nuclear_censure: { name: 'Nuclear Aggression Resolution', field: 'military', target: 'nation', turns: 12, judged: true, text: 'The nation that used a nuclear weapon loses its permanent seat on the Security Council, cannot win one for 12 turns, and is under economic sanctions for 6 turns. Needs two thirds of the votes; the accused has no vote, and nobody can veto it.' },
  reserve_currency: { name: 'Currency Accord', field: 'economy', target: 'host', turns: 12, grand: true, text: 'Needs two thirds of the votes, and nobody can veto it. Its members settle their trade in the host\'s money, so its share of the world\'s money grows faster: the more members, the faster. Nations that vote for it borrow half a point cheaper and share what the host promised to pay; if the host attacks one of them, the accord is over. Replaces any earlier accord.' },
  nuclear_test_ban: { name: 'Nuclear Non-Proliferation Treaty', field: 'military', turns: 12, text: 'No new nuclear weapons, tests or enrichment. A nation that fires one is put under sanctions automatically.' },
};
export const RESOLUTION_ORDER = Object.keys(RESOLUTIONS) as ResolutionKind[];
export const FIELD_NAME: Record<Field, string> = { culture: 'Culture', environment: 'Environment', economy: 'Economy', health: 'Health', military: 'Security' };

export const inForce = (s: GameState, kind: ResolutionKind, target?: string) =>
  !!s.assembly?.active.some((r) => r.kind === kind && r.until >= s.turn && (target === undefined || r.target === target));
/** What the host of a currency accord may promise its members: part of its output, each turn. */
export const ACCORD_SHARES = [0, 0.02, 0.04];
export const accordOf = (s: GameState) => s.assembly?.active.find((r) => r.kind === 'reserve_currency' && r.until >= s.turn);
export const reserveHolder = (s: GameState) => s.reserve?.holder;
export const inAccord = (s: GameState, pid: string) => !!accordOf(s)?.members?.includes(pid);
export const sanctioned = (s: GameState, pid: string) => inForce(s, 'sanctions', pid);

// ---------- influence ----------
/** Soft power: culture, great works, embassies and aid. It adds votes in the World Assembly. */
export function influenceOf(p: Player) {
  return Math.round((p.culture ?? 0) * 0.25 + (p.works?.length ?? 0) * 8 + (p.embassies?.length ?? 0) * 4 + (p.aidGiven ?? 0) * 0.5);
}
export function votesOf(p: Player) {
  return Math.round((1 + Math.min(2, influenceOf(p) / 100) + (has(p, 'diplomatic_corps') ? 0.5 : 0)) * 10) / 10;
}

// ---------- great works ----------
export interface ArtSpec { name: string; title: string; needs: TechId; cost: { dev: number; iron?: number; oil?: number }; culture: number; tourism: number }
export const ART: Record<ArtKind, ArtSpec> = {
  literature: { name: 'Literature', title: 'Novel', needs: 'printing', cost: { dev: 10 }, culture: 2, tourism: 0.3 },
  music: { name: 'Music', title: 'Symphony', needs: 'philosophy', cost: { dev: 12 }, culture: 2, tourism: 0.4 },
  painting: { name: 'Painting', title: 'Painting', needs: 'fine_arts', cost: { dev: 14 }, culture: 2, tourism: 0.6 },
  architecture: { name: 'Architecture', title: 'Landmark', needs: 'architecture', cost: { dev: 20, iron: 3 }, culture: 3, tourism: 1.2 },
  film: { name: 'Film', title: 'Film', needs: 'broadcasting', cost: { dev: 18, oil: 1 }, culture: 3, tourism: 0.6 },
  digital: { name: 'Digital art', title: 'Digital work', needs: 'internet', cost: { dev: 22 }, culture: 4, tourism: 0.5 },
};
export const ART_ORDER = Object.keys(ART) as ArtKind[];
/** Each further work costs 15% more than the last. */
export const artCost = (p: Player, kind: ArtKind) => {
  const c = ART[kind].cost, k = 1.15 ** (p.works?.length ?? 0);
  return { ...c, dev: Math.ceil(c.dev * k) };
};
export const worksCulture = (p: Player) => (p.works ?? []).reduce((a, w) => a + ART[w.kind].culture, 0);
/** Tourism (money a turn, in starting prices) from great works; peace brings more visitors. */
export const tourismOf = (s: GameState, p: Player) =>
  sanctioned(s, p.id) ? 0 : (p.works ?? []).reduce((a, w) => a + ART[w.kind].tourism, 0) * (s.battles.length ? 1 : 1.5);

// ---------- treaties ----------
export interface TreatySpec { name: string; turns: number; text: string; baseline: number }
export const TREATIES: Record<TreatyKind, TreatySpec> = {
  peace: { name: 'Peace Treaty', turns: 8, baseline: 5, text: 'The parties may not attack each other for 8 turns. Ongoing battles run their course.' },
  non_aggression: { name: 'Non-Aggression Pact', turns: 12, baseline: 8, text: 'The parties may not attack each other for 12 turns.' },
  cooperation: { name: 'Cooperation Agreement', turns: 12, baseline: 12, text: 'Economic and scientific cooperation for 12 turns: money income +3% per partner (up to +9%).' },
  alliance: { name: 'Alliance', turns: 20, baseline: 22, text: 'A mutual defense alliance for 20 turns: the allies may not attack each other, share their territory (move, land and base in each other’s land), see what the other sees, and stand by each other in war and in the Assembly.' },
};
export const TREATY_ORDER = Object.keys(TREATIES) as TreatyKind[];
export const treatiesOf = (s: GameState, a: string) => (s.treaties ?? []).filter((t) => t.status === 'in_force' && t.parties.includes(a));
export const treatyBetween = (s: GameState, a: string, b: string, kinds?: TreatyKind[]) =>
  (s.treaties ?? []).find((t) => t.status === 'in_force' && t.parties.includes(a) && t.parties.includes(b) && a !== b && (!kinds || kinds.includes(t.kind)));
/** Bound not to attack each other. */
export const bound = (s: GameState, a: string, b: string) => !!treatyBetween(s, a, b, ['peace', 'non_aggression', 'alliance']);
export const allied = (s: GameState, a: string, b: string) => !!treatyBetween(s, a, b, ['alliance']);
export const alliesOf = (s: GameState, a: string) => [...new Set(treatiesOf(s, a).filter((t) => t.kind === 'alliance').flatMap((t) => t.parties))].filter((x) => x !== a);
export const cooperationPartners = (s: GameState, a: string) => [...new Set(treatiesOf(s, a).filter((t) => t.kind === 'cooperation').flatMap((t) => t.parties))].filter((x) => x !== a).length;
/** Extra warmth relations settle toward because of treaties in force. */
export const treatyBaseline = (s: GameState, a: string, b: string) =>
  Math.max(0, ...(s.treaties ?? []).filter((t) => t.status === 'in_force' && t.parties.includes(a) && t.parties.includes(b)).map((t) => TREATIES[t.kind].baseline));
