// Paints the political/terrain map into an equirectangular canvas used as the globe texture.
import { MAP, TILES } from '../../shared/map';
import type { GameState } from '../../shared/types';
import { RADAR_ARC, RADAR_RANGE_KM } from '../../shared/data';
import { tileGeoms } from './geo';
import { coveredBy, observedTiles } from '../../shared/engine/space';

export const TEX_W = 4096, TEX_H = 2048;
const S = TEX_W / MAP.width; // px per map unit
const OX = 66, OY = 72; // map origin inside the full 360x180 frame, in map units (11°, 12°)

const DEPOSIT_FILL: Record<string, string[]> = {
  grain: ['#4d6a2e', '#5f8a2c', '#76a92a'],
  iron: ['#5b6170', '#6f7890', '#8792b3'],
  oil: ['#4a3d33', '#5e4632', '#7a522c'],
};

export interface PaintInput {
  s: GameState; mode: 'political' | 'terrain'; me?: string;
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

export function paintMap(canvas: HTMLCanvasElement, { s, mode, highlight, attackable, boosted, me, earth }: PaintInput) {
  const c = canvas.getContext('2d')!;
  c.setTransform(1, 0, 0, 1, 0, 0);
  if (earth) c.drawImage(earth, 0, 0, TEX_W, TEX_H);
  else c.drawImage(background(), 0, 0);
  const sat = !!earth;
  const geoms = tileGeoms();
  const colors = Object.fromEntries(s.players.map((p) => [p.id, p.color]));
  // fog of war: what this player can see, and what its satellites watch (§8)
  const seen = me && s.phase !== 'lobby' && s.players.some((p) => p.id === me) ? observedTiles(s, me) : null;
  const satView = me ? coveredBy(s, me) : new Set<number>();
  const capitals = new Map<number, string>();
  for (const p of s.players) {
    const t = p.capitalTile ?? (p.capitalGeneral ? s.units[p.capitalGeneral]?.tile : undefined);
    if (t !== undefined && t !== null) capitals.set(t, p.id);
  }

  for (const dx of [OX, OX - MAP.width]) {
    c.setTransform(S, 0, 0, S, dx * S, OY * S);
    c.lineJoin = 'round';
    // sea cells: faint variation
    for (const t of TILES) {
      if (t.kind !== 'sea') continue;
      if (!sat) { c.fillStyle = t.id % 3 ? 'rgba(20,60,110,.18)' : 'rgba(40,90,150,.16)'; c.fill(geoms[t.id].path); }
      c.strokeStyle = 'rgba(160,200,255,.08)'; c.lineWidth = 0.6; c.stroke(geoms[t.id].path);
    }
    // coast glow
    if (!sat) {
      c.save(); c.shadowColor = 'rgba(120,200,255,.9)'; c.shadowBlur = 10 * S;
      c.fillStyle = '#2c3a2a';
      for (const t of TILES) if (t.kind === 'land') c.fill(geoms[t.id].path);
      c.restore();
    }
    for (const t of TILES) {
      if (t.kind !== 'land') continue;
      const ts = s.tiles[t.id];
      const owners = Object.entries(ts.cities).filter(([, n]) => n > 0);
      const terrain = t.desolate ? '#6b604a' : DEPOSIT_FILL[t.deposit ?? 'grain'][(t.richness ?? 1) - 1];
      // with satellite imagery the real ground shows through: terrain view adds only a light resource tint
      if (!sat) { c.fillStyle = terrain; c.fill(geoms[t.id].path); }
      else if (mode === 'terrain') { c.fillStyle = terrain + '40'; c.fill(geoms[t.id].path); }
      if (mode === 'political') {
        if (owners.length === 1) { c.fillStyle = colors[owners[0][0]] + (sat ? '78' : 'c8'); c.fill(geoms[t.id].path); }
        else if (owners.length > 1) { c.fillStyle = sat ? 'rgba(107,114,128,.55)' : 'rgba(107,114,128,.85)'; c.fill(geoms[t.id].path); }
        else if (!sat) { c.fillStyle = 'rgba(30,40,30,.45)'; c.fill(geoms[t.id].path); }
      }
      if (t.desolate) { c.fillStyle = 'rgba(0,0,0,.18)'; c.fill(geoms[t.id].path); }
      c.strokeStyle = 'rgba(8,12,18,.8)'; c.lineWidth = 0.9; c.stroke(geoms[t.id].path);
    }
    // fog: unseen territories are dimmed and hatched; satellite coverage gets a cyan rim
    if (seen) for (const t of TILES) {
      if (seen.has(t.id)) continue;
      c.fillStyle = t.kind === 'land' ? 'rgba(6,10,18,.42)' : 'rgba(6,10,18,.22)';
      c.fill(geoms[t.id].path);
    }
    for (const t of satView) {
      c.strokeStyle = 'rgba(90,220,255,.85)'; c.lineWidth = 1.1; c.setLineDash([2.5, 2]);
      c.stroke(geoms[t].path); c.setLineDash([]);
    }
    // reach highlights
    for (const t of TILES) {
      if (!highlight.has(t.id) && !attackable.has(t.id)) continue;
      const atk = attackable.has(t.id), oil = boosted?.has(t.id);
      c.fillStyle = atk ? 'rgba(239,68,68,.28)' : oil ? 'rgba(234,179,8,.12)' : 'rgba(34,197,94,.24)';
      c.fill(geoms[t.id].path);
      c.strokeStyle = atk ? '#ef4444' : oil ? '#eab308' : '#22c55e';
      c.lineWidth = oil ? 1.2 : 1.8;
      c.setLineDash(oil ? [4, 3] : []);
      c.stroke(geoms[t.id].path);
      c.setLineDash([]);
    }
    // my radar coverage: translucent sectors (km -> map units; longitude stretched by latitude)
    const meP = s.players.find((x) => x.id === me);
    const tier = meP?.tech?.radar ?? 0;
    if (tier) {
      s.tiles.forEach((ts, ti) => {
        for (const r of ts.radars ?? []) {
          if (r.owner !== me) continue;
          const t = TILES[ti];
          const lat = 78 - t.y / 6;
          const rad = (RADAR_RANGE_KM[tier] / 111) * 6, sx = 1 / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
          const arc = RADAR_ARC[tier];
          c.beginPath(); c.moveTo(t.x, t.y);
          for (let a = -arc / 2; a <= arc / 2 + 0.01; a += Math.max(2, arc / 60)) {
            const ang = ((r.facing + a) * Math.PI) / 180;
            c.lineTo(t.x + Math.sin(ang) * rad * sx, t.y - Math.cos(ang) * rad);
          }
          c.closePath();
          const g = c.createRadialGradient(t.x, t.y, 0, t.x, t.y, rad * sx);
          g.addColorStop(0, r.emitting ? 'rgba(80,255,170,.28)' : 'rgba(160,160,160,.15)');
          g.addColorStop(1, r.emitting ? 'rgba(80,255,170,.04)' : 'rgba(160,160,160,.02)');
          c.fillStyle = g; c.fill();
          c.strokeStyle = r.emitting ? 'rgba(110,255,190,.6)' : 'rgba(180,180,180,.4)'; c.lineWidth = 0.7;
          c.setLineDash([3, 2]); c.stroke(); c.setLineDash([]);
        }
      });
    }
    // mountains
    c.font = '8px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const m of MAP.mountainMarks) { c.fillStyle = '#e2b77a'; c.fillText('▲', m.x, m.y); }
    // names + markers
    for (const t of TILES) {
      const ts = s.tiles[t.id];
      const owners = Object.entries(ts.cities).filter(([, n]) => n > 0);
      if (t.kind === 'land') {
        c.font = '600 4.2px Inter, sans-serif'; c.fillStyle = 'rgba(255,255,255,.55)';
        c.fillText(t.name.replace(' — ', ' '), t.x, t.y + 9);
      }
      const k = Math.max(0.6, Math.min(1.35, 0.55 + Math.sqrt(t.area) * 0.45));
      c.save(); c.translate(t.x, t.y); c.scale(k, k); c.translate(-t.x, -t.y);
      owners.forEach(([o, n], i) => {
        const x = t.x - 6 + i * 9, y = t.y - 5;
        c.fillStyle = '#f8fafc'; c.strokeStyle = colors[o]; c.lineWidth = 1.6;
        roundRect(c, x - 4.5, y - 4.5, 9, 9, 1.5); c.fill(); c.stroke();
        c.fillStyle = '#111'; c.font = '700 7px Inter, sans-serif'; c.fillText(String(n), x, y + 0.5);
      });
      const res: [string, number, string, string][] = [];
      if (ts.sources.grain) res.push(['G', ts.sources.grain, '#65a30d', '#fff']);
      if (ts.sources.iron) res.push(['I', ts.sources.iron, '#cbd5e1', '#111']);
      if (ts.sources.oil) res.push(['O', ts.sources.oil, '#0f0f0f', '#fbbf24']);
      if (ts.enrichment) res.push(['U', ts.enrichment, '#facc15', '#111']);
      res.forEach(([l, n, b, f], i) => {
        const x = t.x - (res.length - 1) * 5 + i * 10, y = t.y - (owners.length ? 15 : 6);
        c.fillStyle = b; c.strokeStyle = '#000'; c.lineWidth = 0.5;
        roundRect(c, x - 4.6, y - 4, 9.2, 8, 2); c.fill(); c.stroke();
        c.fillStyle = f; c.font = '800 6.2px Inter, sans-serif'; c.fillText(l + (n > 1 ? n : ''), x, y + 0.4);
      });
      if (capitals.has(t.id)) {
        c.font = '11px sans-serif'; c.fillStyle = colors[capitals.get(t.id)!]; c.strokeStyle = '#000'; c.lineWidth = 0.6;
        c.strokeText('★', t.x - 15, t.y - 5); c.fillText('★', t.x - 15, t.y - 5);
      }
      const bases = Object.entries(ts.airbases ?? {}).filter(([, n]) => n > 0);
      if (bases.length) { c.font = '7px sans-serif'; c.fillStyle = colors[bases[0][0]] ?? '#fff'; c.strokeStyle = '#000'; c.lineWidth = 0.5; c.strokeText('✈', t.x + 12, t.y - 5); c.fillText('✈', t.x + 12, t.y - 5); }
      if (ts.radars?.length) { c.font = '7px sans-serif'; c.fillStyle = ts.radars.some((r) => r.emitting) ? '#6effbe' : '#9ca3af'; c.fillText('◉', t.x + 12, t.y + 3); }
      const fc = s.weatherNext?.[t.id];
      if (fc) { c.font = '8px sans-serif'; c.fillStyle = fc === 'storm' ? '#ffd166' : '#e2e8f0'; c.strokeStyle = '#000'; c.lineWidth = 0.5; const g = fc === 'storm' ? '⛈' : '☁'; c.strokeText(g, t.x + 14, t.y + 10); c.fillText(g, t.x + 14, t.y + 10); }
      if (Object.values(ts.bunkers).some((n) => n > 0)) { c.font = '6px sans-serif'; c.fillStyle = '#cbd5e1'; c.fillText('▣', t.x - 10, t.y - 10); }
      c.restore();
    }
  }
}

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath(); c.roundRect(x, y, w, h, r);
}
