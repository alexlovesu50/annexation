// The way from anywhere in the game to a technology in the science tab.
import { TECH_BY_ID, fieldOf, type TechField, type TechId } from '../shared/tech';
import { say, type M } from './guide/say';
import { t as tr } from './i18n';
import { Icon } from './ui-icons';

/** Which field the science tab shows, and the technology someone came for, and when. Kept while the tab is closed. */
export const looking: { field: TechField | null; tech: TechId | null; at: number } = { field: null, tech: null, at: 0 };
export function goResearch(id: TechId) {
  looking.field = fieldOf(id); looking.tech = id; looking.at = Date.now();
  window.dispatchEvent(new CustomEvent('annex:gofor', { detail: { tab: 'science' } }));
  window.dispatchEvent(new CustomEvent('annex:research'));
}
const T = {
  need: ['Research {a}', '{a} 연구하기', 'Исследовать: {a}', '研究{a}'],
  air: ['Research air defense', '방공 기술 연구하기', 'Исследовать средства ПВО', '研究防空科技'],
} satisfies Record<string, M>;
/** A button to the science tab: for a technology that is missing, or (radar_1) the defense field. */
export function ResearchLink({ id, missing }: { id: TechId; missing?: boolean }) {
  return <button className="linkish rs-link" onClick={() => goResearch(id)} data-notr><Icon n="science" size={13} /> {missing ? say(T.need, { a: tr(TECH_BY_ID[id].name) }) : say(T.air)} ›</button>;
}
