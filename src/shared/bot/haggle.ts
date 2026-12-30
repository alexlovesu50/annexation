// Reads an offer out of a sentence: "석유 5개 줄게 철 3개 줘", "I'll give you 5 oil for 3 iron".
import type { GameState, Player, ResKey } from '../types';
import { explainTrade } from './personality';

const NAME: [ResKey, string][] = [
  ['uranium', 'uranium|우라늄|уран[ауом]*|铀'], ['oil', 'oil|석유|기름|нефт[ьиью]*|石油|油'], ['iron', 'iron|steel|철강|철|желез[оау]|铁'],
  ['grain', 'grain|food|wheat|곡물|식량|곡식|밀(?!리)|зерн[оау]|еда|еды|еду|粮食|粮'], ['dev', 'money|cash|gold coins|돈|자금|현금|ден[ье]г[иа]?|钱|资金'],
];
const ANY = new RegExp(NAME.map(([, r]) => `(${r})`).join('|'), 'gi');
export interface Part { r: ResKey; n?: number }
/** From the speaker's side: what they give and what they want. */
export interface Offer { give?: Part; want?: Part }

const BEFORE_WANT = /(give me|sell me|send me|get me|need|want|buy|take|lend me|spare|got( any)?|have( any)?|for( your)?|дай(те)?|продай(те)?|нуж[а-я]+|куплю|хочу|за|给我|我要|需要|卖|买|换|想要)\s*(some |any |your |me |твою |вашу |твое |немного |一点|一些)*[\d\s]*[а-я一-龥]{0,3}\s*$/i;
const BEFORE_GIVE = /(give you|offer( you)?|pay( you)?( in)?|i('ll| will)? (trade|swap|sell|give|send)|have spare|my|дам|отдам|предлагаю|заплачу|плачу|обменяю|продам|给你|我出|我给|我用|用|拿)\s*(some |my |мою |мое |一点)*[\d\s]*[а-я一-龥]{0,3}\s*$/i;
const AFTER_GIVE = /^[^,.]{0,14}?(줄게|줄께|줄 ?테|드릴|드리|주고|내고|넘길게|팔게|보낼게|있는데|남는|남아|사갈|살래)/;
const AFTER_WANT = /^[^,.]{0,14}?(줘|주세요|주라|달라|필요|팔아|팔래|팔 ?거|살게|사고|얻|받고|구해|구하|있어|있으세요|넘겨|내놔|주면)/;

export function readOffer(text: string): Offer {
  const hits: { r: ResKey; n?: number; at: number; end: number }[] = [];
  for (const m of text.matchAll(ANY)) {
    const r = NAME[m.slice(1).findIndex((x) => x !== undefined)][0], at = m.index!, end = at + m[0].length;
    if (hits.some((h) => h.r === r)) continue;
    const before = text.slice(0, at).match(/(\d{1,3})\s*(units? of|개의|тонн[а-я]*|ед\.?|个|单位|桶|吨)?\s*$/), after = text.slice(end).match(/^\s*(을|를)?\s*(\d{1,3})/);
    hits.push({ r, n: before ? +before[1] : after ? +after[2] : undefined, at: before ? before.index! : at, end: after && !before ? end + after[0].length : end });
  }
  const two = hits.slice(0, 2), ko = /[가-힣]/.test(text);
  const side = two.map((h, i) => {
    if (ko) { const rest = text.slice(h.end, two[i + 1]?.at ?? text.length).replace(/^\s*(개|톤|t)/, ''); return AFTER_GIVE.test(rest) ? 'give' : AFTER_WANT.test(rest) ? 'want' : null; }
    const head = text.slice(i ? two[i - 1].end : 0, h.at) + ' ';
    return BEFORE_GIVE.test(head) ? 'give' : BEFORE_WANT.test(head) ? 'want' : null;
  });
  if (two.length === 2 && side[0] === side[1]) { if (side[0] === 'want' && !ko) side[1] = 'give'; else { side[0] = 'give'; side[1] = 'want'; } }
  if (two.length === 2) { side[0] ??= side[1] === 'give' ? 'want' : 'give'; side[1] ??= side[0] === 'give' ? 'want' : 'give'; }
  const out: Offer = {};
  two.forEach((h, i) => { out[side[i] ?? 'want'] = { r: h.r, n: h.n }; });
  return out;
}

export type Answer = { kind: 'yes' | 'more' | 'less'; give: number; take: number } | { kind: 'no' };
/** Would we take it as it stands, and if not, what would we take? `give` is ours, `take` theirs. */
export function weigh(s: GameState, p: Player, from: string, want: Required<Part>, give: Required<Part>): Answer {
  const fair = (g: number, t: number) => explainTrade(s, p, { id: '', from, to: p.id, give: { res: { [give.r]: t }, units: [], cities: [] }, take: { res: { [want.r]: g }, units: [], cities: [] } }).accept;
  const stock = Math.floor(p.res[want.r] ?? 0), spare = want.r === 'dev' ? Math.floor(stock * 0.5) : Math.floor(stock * 0.6);
  const g = Math.min(want.n, spare);
  if (g < 1) return { kind: 'no' };
  let t = give.n;
  while (t <= give.n * 4 + 6 && !fair(g, t)) t++;
  if (!fair(g, t)) return { kind: 'no' };
  if (g < want.n) return { kind: 'less', give: g, take: t };
  return t === give.n ? { kind: 'yes', give: g, take: t } : { kind: 'more', give: g, take: t };
}
