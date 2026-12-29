// Where a territory is on the screen, told by whichever map is open (the globe after every picture it draws, the flat
// map whenever its window moves), so that signs made of ordinary buttons can stand on the land.
export type SpotOf = (tile: number) => [x: number, y: number] | null;
let place: SpotOf = () => null;
const readers = new Set<(at: SpotOf) => void>();
/** The map has moved. */
export const mapMoved = (at: SpotOf) => { place = at; for (const r of readers) r(at); };
export const mapGone = () => mapMoved(() => null);
export function followMap(r: (at: SpotOf) => void) { readers.add(r); r(place); return () => { readers.delete(r); }; }
export const followed = () => readers.size > 0;
