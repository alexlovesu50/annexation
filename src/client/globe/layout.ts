// Where things stand inside a territory. Everything is a disc on the ground, and a disc may only go where it lies
// wholly inside the frontier and clear of the others. Too many for the space, and all of them are drawn smaller;
// what still finds no place is left to the caller, to be shown as part of a group.
export type Ring = [number, number][];
/** A territory on its own flat map: how far each point of a grid lies from the frontier (negative: outside). */
export interface Room { x0: number; y0: number; step: number; nx: number; ny: number; clear: Float32Array; area: number; edge: (x: number, y: number) => number }

export function roomOf(rings: Ring[]): Room {
  // a side two parts of the same territory share is no frontier
  const key = (a: [number, number], b: [number, number]) => { const p = a.map((v) => v.toFixed(7)).join(), q = b.map((v) => v.toFixed(7)).join(); return p < q ? p + ';' + q : q + ';' + p; };
  const sides = new Map<string, [number, number, number, number] | null>();
  for (const r of rings) r.forEach((a, i) => { const b = r[(i + 1) % r.length]; if (a[0] === b[0] && a[1] === b[1]) return; const k = key(a, b); sides.set(k, sides.has(k) ? null : [a[0], a[1], b[0], b[1]]); });
  const seg = [...sides.values()].filter((s) => s !== null);
  const edge = (x: number, y: number) => {
    let d = Infinity, inside = false;
    for (const [ax, ay, bx, by] of seg) {
      const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))), ex = ax + dx * t - x, ey = ay + dy * t - y;
      d = Math.min(d, ex * ex + ey * ey);
      if (ay > y !== by > y && x < ax + (dx * (y - ay)) / dy) inside = !inside;
    }
    return inside ? Math.sqrt(d) : -Math.sqrt(d);
  };
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [ax, ay] of seg) { x0 = Math.min(x0, ax); x1 = Math.max(x1, ax); y0 = Math.min(y0, ay); y1 = Math.max(y1, ay); }
  const step = Math.max(x1 - x0, y1 - y0) / 64, nx = Math.ceil((x1 - x0) / step) + 1, ny = Math.ceil((y1 - y0) / step) + 1, clear = new Float32Array(nx * ny);
  let full = 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if ((clear[j * nx + i] = edge(x0 + i * step, y0 + j * step)) > 0) full++;
  return { x0, y0, step, nx, ny, clear, area: full * step * step, edge };
}

/** A disc on the ground. `rim` is the edge drawn round it; discs of the same `team` may share that edge and grow together. */
export interface Disc { x: number; y: number; r: number; rim?: number; team?: string }
const reach = (d: Disc) => d.r + (d.rim ?? 0);

/** Finds each item a place as near as possible to where it would like to stand, earlier items first. Sizes are tried
 *  from the largest down until everything fits; at the smallest, what finds no room gets null. `shy` are places to
 *  keep off if there is a choice (mountains). Items of a team gather round its first one. */
export function place(room: Room, items: Disc[], taken: Disc[], o: { sizes: number[]; gap: number; shy?: Disc[]; fill?: number }): { size: number; at: ({ x: number; y: number } | null)[] } {
  const total = items.reduce((a, i) => a + reach(i) ** 2 * Math.PI, 0);
  let out: ({ x: number; y: number } | null)[] = [], size = 1;
  for (const [n, s] of o.sizes.entries()) {
    const last = n === o.sizes.length - 1;
    size = s;
    if (!last && total * s * s > room.area * (o.fill ?? 1)) continue;   // leaves room for what comes later
    const put: Disc[] = []; out = [];
    for (const it of items) {
      const me: Disc = { ...it, r: it.r * s, rim: (it.rim ?? 0) * s }, mine = reach(me), lead = it.team ? put.find((p) => p.team === it.team) : undefined;
      const wx = lead ? lead.x : it.x, wy = lead ? lead.y : it.y;
      let best = Infinity, bx = 0, by = 0;
      const look = (x: number, y: number, clear: number) => {
        if (clear < mine) return;
        let cost = Math.hypot(x - wx, y - wy);
        if (cost >= best) return;
        for (const p of put) if (Math.hypot(p.x - x, p.y - y) < (p.team && p.team === me.team ? p.r + me.r : reach(p) + mine + o.gap)) return;
        for (const p of taken) if (Math.hypot(p.x - x, p.y - y) < reach(p) + mine + o.gap) return;
        for (const p of o.shy ?? []) { const d = p.r + mine - Math.hypot(p.x - x, p.y - y); if (d > 0) cost += d * 3; }
        if (cost < best) { best = cost; bx = x; by = y; }
      };
      if (!lead) look(wx, wy, room.edge(wx, wy));
      else for (const p of put) if (p.team === me.team) for (let a = 0; a < 24; a++) {   // right up against the others
        const t = (a * Math.PI) / 12, d = (p.r + me.r) * 1.001, x = p.x + Math.cos(t) * d, y = p.y + Math.sin(t) * d; look(x, y, room.edge(x, y));
      }
      for (let j = 0, c = 0; j < room.ny; j++) for (let i = 0; i < room.nx; i++, c++) if (room.clear[c] >= mine) look(room.x0 + i * room.step, room.y0 + j * room.step, room.clear[c]);
      if (best === Infinity) { if (!last) break; out.push(null); } else { me.x = bx; me.y = by; put.push(me); out.push({ x: bx, y: by }); }
    }
    if (out.length === items.length) break;
  }
  return { size, at: out };
}

/** The roomiest point, and how large a disc fits there. */
export function heart(room: Room, taken: Disc[] = []) {
  let best = { x: room.x0, y: room.y0, r: -Infinity };
  for (let j = 0, c = 0; j < room.ny; j++) for (let i = 0; i < room.nx; i++, c++) {
    if (room.clear[c] <= best.r) continue;
    const x = room.x0 + i * room.step, y = room.y0 + j * room.step, r = taken.reduce((m, p) => Math.min(m, Math.hypot(p.x - x, p.y - y) - reach(p)), room.clear[c]);
    if (r > best.r) best = { x, y, r };
  }
  return best;
}
