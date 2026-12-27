// Missiles on the flat map: the same flights as on the globe, drawn as arcs over the territories.
import { useEffect, useRef } from 'react';
import { MAP, TILES } from '../shared/map';
import type { MissileEvent } from '../shared/types';
import { FADE, HOLD, useFresh, type Strike } from './strikes';

const NS = 'http://www.w3.org/2000/svg';
type P = [number, number];
interface Arc { a: P; c: P; b: P }
const at = ({ a, c, b }: Arc, t: number): P => { const u = 1 - t; return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]; };
const el = (parent: Element, tag: string, set: Record<string, string | number>) => { const x = document.createElementNS(NS, tag); for (const k in set) x.setAttribute(k, String(set[k])); parent.appendChild(x); return x; };
const spot = (t: number): P => [TILES[t].x, TILES[t].y];

/** One rocket with the smoke behind it; `move(f)` puts it at a share of its way, `end()` leaves the smoke to fade. */
function rocket(g: Element, arc: Arc, color: string, k: number, smoke: string) {
  // faint and dashed where it will go, a full line where it has been
  const way = el(g, 'path', { d: `M${arc.a}Q${arc.c} ${arc.b}`, fill: 'none', stroke: color, 'stroke-width': 1.1 * k, 'stroke-dasharray': `${3.4 * k} ${2.4 * k}`, opacity: 0 });
  const been = el(g, 'path', { fill: 'none', stroke: color, 'stroke-width': 1.3 * k, 'stroke-linecap': 'round', opacity: 0.9 });
  const trace = (from: number, to: number, n: number) => 'M' + Array.from({ length: n + 1 }, (_, i) => at(arc, from + ((to - from) * i) / n).map((q) => q.toFixed(2)).join(' ')).join('L');
  const line = el(g, 'path', { fill: 'none', stroke: smoke, 'stroke-width': 1.5 * k, 'stroke-linecap': 'round', opacity: 0.75 });
  const body = el(g, 'g', { visibility: 'hidden' }); let now = 0;
  el(body, 'circle', { cx: -5.4 * k, r: 2.1 * k, fill: '#ffb347', opacity: 0.9 });
  el(body, 'path', { d: `M${5.5 * k} 0L${2.2 * k} ${-1.5 * k}H${-3.4 * k}L${-5 * k} ${-3 * k}V${3 * k}L${-3.4 * k} ${1.5 * k}H${2.2 * k}Z`, fill: '#e8ecf1', stroke: '#0b1220', 'stroke-width': 0.45 });
  el(body, 'rect', { x: -0.6 * k, y: -1.5 * k, width: 1.7 * k, height: 3 * k, fill: color });
  return {
    move(f: number) {
      now = f; way.setAttribute('opacity', '0.4'); body.removeAttribute('visibility');
      const [x, y] = at(arc, f), [u, v] = at(arc, f + 0.01);
      body.setAttribute('transform', `translate(${x},${y}) rotate(${(Math.atan2(v - y, u - x) * 180) / Math.PI})`);
      line.setAttribute('d', trace(Math.max(0, f - 0.5), f, 18)); been.setAttribute('d', trace(0, f, 32));
      return [x, y] as P;
    },
    end() {
      body.remove(); way.remove(); been.remove();
      // the path stays a moment, then goes out piece by piece from where it began
      const n = 30, soft = 1400;
      for (let i = 0; i < n; i++) (el(g, 'path', { d: trace((now * i) / n, (now * (i + 1)) / n, 2), fill: 'none', stroke: color, 'stroke-width': 1.3 * k, opacity: 0.9 }) as SVGElement)
        .animate([{ opacity: 0.9 }, { opacity: 0 }], { delay: HOLD * 1000 + (i / n) * (FADE * 1000 - soft), duration: soft, fill: 'forwards' });
      line.animate([{ opacity: 0.75 }, { opacity: 0 }], { duration: 2400, fill: 'forwards' });
    },
  };
}
/** A burst: a white flash, a ring running out and sparks. */
function burst(g: Element, [x, y]: P, r: number, color = '#ff9a3c') {
  const b = el(g, 'g', { transform: `translate(${x},${y})` });
  const grow = (n: Element, ms: number, from: number, to: number) => { (n as SVGElement).animate([{ transform: `scale(${from})`, opacity: 1 }, { transform: `scale(${to})`, opacity: 0 }], { duration: ms, easing: 'ease-out', fill: 'forwards' }); };
  grow(el(b, 'circle', { r, fill: color }), 900, 0.3, 1.1); grow(el(b, 'circle', { r: r * 0.6, fill: '#fff' }), 450, 0.4, 1.3);
  grow(el(b, 'circle', { r, fill: 'none', stroke: '#ffe3b0', 'stroke-width': r * 0.12 }), 1000, 0.3, 2.1);
  for (let i = 0; i < 9; i++) { const q = (i / 9) * Math.PI * 2 + 0.3, d = r * (1.3 + (i % 3) * 0.45); (el(b, 'circle', { r: r * 0.12, fill: '#ffd27a' }) as SVGElement).animate([{ transform: 'translate(0,0)', opacity: 1 }, { transform: `translate(${Math.cos(q) * d}px,${Math.sin(q) * d}px)`, opacity: 0 }], { duration: 850, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'forwards' }); }
}
const pop = (g: Element, [x, y]: P) => { const c = el(g, 'circle', { cx: x, cy: y, r: 3, fill: '#fff3cf' }); (c as SVGElement).animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, fill: 'forwards' }); };

/** The arc of a flight; `over`: how far past the edge of the map it goes, to come in again at the other side. */
function course(e: Strike): { arc: Arc; over: number; seen: boolean } {
  const to = spot(e.to), seen = e.from >= 0 && e.leg !== 'down', a: P = seen ? spot(e.from) : [to[0], Math.min(to[1] - 45, Math.max(0, to[1] - 90))];
  // the short way round the world
  const W = MAP.width, dx = to[0] - a[0], over = seen && Math.abs(dx) > W / 2 ? -Math.sign(dx) * W : 0, b: P = e.leg === 'up' ? [a[0] + 14, a[1] - 110] : [to[0] + over, to[1]];
  const far = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return { over, seen, arc: { a, b, c: seen && e.leg !== 'up' ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - Math.min(150, 14 + far * 0.32)] : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] } };
}

function fly(root: Element, e: Strike, colors: Record<string, string>) {
  // zoomed out, everything is drawn larger so that it can still be seen
  const z = Math.min(2.6, Math.max(0.7, ((root.closest('svg') as SVGSVGElement | null)?.viewBox.baseVal.width ?? 500) / 480));
  const g = el(root, 'g', {}), to = spot(e.to), W = MAP.width, { arc, over, seen } = course(e), a = arc.a;
  if (over) { const id = `strike${e.key}`; g.id = id; el(root, 'use', { href: `#${id}`, transform: `translate(${-over},0)` }); }
  const main = rocket(g, arc, colors[e.owner] ?? '#fff', (e.kind === 'ICBM' ? 1.35 : 1.1) * z, e.nuclear ? '#ffd9a0' : '#e6ebf2');
  const tries = e.tries.map((x, i) => {
    const m = at(arc, x.f), s = x.from >= 0 ? spot(x.from) : to, near: P = [s[0] + (Math.abs(m[0] - s[0]) > W / 2 ? Math.sign(m[0] - s[0]) * W : 0), s[1]];
    const goal: P = x.hit ? m : [m[0] + (i % 2 ? -7 : 7), m[1] - 3];
    return { x, r: rocket(g, { a: near, b: goal, c: [near[0] * 0.6 + goal[0] * 0.4, Math.min(near[1], goal[1]) - 6] }, colors[x.by] ?? '#fff', 0.72 * z, '#a8d4ff'), state: 0 };
  });
  const t0 = performance.now(); let up = false, done = false;
  const total = Math.max(e.end, ...e.tries.map((x) => x.go + (x.meet - x.go) * (x.hit ? 1 : 1.25))) + HOLD + FADE + 0.8, step = () => {
    if (!g.isConnected) return;
    const t = (performance.now() - t0) / 1000;
    if (!done) {
      if (!up && seen) { up = true; pop(g, a); }
      const p = main.move(Math.min(e.stop, t / e.dur));
      if (t >= e.end) {
        done = true; main.end();
        if (e.leg !== 'up' && t < e.end + 1.5) { if (e.kind === 'ASAT' && e.result !== 'hit') pop(g, p); else burst(g, p, e.stop < 1 || e.kind === 'ASAT' ? 9 * z : e.nuclear ? 34 : 13 * z, e.stop < 1 ? '#ffc56b' : '#ff7a30'); }
      }
    }
    for (const q of tries) {
      if (t < q.x.go || q.state) continue;
      const f = (t - q.x.go) / (q.x.meet - q.x.go), last = q.x.hit ? 1 : 1.25, p = q.r.move(Math.min(f, last));
      if (f >= last) { q.state = 1; q.r.end(); if (!q.x.hit) pop(g, p); }
    }
    if (t < total) requestAnimationFrame(step); else { root.querySelectorAll(`use[href="#strike${e.key}"]`).forEach((n) => n.remove()); g.remove(); }
  };
  step();
}

/** `look`: called with the points of the flight that concerns this player; `now`: their own launch, so the map turns to it at once. */
export function FlatStrikes({ events, colors, me, look }: { events: MissileEvent[] | undefined; colors: Record<string, string>; me: string; look: (points: [number, number][], now: boolean) => void }) {
  const g = useRef<SVGGElement>(null), fresh = useFresh(events);
  useEffect(() => {
    const mine = fresh.find((e) => e.owner === me && e.leg !== 'up'), e = mine ?? fresh.find((x) => x.victim === me);
    if (!e) return;
    const { arc, over } = course(e);
    look(over ? [[0, arc.a[1]], [MAP.width, arc.b[1]]] : Array.from({ length: 9 }, (_, i) => at(arc, i / 8)), !!mine);
  }, [fresh]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { for (const e of fresh) setTimeout(() => { if (g.current) fly(g.current, e, colors); }, e.wait * 1000); }, [fresh]); // eslint-disable-line react-hooks/exhaustive-deps
  return <g ref={g} pointerEvents="none" />;
}
