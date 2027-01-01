// How the launch trucks of one nation stand on their one site: side by side, from the fifth on in two ranks. The site grows
// much less than the number on it; the trucks get a little smaller instead, like the wells of an oil field.
const LONG = 1.1, GAP = 0.33, WIDE = 0.28, ROOM = [0.56, 0.6, 0.64, 0.68, 0.72, 0.72];
/** More than this many are not drawn; the card of the territory has the number. */
export const TRUCKS = ROOM.length;
export function park(n: number) {
  const k = Math.max(1, Math.min(n, TRUCKS)), ranks = k > 4 ? 2 : 1, per = Math.ceil(k / ranks), room = ROOM[k - 1];
  const size = Math.min(1, room / Math.hypot((ranks * LONG + (ranks - 1) * 0.06) / 2, ((per - 1) * GAP + WIDE) / 2));
  const at = Array.from({ length: k }, (_, i): [number, number] => { const r = Math.floor(i / per), here = Math.min(per, k - r * per); return [(r - (ranks - 1) / 2) * (LONG + 0.06) * size, ((i % per) - (here - 1) / 2) * GAP * size]; });
  return { at, size, room };
}
