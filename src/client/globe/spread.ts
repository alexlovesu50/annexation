/** Push unit stacks apart (and off the tile's buildings) until none overlap, moving each as little as needed.
 *  Positions are offsets in the tile's tangent plane; aircraft circle overhead and are left where they are. */
export function spreadOut(items: { x: number; y: number; r: number; air: boolean }[], fixed: { x: number; y: number; r: number }[], gap: number) {
  const ground = items.filter((it) => !it.air);
  const home = ground.map((g) => ({ x: g.x, y: g.y }));
  // stacks wanting the same spot start slightly fanned out on a spiral, so they settle into a cluster, not a line
  ground.forEach((g, i) => { const a = i * 2.39996, d = g.r * 0.25 * Math.sqrt(i); g.x += Math.cos(a) * d; g.y += Math.sin(a) * d; });
  const separate = () => {
    let moved = false;
    for (let i = 0; i < ground.length; i++) {
      const a = ground[i];
      for (let j = i + 1; j < ground.length; j++) {
        const b = ground[j];
        let dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy), need = a.r + b.r + gap;
        if (d >= need) continue;
        if (d < 1e-9) { const ang = (i * 7 + j * 3) * 2.399; dx = Math.cos(ang); dy = Math.sin(ang); } else { dx /= d; dy /= d; }
        const push = ((need - d) / 2) * 1.02;
        a.x -= dx * push; a.y -= dy * push; b.x += dx * push; b.y += dy * push;
        moved = true;
      }
      for (const f of fixed) {
        let dx = a.x - f.x, dy = a.y - f.y;
        const d = Math.hypot(dx, dy), need = a.r + f.r + gap;
        if (d >= need) continue;
        if (d < 1e-9) { dx = 0; dy = -1; } else { dx /= d; dy /= d; }
        a.x = f.x + dx * need * 1.01; a.y = f.y + dy * need * 1.01;
        moved = true;
      }
    }
    return moved;
  };
  // settle with a gentle pull back towards where each stack wanted to be, then separate cleanly
  for (let iter = 0; iter < 120; iter++) {
    ground.forEach((g, i) => { g.x += (home[i].x - g.x) * 0.04; g.y += (home[i].y - g.y) * 0.04; });
    separate();
  }
  for (let iter = 0; iter < 300 && separate(); iter++);
}
