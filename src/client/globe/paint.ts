// Paints the political/terrain map into an equirectangular canvas used as the globe texture.
import { MAP, TILES } from '../../shared/map';
import { hotTurns, irradiated, jammed, rebuildTurns } from '../../shared/engine/blast';
import type { GameState } from '../../shared/types';
import { tileGeoms } from './geo';
import { coveredBy, observedTiles } from '../../shared/engine/space';
import { controlFill, diploColor, type MapMode } from '../diplomap';
import { controlMap } from '../../shared/engine/control';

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

/** A clean sea with pale water along the coasts: open water over what the photograph has outside the territories
 *  (its coast does not follow theirs exactly), the land's outline glowing softly outwards, then the land back on top. */
function shallows(c: CanvasRenderingContext2D, earth: HTMLImageElement) {
  const q = 4, m = document.createElement('canvas'); m.width = TEX_W / q; m.height = TEX_H / q;
  const g = m.getContext('2d')!, land = new Path2D(), geoms = tileGeoms();
  for (const t of TILES) if (t.kind === 'land') for (const dx of [OX, OX - MAP.width]) if (onCanvas(geoms[t.id].box, dx)) land.addPath(geoms[t.id].path, new DOMMatrix([S, 0, 0, S, dx * S, OY * S]));
  g.scale(1 / q, 1 / q); g.fillStyle = g.strokeStyle = '#5fd0d8'; g.lineJoin = 'round';
  for (const w of [34, 24, 15, 7]) { g.globalAlpha = 0.17; g.lineWidth = w; g.stroke(land); }
  const top = OY * S, foot = (OY + MAP.height) * S, deep = c.createLinearGradient(0, top - 40, 0, foot + 40);
  deep.addColorStop(0, 'rgba(12,44,84,0)'); deep.addColorStop(0.05, 'rgba(12,44,84,.86)'); deep.addColorStop(0.5, 'rgba(10,52,96,.86)'); deep.addColorStop(0.95, 'rgba(12,44,84,.86)'); deep.addColorStop(1, 'rgba(12,44,84,0)');
  c.fillStyle = deep; c.fillRect(0, top - 40, TEX_W, foot - top + 80);
  c.save(); c.imageSmoothingQuality = 'high'; c.globalAlpha = 0.85; c.drawImage(m, 0, 0, TEX_W, TEX_H); c.globalAlpha = 1; c.clip(land); c.drawImage(earth, 0, 0, TEX_W, TEX_H); c.restore();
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
        if (owners.length === 1) { c.fillStyle = diploColor(s, me, owners[0][0]) + (sat ? '96' : 'd8'); c.fill(geoms[t.id].path); }
        else if (owners.length > 1) { c.fillStyle = 'rgba(107,114,128,.85)'; c.fill(geoms[t.id].path); }
        else { c.fillStyle = 'rgba(20,24,30,.55)'; c.fill(geoms[t.id].path); }
      }
      if (mode === 'political') {
        if (owners.length === 1) { c.fillStyle = colors[owners[0][0]] + (sat ? '8c' : 'c8'); c.fill(geoms[t.id].path); }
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
    // the seas: my merchant lanes, pirate waters, fishing fleets and oil rigs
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
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const t of TILES) {
      if (t.kind !== 'sea' || !onCanvas(geoms[t.id].box, dx, 20)) continue;
      const pr = s.piracy?.[t.id] ?? 0;
      if (pr > 0.12) { c.font = `${8 + pr * 8}px sans-serif`; c.globalAlpha = 0.5 + pr * 0.6; c.fillStyle = '#f87171'; c.fillText('☠', t.x + 10, t.y - 8); c.globalAlpha = 1; }
    }
    c.font = '8px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    // the trefoil and the turns left: nothing can be rebuilt here yet
    for (const t of blast) {
      const hot = hotTurns(s, t);
      if (!hot || !onCanvas(geoms[t].box, dx, 25)) continue;
      const k = Math.max(0.6, Math.min(1.05, 0.42 + Math.sqrt(TILES[t].area) * 0.36));
      c.save(); c.translate(TILES[t].x + 15 * k, TILES[t].y - 11 * k); c.scale(k, k);
      c.fillStyle = '#facc15'; c.strokeStyle = '#111'; c.lineWidth = 1; c.beginPath(); c.arc(0, 0, 7, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = '#111';
      for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + Math.PI / 3 + (i * 2 * Math.PI) / 3; c.beginPath(); c.arc(0, 0, 5.6, a - Math.PI / 6, a + Math.PI / 6); c.arc(0, 0, 2, a + Math.PI / 6, a - Math.PI / 6, true); c.fill(); }
      c.beginPath(); c.arc(0, 0, 1.2, 0, Math.PI * 2); c.fill();
      c.font = 'bold 7px sans-serif'; c.lineWidth = 2; c.fillStyle = '#fde047'; c.strokeText(String(hot), 0, 11.5); c.fillText(String(hot), 0, 11.5);
      c.restore();
    }
    // names + markers
    for (const t of TILES) {
      if (!onCanvas(geoms[t.id].box, dx, 25)) continue;
      if (!s.weatherNext?.[t.id]) continue;
      // place names are drawn as sharp text over the globe (scene labels), not into the texture
      const k = Math.max(0.6, Math.min(1.35, 0.55 + Math.sqrt(t.area) * 0.45));
      c.save(); c.translate(t.x, t.y); c.scale(k, k); c.translate(-t.x, -t.y);
      const fc = s.weatherNext?.[t.id];
      if (fc) { c.font = '8px sans-serif'; c.fillStyle = fc === 'storm' ? '#ffd166' : '#e2e8f0'; c.strokeStyle = '#000'; c.lineWidth = 0.5; const g = fc === 'storm' ? '⛈' : '☁'; c.strokeText(g, t.x + 14, t.y + 10); c.fillText(g, t.x + 14, t.y + 10); }
      c.restore();
    }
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
