// The way from anywhere in the game to a technology in the science tab.
import { TECH_BY_ID, fieldOf, type TechField, type TechId } from '../shared/tech';
import { say, type M } from './guide/say';
import { t as tr } from './i18n';
import { Icon } from './ui-icons';

/** Which field the science tab shows, and the technology someone came for. Kept while the tab is closed. */
export const looking: { field: TechField | null; tech: TechId | null } = { field: null, tech: null };
export function goResearch(id: TechId) {
  looking.field = fieldOf(id); looking.tech = id;
  window.dispatchEvent(new CustomEvent('annex:gofor', { detail: { tab: 'science' } }));
  window.dispatchEvent(new CustomEvent('annex:research'));
}
const T = {
  need: ['Research {a}', '{a} 연구하기', 'Исследовать: {a}', '研究{a}'],
  air: ['Research for the air war', '공중전 기술 연구하기', 'Исследования для войны в воздухе', '研究空战科技'],
} satisfies Record<string, M>;
/** A button to the science tab: for a technology that is missing, or (radar_1) the field of the air war. */
export function ResearchLink({ id, missing }: { id: TechId; missing?: boolean }) {
  return <button className="linkish rs-link" onClick={() => goResearch(id)} data-notr><Icon n="science" size={13} /> {missing ? say(T.need, { a: tr(TECH_BY_ID[id].name) }) : say(T.air)} ›</button>;
}
