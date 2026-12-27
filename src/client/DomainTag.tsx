// Land, sea and air (and buildings): one sign and colour each, wherever units are listed.
import { Icon, type IconName } from './ui-icons';
import { say } from './guide/say';

export const DOMAINS = ['land', 'sea', 'air'] as const;
export type Shelf = (typeof DOMAINS)[number] | 'works';
const SHELF: Record<Shelf, { icon: IconName; name: [string, string, string, string] }> = {
  land: { icon: 'land', name: ['Land', '육상', 'Суша', '陆军'] },
  sea: { icon: 'sea', name: ['Sea', '해상', 'Море', '海军'] },
  air: { icon: 'air', name: ['Air', '공중', 'Воздух', '空军'] },
  works: { icon: 'build', name: ['Buildings', '건물', 'Постройки', '建筑'] },
};
export const DomainTag = ({ d, n }: { d: Shelf; n?: number }) => (
  <span className={'domtag ' + d} data-notr><Icon n={SHELF[d].icon} size={14} />{say(SHELF[d].name)}{n !== undefined && <b>{n}</b>}</span>);
