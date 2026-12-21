// Small SVG charts in the game's neon style. Colour always follows the nation (its own map colour),
// and every series is also named in text, because several nation colours sit close for colour-blind readers.
// Hover text goes through `data-tip` (TipLayer), so each mark explains itself.
import type { ReactNode } from 'react';
import { TILES } from '../shared/map';
import type { GameState } from '../shared/types';

export interface Slice { id: string; label: string; value: number; color: string; me?: boolean }

const f1 = (v: number) => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10);

/** Donut: share of a whole (≤ 8 slices), 2px gaps between slices, the total in the hole. */
export function Donut({ data, size = 150, center, unit = '' }: { data: Slice[]; size?: number; center?: ReactNode; unit?: string }) {
  const total = data.reduce((a, d) => a + Math.max(0, d.value), 0) || 1;
  const R = 46, r = 31;
  let a0 = -Math.PI / 2;
  const gap = data.filter((d) => d.value > 0).length > 1 ? 0.035 : 0;
  return (
    <svg className="chart donut" viewBox="-50 -50 100 100" width={size} height={size}>
      <circle r={(R + r) / 2} fill="none" stroke="rgba(255,255,255,.06)" strokeWidth={R - r} />
      {data.map((d) => {
        const sweep = (Math.max(0, d.value) / total) * Math.PI * 2;
        const s = a0 + gap / 2, e = a0 + sweep - gap / 2;
        a0 += sweep;
        if (e <= s) return null;
        const big = e - s > Math.PI ? 1 : 0;
        const p = (rad: number, a: number) => `${(Math.cos(a) * rad).toFixed(2)} ${(Math.sin(a) * rad).toFixed(2)}`;
        const R2 = d.me ? R + 2.5 : R;
        return <path key={d.id} className="slice" d={`M${p(R2, s)}A${R2} ${R2} 0 ${big} 1 ${p(R2, e)}L${p(r, e)}A${r} ${r} 0 ${big} 0 ${p(r, s)}Z`}
          fill={d.color} style={{ ['--c' as string]: d.color }} data-tip={`${d.label}: ${f1(d.value)}${unit} (${Math.round((100 * d.value) / total)}%)`} />;
      })}
      {center && <foreignObject x={-r} y={-r} width={r * 2} height={r * 2}><div className="donut-c">{center}</div></foreignObject>}
    </svg>
  );
}

/** Ranked horizontal bars, one per nation, name and value in text beside each. */
export function Bars({ data, max, unit = '', fmt }: { data: Slice[]; max?: number; unit?: string; fmt?: (v: number) => string }) {
  const top = max ?? Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="chart hbars">
      {data.map((d) => (
        <div key={d.id} className={'hbar' + (d.me ? ' me' : '')} data-tip={`${d.label}: ${fmt ? fmt(d.value) : f1(d.value) + unit}`}>
          <span className="nm"><i style={{ background: d.color }} />{d.label}</span>
          <span className="track"><b style={{ width: `${Math.max(2, (100 * d.value) / top)}%`, background: `linear-gradient(90deg, ${d.color}55, ${d.color})`, boxShadow: `0 0 8px ${d.color}88` }} /></span>
          <span className="v">{fmt ? fmt(d.value) : f1(d.value)}</span>
        </div>
      ))}
    </div>
  );
}

export interface Series { id: string; label: string; color: string; pts: (number | null)[]; me?: boolean }

/** Lines over turns on one axis; each line is named at its end. Hovering a turn shows every value. */
export function Lines({ series, firstTurn, height = 140, unit = '' }: { series: Series[]; firstTurn: number; height?: number; unit?: string }) {
  const n = Math.max(0, ...series.map((x) => x.pts.length));
  if (n < 2) return <div className="chart-empty">📈 …</div>;
  const vals = series.flatMap((x) => x.pts.filter((v): v is number => v !== null));
  const lo = Math.min(0, ...vals), hi = Math.max(1, ...vals);
  const W = 320, H = height, L = 26, R = 34, T = 8, B = 16;
  const X = (i: number) => L + ((W - L - R) * i) / (n - 1);
  const Y = (v: number) => T + (H - T - B) * (1 - (v - lo) / (hi - lo || 1));
  const ticks = [lo, (lo + hi) / 2, hi];
  // end labels, nudged apart so they never overlap
  const ends = series.map((x) => { const last = [...x.pts].reverse().find((v) => v !== null); return { x, y: last == null ? null : Y(last), v: last }; })
    .filter((e) => e.y !== null).sort((a, b) => a.y! - b.y!);
  for (let i = 1; i < ends.length; i++) if (ends[i].y! - ends[i - 1].y! < 10) ends[i].y = ends[i - 1].y! + 10;
  const legend = series.length > 1 ? [...ends].sort((a, b) => b.v! - a.v!) : [];
  return (
    <div className="lines-wrap">
    <svg className="chart lines" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet">
      <defs>{series.map((x) => (
        <linearGradient key={x.id} id={`lg-${x.id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={x.color} stopOpacity={x.me ? 0.35 : 0.12} /><stop offset="1" stopColor={x.color} stopOpacity="0" /></linearGradient>
      ))}</defs>
      {ticks.map((v, i) => <g key={i}><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} className="grid" /><text x={L - 4} y={Y(v) + 3} textAnchor="end" className="axis">{hi - lo < 10 ? f1(v) : Math.round(v)}</text></g>)}
      <text x={L} y={H - 3} className="axis">{`T${firstTurn}`}</text>
      <text x={W - R} y={H - 3} textAnchor="end" className="axis">{`T${firstTurn + n - 1}`}</text>
      {series.map((x) => {
        const pts = x.pts.map((v, i) => (v === null ? null : [X(i), Y(v)] as const)).filter((p): p is readonly [number, number] => !!p);
        if (pts.length < 2) return null;
        const line = pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
        return <g key={x.id}>
          {x.me && <polygon points={`${pts[0][0]},${Y(lo)} ${line} ${pts.at(-1)![0]},${Y(lo)}`} fill={`url(#lg-${x.id})`} />}
          <polyline points={line} fill="none" stroke={x.color} strokeWidth={x.me ? 2.4 : 1.6} strokeLinejoin="round" strokeLinecap="round" className="glow" style={{ ['--c' as string]: x.color }} />
        </g>;
      })}
      {ends.map((e) => <g key={e.x.id}><circle cx={W - R} cy={Y(e.v!)} r={2.6} fill={e.x.color} /><text x={W - R + 6} y={e.y! + 3} className="end" fill={e.x.color}>{Math.abs(e.v!) < 20 ? f1(e.v!) : Math.round(e.v!)}</text></g>)}
      {Array.from({ length: n }, (_, i) => (
        <rect key={i} x={X(i) - (W - L - R) / (n - 1) / 2} y={T} width={(W - L - R) / (n - 1)} height={H - T - B} fill="transparent" className="hit"
          data-tip={`T${firstTurn + i}\n` + series.map((x) => `${x.label}: ${x.pts[i] == null ? '—' : f1(x.pts[i]!) + unit}`).join('\n')} />
      ))}
    </svg>
    {legend.length > 0 && <div className="lines-legend">
      {legend.map((e) => <span key={e.x.id} className={e.x.me ? 'me' : ''}><i style={{ background: e.x.color }} /><span className="ll-name">{e.x.label}</span><b data-notr>{Math.abs(e.v!) < 20 ? f1(e.v!) : Math.round(e.v!)}{unit}</b></span>)}
    </div>}
    </div>
  );
}

/** Radar (spider) chart: each nation's profile on the same 0–100 axes. */
export function Radar({ axes, series, size = 190 }: { axes: string[]; series: { id: string; label: string; color: string; vals: number[]; me?: boolean }[]; size?: number }) {
  const k = axes.length, R = 36;
  const pt = (i: number, v: number) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / k; return [Math.cos(a) * R * v / 100, Math.sin(a) * R * v / 100]; };
  return (
    <svg className="chart radar" viewBox="-56 -50 112 100" width={size} height={size * 100 / 112}>
      {[25, 50, 75, 100].map((v) => <polygon key={v} className="grid" points={axes.map((_, i) => pt(i, v).join(',')).join(' ')} fill="none" />)}
      {axes.map((a, i) => { const [x, y] = pt(i, 100); const [lx, ly] = pt(i, 128); return <g key={a}><line className="grid" x1={0} y1={0} x2={x} y2={y} /><text x={lx} y={ly + 2} textAnchor="middle" className="axis">{a}</text></g>; })}
      {[...series].sort((a, b) => Number(!!a.me) - Number(!!b.me)).map((s) => (
        <polygon key={s.id} points={s.vals.map((v, i) => pt(i, v).join(',')).join(' ')} fill={s.color} fillOpacity={s.me ? 0.28 : 0.08} stroke={s.color} strokeWidth={s.me ? 1.4 : 0.8}
          className="glow" style={{ ['--c' as string]: s.color }} data-tip={`${s.label}\n` + axes.map((a, i) => `${a}: ${Math.round(s.vals[i])}`).join('\n')} />
      ))}
    </svg>
  );
}

/** Distribution map: every city territory as a dot in its owner's colour, sized by its cities. */
export function CityMap({ s, height = 150 }: { s: GameState; height?: number }) {
  const color = new Map(s.players.map((p) => [p.id, p.color] as const));
  const name = new Map(s.players.map((p) => [p.id, p.name] as const));
  const dots: ReactNode[] = [];
  for (let t = 0; t < s.tiles.length; t++) {
    let best = '', n = 0;
    for (const [o, c] of Object.entries(s.tiles[t].cities)) if (c > n) { n = c; best = o; }
    const T = TILES[t];
    if (!n) { if (T.kind === 'land') dots.push(<circle key={t} cx={T.x} cy={T.y} r={5} className="land" />); continue; }
    dots.push(<circle key={t} cx={T.x} cy={T.y} r={7 + Math.sqrt(n) * 7} fill={color.get(best) ?? '#888'} className="city" style={{ ['--c' as string]: color.get(best) ?? '#888' }}
      data-tip={`${T.name} · ${name.get(best) ?? ''}: ${n} 🏙`} />);
  }
  return <svg className="chart citymap" viewBox="0 0 2180 800" style={{ height }} preserveAspectRatio="xMidYMid meet">{dots}</svg>;
}

// ---------- power over time: recorded on this device, one point a turn ----------
const KEY = (id: string) => 'annexation-power-' + id;
export function recordPower(gameId: string, turn: number, idx: Record<string, number>) {
  try {
    const h: Record<string, Record<string, number>> = JSON.parse(localStorage.getItem(KEY(gameId)) ?? '{}');
    h[turn] = idx;
    const turns = Object.keys(h).map(Number).sort((a, b) => a - b);
    for (const t of turns.slice(0, Math.max(0, turns.length - 80))) delete h[t];
    localStorage.setItem(KEY(gameId), JSON.stringify(h));
  } catch { /* storage full or blocked: no history */ }
}
export function powerHistory(gameId: string): { first: number; byNation: (id: string) => (number | null)[] } {
  let h: Record<string, Record<string, number>> = {};
  try { h = JSON.parse(localStorage.getItem(KEY(gameId)) ?? '{}'); } catch { /* none */ }
  const turns = Object.keys(h).map(Number).sort((a, b) => a - b);
  if (!turns.length) return { first: 0, byNation: () => [] };
  const first = turns[0], last = turns.at(-1)!;
  return { first, byNation: (id) => Array.from({ length: last - first + 1 }, (_, i) => h[first + i]?.[id] ?? null) };
}

/** One bar split into shares (each nation's part, then contested and unheld), labelled below. */
export function ShareBar({ parts, total }: { parts: { id: string; label: string; value: number; color: string; me?: boolean; hatch?: boolean }[]; total: number }) {
  const shown = parts.filter((p) => p.value > 0);
  return (
    <div className="chart sharebar">
      <div className="sb-track">
        {shown.map((p) => <i key={p.id} className={(p.me ? 'me' : '') + (p.hatch ? ' hatch' : '')} style={{ width: `${(100 * p.value) / Math.max(1, total)}%`, background: p.hatch ? undefined : p.color }}
          data-tip={`${p.label}: ${p.value} (${Math.round((100 * p.value) / Math.max(1, total))}%)`} />)}
      </div>
      <div className="sb-legend">
        {shown.map((p) => <span key={p.id} className={p.me ? 'me' : ''}><i className={p.hatch ? 'hatch' : ''} style={{ background: p.hatch ? undefined : p.color }} />{p.label} <b>{(100 * p.value) / Math.max(1, total) < 1 ? '<1' : Math.round((100 * p.value) / Math.max(1, total))}%</b></span>)}
      </div>
    </div>
  );
}
