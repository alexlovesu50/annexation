// Cultural centers: what each one is. The game only counts them, so the kind follows from the territory and their number:
// every center in a territory is a different one, and those that stand never turn into something else.
import { say, type M } from './guide/say';

export type HallKind = 'museum' | 'theatre' | 'library' | 'gallery' | 'concert_hall';
export const HALL_NAME: Record<HallKind, M> = {
  museum: ['Museum', '박물관', 'Музей', '博物馆'], theatre: ['Theatre', '극장', 'Театр', '剧院'], library: ['Library', '도서관', 'Библиотека', '图书馆'],
  gallery: ['Art gallery', '미술관', 'Галерея', '美术馆'], concert_hall: ['Concert hall', '콘서트홀', 'Концертный зал', '音乐厅'],
};
export const HALL_KINDS = Object.keys(HALL_NAME) as HallKind[];
const mix = (n: number) => { let h = Math.imul(n + 1, 0x9e3779b1); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); return (h ^ (h >>> 13)) >>> 0; };
/** The first `n` cultural centers of a territory, in the order they were built. */
export function hallsAt(tile: number, n: number): HallKind[] {
  const h = mix(tile), all = HALL_KINDS.length, step = 1 + ((h >>> 8) % (all - 1));   // five kinds: any step visits them all
  return Array.from({ length: n }, (_, i) => HALL_KINDS[(h + i * step) % all]);
}
export const hallName = (k: HallKind) => say(HALL_NAME[k]);
/** The line in the building list, naming the one that comes next. */
export const BUY_HALL: M = ['Cultural center ({x}): +2 culture', '문화 시설 ({x}): 문화 +2', 'Культурный центр ({x}): +2 культуры', '文化中心（{x}）：+2 文化'];
