import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { MAP, TILES } from '../shared/map';
import { ISLETS, isletPath } from '../shared/islets';
import { say } from './guide/say';
import { FlatStrikes } from './FlatStrikes';
import { clearPart } from './clear';
import { ease, rolled, Steer } from './steer';
import { placeParts, useLang } from './i18n';
import { plantSites } from './plantSites';
import type { Hit } from './holdings';
import type { GameState, UnitType } from '../shared/types';
import { UNITS, UNIT_ORDER } from '../shared/data';
import { controlFill, diploColor, type MapMode } from './diplomap';
import { siteOf, siteTime } from './sites';
import { controlMap } from '../shared/engine/control';
import { look as listen } from './land';
import { overMap } from './globe/hearing';
import { mapGone, mapMoved } from './mapSpots';

// terrain colours by natural deposit; richness makes the colour more vivid
const DEPOSIT_FILL: Record<string, string[]> = {
  grain: ['#4d6a2e', '#5f8a2c', '#76a92a'],
  iron: ['#5b6170', '#6f7890', '#8792b3'],
  oil: ['#4a3d33', '#5e4632', '#7a522c'],
};
const terrainFill = (t: (typeof TILES)[number]) =>
  t.desolate ? '#5c5340' : DEPOSIT_FILL[t.deposit ?? 'grain'][(t.richness ?? 1) - 1];
// marker scale: small territories get smaller markers
const markerScale = (t: (typeof TILES)[number]) => Math.max(0.6, Math.min(1.35, 0.55 + Math.sqrt(t.area) * 0.45));

export interface MapProps {
  s: GameState;
  me: string;
  selected: number | null;
  highlight: Set<number>;
  attackable: Set<number>;
  boosted?: Set<number>; // reachable only by spending oil
  mode: MapMode;
  /** `hit`: the building that was tapped (globe only). */
  onTile: (tile: number, hit?: Hit) => void;
  onHover?: (tile: number | null) => void;
}

const Base = memo(function Base() {
  return (
    <>
      <defs>
        <pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="5" stroke="rgba(255,255,255,.18)" strokeWidth="1.4" />
        </pattern>
      </defs>
      <rect x={-2000} y={-2000} width={MAP.width + 4000} height={MAP.height + 4000} fill="var(--sea)" />
    </>
  );
});

export function MapView({ s, me, selected, highlight, attackable, boosted, mode, onTile, onHover }: MapProps) {
  useLang();
  // `live` is what is shown, `laid` what the picture was last laid out for. While it zooms the finished picture is
  // enlarged as it stands (laying out hundreds of names for every size takes far longer than a frame), and drawn afresh at rest.
  // Moving only shifts the picture (`place`); the map is laid out anew just when it has come to rest nearer
  // or farther than before, where more or fewer names are due.
  type Box = { x: number; y: number; w: number; h: number };
  const live = useRef<Box>({ x: 0, y: 0, w: MAP.width, h: MAP.height }), laid = useRef<Box>(live.current), rest = useRef(0), hills = useRef<SVGImageElement>(null);
  const [near, setNear] = useState(0);
  const relief = () => Math.max(0, Math.min(1, (MAP.width * 0.6 - live.current.w) / (MAP.width * 0.25)));
  const frame = useRef<DOMRect | null>(null), box = () => (frame.current ??= svgRef.current!.parentElement!.getBoundingClientRect());
  useEffect(() => { const o = new ResizeObserver(() => { frame.current = null; tell(); }); o.observe(svgRef.current!.parentElement!); return () => o.disconnect(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  /** Units of the map to a pixel, and what lies in the top left corner. */
  const corner = (v: Box) => { const r = box(), k = Math.max(v.w / r.width, v.h / r.height); return { k, x: v.x - (r.width * k - v.w) / 2, y: v.y - (r.height * k - v.h) / 2 }; };
  const place = (v: Box, zooming = false) => {
    live.current = v;
    const svg = svgRef.current; if (!svg) return;
    const a = corner(laid.current), b = corner(v), grown = a.k / b.k;
    if (zooming && grown < 4 && grown > 0.25) Object.assign(svg.style, { willChange: 'transform', transform: `translate(${(a.x - b.x) / b.k}px, ${(a.y - b.y) / b.k}px) scale(${grown})` });
    else { laid.current = v; svg.style.transform = svg.style.willChange = ''; svg.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`); }
    tell();
    const shade = relief();
    if (hills.current) { hills.current.style.opacity = shade.toFixed(3); hills.current.style.display = shade ? '' : 'none'; }
    clearTimeout(rest.current);
    rest.current = window.setTimeout(() => { if (laid.current !== v) place(v); setNear(v.w < MAP.width * 0.25 ? 2 : v.w < MAP.width * 0.4 ? 1 : 0); }, 160);
  };
  useEffect(() => () => clearTimeout(rest.current), []);
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  // first view: fill the panel's height (the map is very wide) and center on the player's capital
  const focusTile = s.players.find((p) => p.id === me)?.capitalTile ?? null;
  const fitted = useRef(false);
  useEffect(() => {
    const el = svgRef.current;
    if (!el || (fitted.current && focusTile === null)) return;
    if (fitted.current === true && focusTile !== null && fittedOn.current === focusTile) return;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const h = MAP.height * 0.9;
    const w = Math.min(MAP.width, h * (r.width / r.height));
    const cx = focusTile !== null ? TILES[focusTile].x : MAP.width / 2;
    place({ x: Math.max(0, Math.min(MAP.width - w, cx - w / 2)), y: MAP.height * 0.05, w, h: w * (r.height / r.width) });
    fitted.current = true;
    fittedOn.current = focusTile;
  }, [focusTile]);
  const fittedOn = useRef<number | null>(null);
  const colors = useMemo(() => Object.fromEntries(s.players.map((p) => [p.id, p.color])), [s.players]);

  const toSvg = (cx: number, cy: number) => {
    const r = box(), { k, x, y } = corner(live.current);
    return { x: x + (cx - r.left) * k, y: y + (cy - r.top) * k, scale: k };
  };

  // glide to where these points are all in view; nothing moves when they already are, or while the map is being used
  const glide = useRef(0), used = useRef(0);
  const halt = () => { cancelAnimationFrame(glide.current); goal.current = null; used.current = performance.now(); };
  useEffect(() => () => cancelAnimationFrame(glide.current), []);
  const look = (points: [number, number][], now: boolean) => {
    const svg = svgRef.current;
    if (!svg || (!now && (drag.current || performance.now() - used.current < 1000))) return;
    const { box, clear, pad } = clearPart(svg), k = toSvg(box.left, box.top);
    const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]), l = Math.min(...xs), r = Math.max(...xs), t = Math.min(...ys), b = Math.max(...ys);
    if (l >= k.x + (clear.l + pad / 2) * k.scale && r <= k.x + (clear.r - pad / 2) * k.scale && t >= k.y + (clear.t + pad / 2) * k.scale && b <= k.y + (clear.b - pad / 2) * k.scale) return;
    const scale = Math.max(k.scale, (r - l) / (clear.r - clear.l - 2 * pad), (b - t) / (clear.b - clear.t - 2 * pad));
    const from = { x: k.x, y: k.y, w: box.width * k.scale, h: box.height * k.scale }, w = box.width * scale, h = box.height * scale;
    const to = { x: (l + r) / 2 - ((clear.l + clear.r) / 2) * scale, y: (t + b) / 2 - ((clear.t + clear.b) / 2) * scale, w, h }, t0 = performance.now();
    // no empty space above the map or below it, unless the flight goes there
    to.y = Math.max(Math.min(t - (clear.t + pad) * scale, -clear.t * scale), Math.min(to.y, Math.max(b - (clear.b - pad) * scale, MAP.height - clear.b * scale)));
    cancelAnimationFrame(glide.current);
    const step = () => {
      const f = Math.min(1, (performance.now() - t0) / 900), q = f * f * (3 - 2 * f), mix = (a: number, c: number) => a + (c - a) * q;
      place({ x: mix(from.x, to.x), y: mix(from.y, to.y), w: mix(from.w, to.w), h: mix(from.h, to.h) }, f < 1);
      if (f < 1) glide.current = requestAnimationFrame(step);
    };
    step();
  };

  const fit = (w: number) => Math.min(MAP.width * 1.5, Math.max(120, w));
  const zoomAt = (x: number, y: number, w: number, zooming = false) => { const v = live.current, k = w / v.w; place({ x: x - (x - v.x) * k, y: y - (y - v.y) * k, w, h: v.h * k }, zooming); };
  // keys and wheel (steer.ts): a glide that runs while either has somewhere to go
  const goal = useRef<{ w: number; at: [number, number] } | null>(null);   // how wide the wheel wants it, and where on the screen the pointer is
  useEffect(() => {
    let raf = 0, last = 0;
    const step = (now: number) => {
      raf = 0; const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60, [x, y] = steer.step(dt), g = goal.current; last = now;
      if (x || y) { const v = live.current, d = Math.min(v.h, MAP.height) * 1.1 * dt, mid = (n: number, most: number) => Math.max(0, Math.min(most, n)); place({ ...v, x: mid(v.x + v.w / 2 + x * d, MAP.width) - v.w / 2, y: mid(v.y + v.h / 2 - y * d, MAP.height) - v.h / 2 }); }
      if (g) { const w = live.current.w, gap = Math.log(g.w / w), p = toSvg(...g.at); if (Math.abs(gap) < 0.002) goal.current = null; zoomAt(p.x, p.y, goal.current ? w * Math.exp(gap * ease(dt)) : g.w, true); }
      if (steer.busy || goal.current) raf = requestAnimationFrame(step); else last = 0;
    };
    const run = () => { if (!raf) raf = requestAnimationFrame(step); };
    const steer = new Steer(() => svgRef.current, () => { halt(); run(); });
    const el = svgRef.current!, wheel = (e: WheelEvent) => { e.preventDefault(); const w = goal.current?.w ?? live.current.w; halt(); goal.current = { w: fit(w * rolled(e)), at: [e.clientX, e.clientY] }; run(); };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => { cancelAnimationFrame(raf); steer.dispose(); el.removeEventListener('wheel', wheel); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const zoomCenter = (f: number) => { halt(); const v = live.current; zoomAt(v.x + v.w / 2, v.y + v.h / 2, fit(v.w * f)); };
  const onDown = (e: React.PointerEvent) => { halt(); drag.current = { x: e.clientX, y: e.clientY, vx: live.current.x, vy: live.current.y, moved: false }; };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || !(e.buttons & 1)) return;
    halt();
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (Math.abs(dx) + Math.abs(dy) > 5) d.moved = true;
    if (!d.moved) return;
    const { scale } = toSvg(e.clientX, e.clientY);
    place({ ...live.current, x: d.vx - dx * scale, y: d.vy - dy * scale });
  };

  // aggregate per-tile markers
  // tile -> "owner|type" -> count, ordered by owner then unit order
  const unitsByTile = useMemo(() => {
    const m = new Map<number, Map<string, number>>();
    for (const u of Object.values(s.units)) {
      if (!m.has(u.tile)) m.set(u.tile, new Map());
      const o = m.get(u.tile)!;
      const k = `${u.owner}|${u.type}`;
      o.set(k, (o.get(k) ?? 0) + 1);
    }
    const order = new Map(UNIT_ORDER.map((t, i) => [t, i]));
    for (const [t, o] of m) {
      m.set(t, new Map([...o.entries()].sort(([a], [b]) => {
        const [oa, ta] = a.split('|'), [ob, tb] = b.split('|');
        return oa === ob ? order.get(ta as UnitType)! - order.get(tb as UnitType)! : oa < ob ? -1 : 1;
      })));
    }
    return m;
  }, [s.units]);
  const nukeTiles = useMemo(() => new Set(Object.values(s.nukes).map((n) => n.tile)), [s.nukes]);
  const battleTiles = useMemo(() => new Set(s.battles.filter((b) => b.stage !== 'done').map((b) => b.tile)), [s.battles]);
  const capitals = useMemo(() => {
    const m = new Map<number, string>();
    for (const p of s.players) {
      const t = p.capitalTile ?? (p.capitalGeneral ? s.units[p.capitalGeneral]?.tile : undefined);
      if (t !== undefined && t !== null) m.set(t, p.id);
    }
    return m;
  }, [s.players, s.units]);

  const founders = useMemo(() => new Set(s.players.filter((p) => p.founder).map((p) => p.id)), [s.players]);

  const zoomed = near > 0;
  function tell() {
      if (!svgRef.current || !box().width) return;
      const { k, x, y } = corner(live.current);
      mapMoved((t) => [(TILES[t].x - x) / k, (TILES[t].y - y) / k]);
  }
  useLayoutEffect(() => {
    tell();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => mapGone, []);

  // the place in the middle is heard when zoomed in
  const seen = useRef(s.tiles); seen.current = s.tiles;
  useEffect(() => {
    const id = window.setInterval(() => {
      const v = live.current, tiles = seen.current;
      if (!svgRef.current) return;
      const { box, clear } = clearPart(svgRef.current), k = Math.max(v.w / box.width, v.h / box.height), y = v.y + v.h / 2 + ((clear.t + clear.b - box.height) / 2) * k;
      listen(overMap(v.x + v.w / 2 + ((clear.l + clear.r - box.width) / 2) * k, y, (clear.b - clear.t) * k, Math.max(v.w / MAP.width, v.h / MAP.height), (t) => Object.values(tiles[t].cities).reduce((a, b) => a + b, 0)));
    }, 250);
    return () => { clearInterval(id); listen(null); };
  }, []);

  return (
    <>
    <div className="zoomctl">
      <button className="small zbtn" onClick={() => zoomCenter(0.7)}>＋</button>
      <button className="small zbtn" onClick={() => zoomCenter(1.4)}>－</button>
      <button className="small" onClick={() => { halt(); place({ x: 0, y: 0, w: MAP.width, h: MAP.height }); }}>⤢</button>
    </div>
    <svg ref={svgRef} className="flatmap" viewBox={`${laid.current.x} ${laid.current.y} ${laid.current.w} ${laid.current.h}`}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => { setTimeout(() => { drag.current = null; }, 0); }}
      onMouseLeave={() => onHover?.(null)}>
      <Base />
      {(() => { const ctl = mode === 'air' || mode === 'sea' ? controlMap(s, mode) : null; const draw = (t: (typeof TILES)[number], d = t.path, key: string | number = t.id, line = t.kind === 'land' ? 0.9 : 0.7) => {
        const ts = s.tiles[t.id];
        const owners = Object.entries(ts.cities).filter(([, n]) => n > 0);
        let fill: string;
        if (ctl) fill = (mode === 'sea' && t.kind === 'land') ? '#1a1f28' : controlFill(ctl[t.id], colors) ?? (t.kind === 'sea' ? 'var(--sea)' : '#2a303b');
        else if (t.kind === 'sea') fill = t.id % 3 ? 'var(--sea)' : 'var(--sea2)';
        else if (mode === 'diplomacy') fill = owners.length === 1 ? diploColor(s, me, owners[0][0]) + 'c0' : owners.length > 1 ? '#6b7280' : '#23282f';
        else if (mode === 'political' && owners.length === 1) fill = colors[owners[0][0]] + 'b0';
        else if (mode === 'political' && owners.length > 1) fill = '#6b7280';
        else if (mode === 'political') fill = t.desolate ? '#4a4535' : '#33402f';
        else fill = terrainFill(t);
        return (
          <g key={key} onClick={() => { if (!drag.current?.moved) onTile(t.id); }} onMouseEnter={() => onHover?.(t.id)}>
            <path d={d} fill={fill} stroke={t.kind === 'land' ? 'rgba(10,14,20,.75)' : 'rgba(255,255,255,.07)'} strokeWidth={line} strokeLinejoin="round" />
            {t.desolate && <path d={t.path} fill="url(#hatch)" pointerEvents="none" />}
          </g>
        );
      };
      // islets once more: the seas, drawn after the land, cover them
      return [...TILES.map((t) => draw(t)), ...ISLETS.map((i) => draw(TILES.find((t) => t.name === i.of)!, isletPath(i), i.name[0], 0.3))]; })()}
      {/* hills and mountains in light and shade, once the map is near enough to show them */}
      <image ref={hills} href="/assets/earth/hills.png" x={0} y={0} width={MAP.width} height={MAP.height} preserveAspectRatio="none" pointerEvents="none" style={{ opacity: relief(), display: relief() ? undefined : 'none' }} />
      {/* highlight layer drawn above all territories so outlines are not covered by neighbours */}
      <g pointerEvents="none">
        {TILES.filter((t) => highlight.has(t.id) || attackable.has(t.id)).map((t) => {
          const atk = attackable.has(t.id), oil = boosted?.has(t.id);
          const c = atk ? '#ef4444' : oil ? '#eab308' : '#22c55e';
          return <path key={t.id} d={t.path} fill={atk ? 'rgba(239,68,68,.16)' : oil ? 'rgba(234,179,8,.06)' : 'rgba(34,197,94,.14)'}
            stroke={c} strokeWidth={oil ? 1.2 : 1.8} strokeDasharray={oil ? '4 3' : undefined} />;
        })}
        {selected !== null && <path d={TILES[selected].path} fill="none" stroke="var(--accent)" strokeWidth={2.6} />}
      </g>
      <g pointerEvents="none">
        {MAP.mountainMarks.map((m, i) => <text key={i} x={m.x} y={m.y + 3} fontSize={9} textAnchor="middle" fill="#e2b77a" stroke="#2b1d0e" strokeWidth={0.6}>▲</text>)}
      </g>
      <g pointerEvents="none" fontFamily="Inter, sans-serif">
        {near === 2 && ISLETS.map((i) => <text key={i.name[0]} data-notr="" x={i.at[0]} y={i.above ?? i.at[1] + 1.6} fontSize={2.1} textAnchor="middle" fill="rgba(255,255,255,.75)">{say(i.name)}</text>)}
        {(() => { const plants = plantSites(s), sites = siteTime(s); return TILES.map((t) => {
          const ts = s.tiles[t.id];
          const owners = Object.entries(ts.cities).filter(([, n]) => n > 0);
          const units = unitsByTile.get(t.id);
          const src = ts.sources;
          const items: JSX.Element[] = [];
          const site = sites ? siteOf(s, t.id) : null;
          if (site) items.push(
            <g key="site" transform={`translate(${t.x},${t.y})`}>
              <rect x={-Math.max(9, site.out.length * 8)} y={-8.6} width={Math.max(18, site.out.length * 16)} height={site.out.length ? 17.2 : 8.8} rx={2.6} fill="rgba(8,13,24,.82)" stroke="rgba(255,255,255,.22)" strokeWidth={0.5} />
              <use href="#i-city" x={-7} y={-7.4} width={6.4} height={6.4} />
              <text x={3.4} y={-1.8} fontSize={7} textAnchor="middle" fill="#fff" fontWeight={800}>{site.cap}</text>
              {site.out.map(([k, n], i) => <g key={k} transform={`translate(${(i - (site.out.length - 1) / 2) * 15},0)`}>
                <use href={`#i-${k}`} x={-7} y={0.8} width={6.4} height={6.4} />
                <text x={3.4} y={6.4} fontSize={6.4} textAnchor="middle" fill="#ffe9b0" fontWeight={800}>+{n}</text></g>)}
            </g>);
          if (owners.length) {
            owners.forEach(([o, n], i) => items.push(
              <g key={'c' + o} transform={`translate(${t.x - (owners.length - 1) * 6.5 + i * 13},${t.y - 3})`}>
                {/* the plate of a city, as on the globe: its number under a skyline in the nation's colour */}
                <path d={SKYLINE} fill="#0b1220" stroke="#0b1220" strokeWidth={2} strokeLinejoin="round" />
                <path d={SKYLINE} style={{ fill: `color-mix(in srgb, ${colors[o]} 62%, #fff)` }} />
                <rect x={-5.2} y={-5.6} width={10.4} height={7} rx={1} fill="#0b1220" stroke="#0b1220" strokeWidth={2.2} />
                <rect x={-5.2} y={-5.6} width={10.4} height={7} rx={1} fill="#0b1220" stroke={colors[o]} strokeWidth={0.9} />
                <text y={0} fontSize={5.6} textAnchor="middle" fill="#fff" fontWeight={800}>{n}</text>
              </g>));
          }
          const res: [string, number, string, string][] = [];
          if (!site && src.grain) res.push(['G', src.grain, '#65a30d', '#fff']);
          if (!site && src.iron) res.push(['I', src.iron, '#cbd5e1', '#111']);
          if (!site && src.oil) res.push(['O', src.oil, '#0f0f0f', '#fbbf24']);
          if (ts.enrichment) res.push(['U', ts.enrichment, '#facc15', '#111']);
          for (const pl of plants[t.id] ?? []) res.push([pl.kind === 'thermal' ? '🏭' : pl.kind === 'nuclear' ? '☢' : '🌬', 1, colors[pl.owner] ?? '#888', '#fff']);
          res.forEach(([l, n, bg, fg], i) => items.push(
            <g key={'r' + l + i} transform={`translate(${t.x - (res.length - 1) * 5 + i * 10},${t.y - (owners.length ? 19 : 6)})`}>
              <rect x={-4.6} y={-4} width={9.2} height={8} rx={2} fill={bg} stroke="#000" strokeWidth={0.5} />
              <text y={2.6} fontSize={6.2} textAnchor="middle" fill={fg} fontWeight={800}>{l}{n > 1 ? n : ''}</text>
            </g>));
          if (units) {
            // icon grid: one chip per owner+type, count badge when more than one
            const entries = [...units.entries()];
            const S = 11.5, G = 1.4, perRow = Math.min(entries.length, entries.length > 6 ? 4 : 3);
            const top = t.y + (owners.length ? 2 : -S / 2);
            entries.forEach(([k, n], i) => {
              const [o, type] = k.split('|');
              const row = Math.floor(i / perRow), col = i % perRow;
              const inRow = Math.min(perRow, entries.length - row * perRow);
              const x = t.x - (inRow * (S + G) - G) / 2 + col * (S + G);
              const y = top + row * (S + G);
              items.push(
                <g key={'u' + k} transform={`translate(${x},${y})`}>
                  <rect x={-0.5} y={-0.5} width={S + 1} height={S + 1} rx={2.6} fill="#0b1220" />
                  <rect width={S} height={S} rx={2.2} fill={colors[o]} stroke="#f8fafc" strokeWidth={0.7} />
                  <use href={`#u-${type}`} x={1} y={1} width={S - 2} height={S - 2} />
                  {n > 1 && <g transform={`translate(${S - 1},${S - 1})`}>
                    {/* a flag, where cities have a plate under a skyline */}
                    <path d="M-4.4 4.6V-3.6H5L3.4 -.2 5 3.2H-3.6V4.6Z" fill={colors[o]} stroke="#0b1220" strokeWidth={1.8} strokeLinejoin="round" />
                    <path d="M-4.4 4.6V-3.6H5L3.4 -.2 5 3.2H-3.6V4.6Z" fill={colors[o]} stroke="#fff" strokeWidth={0.55} strokeLinejoin="round" />
                    <text y={1.7} fontSize={5} textAnchor="middle" fill="#fff" stroke="#0b1220" strokeWidth={1.1} paintOrder="stroke" fontWeight={800}>{n}</text>
                  </g>}
                  <title>{`${n}× ${UNITS[type as UnitType].name}`}</title>
                </g>);
            });
          }
          if (founders.has(capitals.get(t.id) ?? '')) items.push(<circle key="fd" cx={t.x - 15} cy={t.y - 5} r={6.6} fill="#0b1220cc" stroke="#e8c56a" strokeWidth={1.1} strokeDasharray="2.4 .9" />);
          if (capitals.has(t.id)) items.push(<text key="cap" x={t.x - 15} y={t.y - 1.5} fontSize={10} textAnchor="middle" fill={colors[capitals.get(t.id)!]} stroke="#000" strokeWidth={0.4}>★</text>);
          if (battleTiles.has(t.id)) items.push(<text key="b" x={t.x - 9} y={t.y + 9} fontSize={9}>⚔</text>);
          if (nukeTiles.has(t.id)) items.push(<text key="n" x={t.x + 8} y={t.y - 6} fontSize={8} fill="#facc15">☢</text>);
          if (Object.values(ts.bunkers).some((n) => n > 0)) items.push(<text key="bk" x={t.x - 10} y={t.y - 5} fontSize={6} fill="#cbd5e1">▣</text>);
          if (zoomed && t.kind === 'land' && !items.length) items.push(<text key="nm" data-notr="" x={t.x} y={t.y + 2} fontSize={6} textAnchor="middle" fill="rgba(255,255,255,.55)">{(({ main, sub }) => (sub ? `${main} ${sub}` : main))(placeParts(t.name))}</text>);
          if (!items.length) return null;
          const k = markerScale(t);
          return <g key={t.id} transform={`translate(${t.x},${t.y}) scale(${k}) translate(${-t.x},${-t.y})`}>{items}</g>;
        }); })()}
      </g>
      <FlatStrikes events={s.missileEvents} colors={colors} me={me} look={look} />
      {void me}
    </svg>
    </>
  );
}

/** Three towers standing on the plate of a city (globe/models.ts: badge). */
const SKYLINE = 'M-4.4 -5V-7.8H-2.2V-5ZM-1.5 -5V-9.9H1.5V-5ZM2.2 -5V-8.6H4.4V-5Z';
