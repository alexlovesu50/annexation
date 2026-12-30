// Paints the political/terrain map into an equirectangular canvas used as the globe texture.
import { MAP, TILES } from '../../shared/map';
import { ISLETS } from '../../shared/islets';
import { irradiated, jammed, rebuildTurns } from '../../shared/engine/blast';
import type { GameState } from '../../shared/types';
import { tileGeoms } from './geo';
import { coveredBy, observedTiles } from '../../shared/engine/space';
import { controlFill, diploColor, type MapMode } from '../diplomap';
import { controlMap } from '../../shared/engine/control';
import { KEPT } from '../revive';
import { atOnce } from './steps';

export const TEX_W = 4096, TEX_H = 2048;
const S = TEX_W / MAP.width; // px per map unit
const OX = 66, OY = 72; // map origin inside the full 360x180 frame, in map units (11°, 12°)

const DEPOSIT_FILL: Record<string, string[]> = {
  grain: ['#4d6a2e', '#5f8a2c', '#76a92a'],
  iron: ['#5b6170', '#6f7890', '#8792b3'],
  oil: ['#4a3d33', '#5e4632', '#7a522c'],
};

export interface PaintInput {
  s: GameState; mode: MapMode; me?: string;
  highlight: Set<number>; attackable: Set<number>; boosted?: Set<number>;
  /** satellite imagery (equirectangular, whole planet); the political layer is tinted over it */
  earth?: HTMLImageElement;
}

let bg: HTMLCanvasElement | null = null;
function background() {
  if (bg) return bg;
  bg = document.createElement('canvas');
  bg.width = TEX_W; bg.height = TEX_H;
  const c = bg.getContext('2d')!;
  const g = c.createLinearGradient(0, 0, 0, TEX_H);
  g.addColorStop(0, '#dfe9f2'); g.addColorStop(0.035, '#9fb6cc'); g.addColorStop(0.06, '#123156');
  g.addColorStop(0.5, '#0c2a52'); g.addColorStop(0.83, '#0f2a4c'); g.addColorStop(0.9, '#8aa3bb'); g.addColorStop(0.93, '#e6eef5'); g.addColorStop(1, '#f4f8fb');
  c.fillStyle = g; c.fillRect(0, 0, TEX_W, TEX_H);
  // ocean speckle so the sea isn't flat
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * TEX_W, y = TEX_H * (0.06 + Math.random() * 0.78);
    c.fillStyle = `rgba(${Math.random() < 0.5 ? '120,170,230' : '0,10,30'},${0.04 + Math.random() * 0.05})`;
    c.beginPath(); c.arc(x, y, 2 + Math.random() * 14, 0, Math.PI * 2); c.fill();
  }
  return bg;
}

/** The map is drawn twice, the second copy shifted one map width left, so territories cross the 180° seam.
 *  A territory is drawn in a copy only if it (with its markers, `m` map units around it) lands on the canvas. */
const onCanvas = (box: [number, number, number, number], dx: number, m = 0) => box[2] + dx > -m && box[0] + dx < MAP.width + m;

/** The shelf round the land as one colour of varying strength, worked out once: strongest at the shore, sinking into
 *  the open sea, its width uneven as real shallows are (an even band of light reads as haze). */
let shelf: HTMLCanvasElement | null = null;
const shelfSea = () => shelf ?? atOnce(shelving());
export function* shelving() {
  if (shelf) return shelf;
  const W = TEX_W / 4, H = TEX_H / 4, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d', KEPT)!;
  g.scale(0.25, 0.25); g.fillStyle = '#fff'; g.fill(landPath());
  const img = g.getImageData(0, 0, W, H), d = img.data, n = W * H; let a = new Float32Array(n), b = new Float32Array(n);
  for (let k = 0; k < n; k++) a[k] = d[k * 4 + 3] / 255;
  // land blurred outwards (a box three times over is close to a soft round brush)
  const r = 2, w = 2 * r + 1;
  yield;
  for (let pass = 0; pass < 3; pass++) {
    yield;
    for (let y = 0; y < H; y++) { const o = y * W; let t = 0; for (let x = -r; x <= r; x++) t += a[o + ((x + W) % W)]; for (let x = 0; x < W; x++) { b[o + x] = t / w; t += a[o + ((x + r + 1) % W)] - a[o + ((x - r + W) % W)]; } }
    for (let x = 0; x < W; x++) { const at = (y: number) => b[Math.max(0, Math.min(H - 1, y)) * W + x]; let t = 0; for (let y = -r; y <= r; y++) t += at(y); for (let y = 0; y < H; y++) { a[y * W + x] = t / w; t += at(y + r + 1) - at(y - r); } }
  }
  const hash = (x: number, y: number) => { const q = Math.imul(Math.imul(x, 374761393) + Math.imul(y, 668265263) ^ 0x5bd1e995, 1274126177); return ((q ^ (q >>> 15)) >>> 0) / 4294967296; };
  const noise = (x: number, y: number, cell: number) => { const p = W / cell, i = Math.floor(x / cell), j = Math.floor(y / cell), s = (t: number) => t * t * (3 - 2 * t), u = s(x / cell - i), v = s(y / cell - j), i2 = (i + 1) % p; return (hash(i, j) * (1 - u) + hash(i2, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i2, j + 1) * u) * v; };
  for (let k = 0; k < n; k++) {
    if (k % (W * 16) === 0) yield;
    let t = 0;
    if (a[k] > 0.004) { const x = k % W, y = (k / W) | 0; t = Math.min(1, a[k] * 2 * (0.25 + 1.1 * (0.6 * noise(x, y, 16) + 0.4 * noise(x, y, 4)))); }
    d[k * 4] = 26; d[k * 4 + 1] = 88; d[k * 4 + 2] = 122; d[k * 4 + 3] = 255 * 0.8 * t * Math.sqrt(t);
  }
  g.putImageData(img, 0, 0);
  return (shelf = cv);
}
let landAll: Path2D | null = null;
function landPath() {
  if (landAll) return landAll;
  const land = new Path2D(), geoms = tileGeoms();
  for (const t of TILES) if (t.kind === 'land') for (const dx of [OX, OX - MAP.width]) if (onCanvas(geoms[t.id].box, dx)) land.addPath(geoms[t.id].path, new DOMMatrix([S, 0, 0, S, dx * S, OY * S]));
  return (landAll = land);
}

/** A clean sea: open water over what the photograph has outside the territories (its coast does not follow theirs
 *  exactly), the shallows, then the land back on top. */
function shallows(c: CanvasRenderingContext2D, earth: HTMLImageElement) {
  const top = OY * S, foot = (OY + MAP.height) * S, deep = c.createLinearGradient(0, top - 40, 0, foot + 40);
  deep.addColorStop(0, 'rgba(12,44,84,0)'); deep.addColorStop(0.05, 'rgba(12,44,84,.86)'); deep.addColorStop(0.5, 'rgba(10,52,96,.86)'); deep.addColorStop(0.95, 'rgba(12,44,84,.86)'); deep.addColorStop(1, 'rgba(12,44,84,0)');
  c.fillStyle = deep; c.fillRect(0, top - 40, TEX_W, foot - top + 80);
  c.save(); c.imageSmoothingQuality = 'high'; c.drawImage(shelfSea(), 0, 0, TEX_W, TEX_H); c.clip(landPath()); c.drawImage(earth, 0, 0, TEX_W, TEX_H); c.restore();
  // islets drawn larger than they are lie over water in the photograph: green slopes instead
  c.save(); c.fillStyle = '#56703f'; c.strokeStyle = '#8d8567'; c.lineWidth = 0.25;
  for (const dx of [OX, OX - MAP.width]) { c.setTransform(S, 0, 0, S, dx * S, OY * S); for (const i of ISLETS) if (i.grown) for (const r of i.rings) { c.beginPath(); r.forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill(); c.stroke(); } }
  c.restore();
}

/** The globe's own texture: everything that never changes during a game (sea, terrain, coast glow, mountains).
 *  Painted once per map mode and imagery; ownership, fog and markers go on the overlay (paintMap). */
export function paintBase(cv: HTMLCanvasElement, mode: MapMode, earth?: HTMLImageElement) {
  const c = cv.getContext('2d')!;
  c.setTransform(1, 0, 0, 1, 0, 0);
  if (earth) { c.drawImage(earth, 0, 0, TEX_W, TEX_H); shallows(c, earth); }
  else { c.drawImage(background(), 0, 0); bg = null; }   // the speckled ocean lives on in this layer
  const sat = !!earth;
  const geoms = tileGeoms();
  for (const dx of [OX, OX - MAP.width]) {
    c.setTransform(S, 0, 0, S, dx * S, OY * S);
    c.lineJoin = 'round';
    // sea cells: faint variation
    for (const t of TILES) {
      if (t.kind !== 'sea' || !onCanvas(geoms[t.id].box, dx, 2)) continue;
      if (!sat) { c.fillStyle = t.id % 3 ? 'rgba(20,60,110,.18)' : 'rgba(40,90,150,.16)'; c.fill(geoms[t.id].path); }
      c.strokeStyle = 'rgba(160,200,255,.08)'; c.lineWidth = 0.6; c.stroke(geoms[t.id].path);
    }
    // coast glow
    if (!sat) {
      c.save(); c.shadowColor = 'rgba(120,200,255,.9)'; c.shadowBlur = 10 * S;
      c.fillStyle = '#2c3a2a';
      for (const t of TILES) if (t.kind === 'land' && onCanvas(geoms[t.id].box, dx, 12)) c.fill(geoms[t.id].path);
      c.restore();
    }
    // ground: resource terrain (with satellite imagery only a light tint in terrain view)
    for (const t of TILES) {
      if (t.kind !== 'land' || !onCanvas(geoms[t.id].box, dx, 2)) continue;
      const terrain = t.desolate ? '#6b604a' : DEPOSIT_FILL[t.deposit ?? 'grain'][(t.richness ?? 1) - 1];
      if (!sat) { c.fillStyle = terrain; c.fill(geoms[t.id].path); }
      else if (mode === 'terrain') { c.fillStyle = terrain + '40'; c.fill(geoms[t.id].path); }
    }
  }
}

/** The overlay over the globe (transparent): ownership, borders, fog, reach highlights and city markers. */
export function paintMap(canvas: HTMLCanvasElement, { s, mode, highlight, attackable, boosted, me, earth }: PaintInput) {
  const c = canvas.getContext('2d')!;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, canvas.width, canvas.height);
  const sat = !!earth;
  const geoms = tileGeoms();
  const colors = Object.fromEntries(s.players.map((p) => [p.id, p.color]));
  const blast = s.tiles.flatMap((t, i) => (t.fallout ? [i] : []));
  // fog of war: what this player can see, and what its satellites watch (§8)
  const seen = me && s.phase !== 'lobby' && s.players.some((p) => p.id === me) ? observedTiles(s, me) : null;
  const satView = me ? coveredBy(s, me) : new Set<number>();
  const ctl = mode === 'air' || mode === 'sea' ? controlMap(s, mode) : null;

  for (const dx of [OX, OX - MAP.width]) {
    c.setTransform(S, 0, 0, S, dx * S, OY * S);
    c.lineJoin = 'round';
    for (const t of TILES) {
      if (t.kind !== 'land' || !onCanvas(geoms[t.id].box, dx, 2)) continue;
      const ts = s.tiles[t.id];
      const owners = Object.entries(ts.cities).filter(([, n]) => n > 0);
      if (mode === 'diplomacy') {
        if (owners.length === 1) { c.fillStyle = diploColor(s, me, owners[0][0]) + (sat ? '74' : 'd8'); c.fill(geoms[t.id].path); }
        else if (owners.length > 1) { c.fillStyle = 'rgba(107,114,128,.85)'; c.fill(geoms[t.id].path); }
        else { c.fillStyle = 'rgba(20,24,30,.55)'; c.fill(geoms[t.id].path); }
      }
      if (mode === 'political') {
        if (owners.length === 1) { c.fillStyle = colors[owners[0][0]] + (sat ? '6a' : 'c8'); c.fill(geoms[t.id].path); }
        else if (owners.length > 1) { c.fillStyle = sat ? 'rgba(107,114,128,.55)' : 'rgba(107,114,128,.85)'; c.fill(geoms[t.id].path); }
        else if (!sat) { c.fillStyle = 'rgba(30,40,30,.45)'; c.fill(geoms[t.id].path); }
      }
      if (t.desolate) { c.fillStyle = 'rgba(0,0,0,.18)'; c.fill(geoms[t.id].path); }
    }
    // air / sea control: every territory in the holder's colour, contested ones in red
    if (ctl) for (const t of TILES) {
      if (!onCanvas(geoms[t.id].box, dx, 2)) continue;
      const fill = controlFill(ctl[t.id], colors);
      if (mode === 'sea' && t.kind === 'land') { c.fillStyle = 'rgba(12,16,24,.55)'; c.fill(geoms[t.id].path); continue; }
      if (!fill) { if (t.kind === 'land') { c.fillStyle = 'rgba(30,36,46,.6)'; c.fill(geoms[t.id].path); } continue; }
      c.fillStyle = fill; c.fill(geoms[t.id].path);
      if (ctl[t.id].contested) { c.strokeStyle = '#fca5a5'; c.lineWidth = 1.4; c.setLineDash([3, 2]); c.stroke(geoms[t.id].path); c.setLineDash([]); }
    }
    // after a nuclear explosion: radiation, the slow rebuilding, and the electromagnetic pulse
    if (blast.length) for (const t of blast) {
      if (!onCanvas(geoms[t].box, dx, 2)) continue;
      const hot = irradiated(s, t), path = geoms[t].path;
      if (hot || rebuildTurns(s, t)) {
        c.fillStyle = hot ? 'rgba(190,220,40,.17)' : 'rgba(150,120,70,.2)'; c.fill(path);
        c.save(); c.clip(path);
        const [x0, y0, x1, y1] = geoms[t].box, h = y1 - y0;
        c.strokeStyle = hot ? 'rgba(20,24,8,.34)' : 'rgba(30,22,10,.28)'; c.lineWidth = hot ? 1.5 : 1;
        c.beginPath(); for (let x = x0; x < x1 + h; x += 7) { c.moveTo(x, y0); c.lineTo(x - h, y1); } c.stroke();
        c.restore();
      }
      if (jammed(s, t)) { c.strokeStyle = 'rgba(150,190,255,.95)'; c.lineWidth = 1.6; c.setLineDash([1.5, 3]); c.stroke(path); c.setLineDash([]); }
    }
    // fog: unseen territories are dimmed and hatched; satellite coverage gets a cyan rim
    if (seen) for (const t of TILES) {
      if (seen.has(t.id) || !onCanvas(geoms[t.id].box, dx, 2)) continue;
      c.fillStyle = t.kind === 'land' ? 'rgba(6,10,18,.42)' : 'rgba(6,10,18,.22)';
      c.fill(geoms[t.id].path);
    }
    for (const t of satView) {
      if (!onCanvas(geoms[t].box, dx, 2)) continue;
      c.strokeStyle = 'rgba(90,220,255,.85)'; c.lineWidth = 1.1; c.setLineDash([2.5, 2]);
      c.stroke(geoms[t].path); c.setLineDash([]);
    }
    // reach highlights
    for (const t of TILES) {
      if ((!highlight.has(t.id) && !attackable.has(t.id)) || !onCanvas(geoms[t.id].box, dx, 2)) continue;
      const atk = attackable.has(t.id), oil = boosted?.has(t.id);
      c.fillStyle = atk ? 'rgba(239,68,68,.28)' : oil ? 'rgba(234,179,8,.12)' : 'rgba(34,197,94,.24)';
      c.fill(geoms[t.id].path);
      c.strokeStyle = atk ? '#ef4444' : oil ? '#eab308' : '#22c55e';
      c.lineWidth = oil ? 1.2 : 1.8;
      c.setLineDash(oil ? [4, 3] : []);
      c.stroke(geoms[t.id].path);
      c.setLineDash([]);
    }
    // radar coverage is drawn in 3D, at the station, turning with its dish (radar.ts)
    // the seas: my merchant lanes (weather, pirates and radiation are badges over the globe, see markBadge)
    const lanes = me ? s.players.find((p) => p.id === me)?.lanes ?? [] : [];
    c.setLineDash([3, 2.5]); c.lineWidth = 1.3;
    for (const l of lanes) {
      const pts = l.path.map((t) => TILES[t]);
      c.strokeStyle = (l.suspendedUntil ?? -1) >= s.turn ? 'rgba(248,113,113,.85)' : 'rgba(56,225,255,.85)';
      c.beginPath();
      pts.forEach((t, i) => { if (i && Math.abs(t.x - pts[i - 1].x) > MAP.width / 2) c.moveTo(t.x, t.y); else if (i) c.lineTo(t.x, t.y); else c.moveTo(t.x, t.y); });
      c.stroke();
    }
    c.setLineDash([]);
  }
}

/** The colour of each territory's frontier on this kind of map (null: no single owner, or a map without nations). */
export function frontiers(s: GameState, mode: MapMode, me?: string): (string | null)[] {
  const colors = Object.fromEntries(s.players.map((p) => [p.id, p.color]));
  return s.tiles.map((t, i) => {
    if (TILES[i].kind !== 'land' || mode === 'air' || mode === 'sea') return null;
    const own = Object.entries(t.cities).filter(([, n]) => n > 0);
    return own.length === 1 ? (mode === 'diplomacy' ? diploColor(s, me, own[0][0]) : colors[own[0][0]] ?? null) : null;
  });
}
