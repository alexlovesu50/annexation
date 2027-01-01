/** The hall as a drawing, for devices on which the one in the round (hall/scene.ts) cannot be shown. Seen over the heads of a full house (docs/design/speech-hall-prompt.md): before it the
 *  lectern waits in the light; after it the leader thanks the hall, and as many people rise as the speech deserved. */
import { useEffect, useRef } from 'react';

const W = 640, H = 400, FLOOR = 212;   // the drawing's own units; FLOOR: the foot of the stage
const ROWS = 6, UP = 50;   // UP: how much higher a head is when its owner stands
interface Guest { x: number; y: number; k: number; row: number; at: number; beat: number; ph: number; look: number; cloth: number; skin: string; high: boolean; phone: boolean }
const rnd = (seed: number) => { let a = seed; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; };
const rowY = (row: number) => FLOOR + 27 + 152 * (row / (ROWS - 1)) ** 1.3, rowK = (row: number) => 0.44 + 0.72 * (row / (ROWS - 1)) ** 1.25;
const CLOTH = [[34, 39, 54], [48, 42, 46], [29, 36, 44], [54, 47, 40], [40, 34, 48]], SKIN = ['224,178,142', '196,146,108', '148,102, 72', '104,70,50', '232,190,156'];

/** Everyone in the hall, the nearest row last. `share` of them rise, the first ones quickly and the rest after them. */
function crowd(share: number, seed: number): Guest[] {
  const r = rnd(seed), out: Guest[] = [];
  for (let row = 0; row < ROWS; row++) {
    const k = rowK(row), gap = 52 * k, n = Math.ceil(W / gap) + 1;
    for (let i = 0; i <= n; i++) if (r() < 0.95) out.push({ x: W / 2 + (i - n / 2 + (row % 2) / 2) * gap + (r() - 0.5) * 7 * k, y: rowY(row) + (r() - 0.5) * 7 * k, k: k * (0.94 + r() * 0.12), row, at: 0, beat: 3.4 + r() * 1.6, ph: r() * 6.28, look: [0, 0, 0, 1, 1, 2, 4, 4, 3][Math.floor(r() * 9)], cloth: Math.floor(r() * CLOTH.length), skin: SKIN[Math.floor(r() * SKIN.length)], high: r() < 0.22, phone: false });
  }
  const order = out.map((g) => ({ g, o: r() })).sort((a, b) => a.o - b.o), n = Math.round(out.length * share);
  order.forEach(({ g }, i) => { g.at = i < n ? 0.4 + (i / Math.max(1, n)) ** 1.2 * 1.9 + g.row * 0.26 : Infinity; g.phone = i >= n * 0.9 && i % 2 === 0 && g.row < 4; });
  return out;
}
const ease = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
const shade = (c: number[], f: number) => `rgb(${c.map((v) => Math.round(v * f)).join()})`;

/** Head and back seen from behind, lit from the stage: the light runs along the top of the hair and the shoulders only. */
const SW = 64, SH = 128, OY = 26;   // a figure's own box: the middle of the head is at (SW / 2, OY)
function figure(look: number, cloth: number[], row: number, px: number): HTMLCanvasElement {
  const cv = document.createElement('canvas'); cv.width = Math.ceil(SW * px); cv.height = Math.ceil(SH * px);
  const c = cv.getContext('2d')!, near = row / (ROWS - 1); c.scale(px, px); c.translate(SW / 2, OY);
  const back = new Path2D('M-23 104C-24 58 -24 34 -20 27C-16 21 -8 20 -5.500 15L5.500 15C8 20 16 21 20 27C24 34 24 58 23 104Z'), head = new Path2D();
  if (look === 1) { head.addPath(new Path2D('M0 -13.500C9 -13.500 12.500 -7 12.500 0C12.500 9 14 17 11.500 24C5 27.500 -5 27.500 -11.500 24C-14 17 -12.500 9 -12.500 0C-12.500 -7 -9 -13.500 0 -13.500Z')); }
  else { head.ellipse(0, 0, look === 3 ? 11.2 : 10.4, 13, 0, 0, 6.3); head.addPath(new Path2D('M-5 8H5V19H-5Z')); if (look === 0) { head.ellipse(-10.6, 2, 2, 3.4, 0, 0, 6.3); head.ellipse(10.6, 2, 2, 3.4, 0, 0, 6.3); } if (look === 2) head.ellipse(0, -12, 5.4, 4.8, 0, 0, 6.3); }
  const lit = (p: Path2D, base: number[], drop: number) => {
    // the figure in light, and over it the same figure in shadow a little lower: what is left is the lit edge
    const layer = document.createElement('canvas'); layer.width = cv.width; layer.height = cv.height;
    const l = layer.getContext('2d')!; l.scale(px, px); l.translate(SW / 2, OY);
    l.fillStyle = shade([255, 208, 150], 0.8 - near * 0.3); l.fill(p);
    l.globalCompositeOperation = 'source-atop'; l.filter = `blur(${(0.45 * px).toFixed(2)}px)`; l.translate(0, drop); l.scale(1.035, 1);
    const g = l.createLinearGradient(0, -14, 0, 80); g.addColorStop(0, shade(base, 1.25 - near * 0.5)); g.addColorStop(1, shade(base, 0.42 - near * 0.2)); l.fillStyle = g; l.fill(p);
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(layer, 0, 0); c.restore();
  };
  lit(back, cloth, 1.7); lit(head, [[38, 29, 24], [60, 44, 32], [26, 22, 22], [58, 53, 51], [24, 21, 22]][look], 1.5);
  const soft = near > 0.7 ? (near - 0.55) * 3.4 * px : 0; if (soft < 0.4) return cv;   // the nearest rows lie out of focus
  const out = document.createElement('canvas'); out.width = cv.width; out.height = cv.height; const o = out.getContext('2d')!; o.filter = `blur(${soft.toFixed(1)}px)`; o.drawImage(cv, 0, 0); return out;
}

function person(c: CanvasRenderingContext2D, g: Guest, art: HTMLCanvasElement, t: number, still: number) {
  const rise = ease((t - g.at) / 0.8), stand = rise > 0.5, near = g.row / (ROWS - 1);
  const clap = 0.5 + 0.5 * Math.sin(t * g.beat * 6.28 + g.ph);
  c.save(); c.translate(g.x + Math.sin(t * 0.9 + g.ph) * 0.8 * g.k, g.y - (18 + rise * UP) * g.k); c.scale(g.k, g.k);
  const arms = still > 0.05 && (stand || g.ph > 2.2), over = stand && g.high, gap = 1.5 + clap * 8 * still;
  const draw = () => {
    c.lineCap = 'round'; c.lineJoin = 'round';
    for (const d of [-1, 1]) {
      const reach = (dy: number) => { c.beginPath(); c.moveTo(d * 18, 32 + dy); if (over) { c.quadraticCurveTo(d * 27, 14 + dy, d * 21, -5 + dy); c.lineTo(d * (gap + 1.5), -23 + dy); } else { c.quadraticCurveTo(d * 28, 44 + dy, d * 28, 36 + dy); c.lineTo(d * (17 + gap * 0.6), 17 + dy); } };
      reach(-1); c.lineWidth = 8; c.strokeStyle = `rgba(255,214,160,${0.5 - near * 0.2})`; c.stroke(); reach(0.4); c.lineWidth = 7.6; c.strokeStyle = shade(CLOTH[g.cloth], 0.95 - near * 0.45); c.stroke();
      if (over) { c.beginPath(); c.ellipse(d * (gap + 0.6), -28, 3, 5.4, d * 0.2, 0, 6.3); c.fillStyle = `rgb(${g.skin})`; c.globalAlpha = 0.85 - near * 0.25; c.fill(); c.globalAlpha = 1; }
    }
  };
  if (arms && !(g.phone && stand)) draw();
  c.drawImage(art, -SW / 2, -OY, SW, SH);
  if (g.phone && stand) {   // one of those who must have it on their phone
    const k = ease((t - g.at - 1) / 0.7), y = 14 - 44 * k; c.lineCap = 'round'; c.lineWidth = 7.6; c.strokeStyle = shade(CLOTH[g.cloth], 0.95 - near * 0.45);
    for (const d of [-1, 1]) { c.beginPath(); c.moveTo(d * 18, 31); c.quadraticCurveTo(d * 25, 16, d * 8, y + 4); c.stroke(); }
    c.fillStyle = '#0c0f16'; c.beginPath(); c.roundRect(-10, y - 7, 20, 12, 2); c.fill(); c.fillStyle = '#3a2c2c'; c.fillRect(-8.8, y - 5.9, 17.6, 9.8); c.fillStyle = 'rgba(255,206,146,.75)'; c.fillRect(-8.8, y + 1.3, 17.6, 2.6); c.fillRect(-1.6, y - 2.5, 3.2, 4);
  }
  c.restore();
}
/** The backs of the chairs of one row: they hide whoever sits, up to the shoulders. */
function chairs(c: CanvasRenderingContext2D, row: number) {
  const k = rowK(row), gap = 52 * k, y = rowY(row), n = Math.ceil(W / gap) + 1, near = row / (ROWS - 1);
  for (let i = 0; i <= n; i++) {
    const x = W / 2 + (i - n / 2 + (row % 2) / 2) * gap, w = gap * 0.9, top = y + 9 * k;
    const g = c.createLinearGradient(0, top, 0, top + 44 * k); g.addColorStop(0, shade([112, 40, 40], 0.95 - near * 0.35)); g.addColorStop(0.12, shade([74, 26, 30], 0.95 - near * 0.4)); g.addColorStop(1, shade([26, 10, 14], 0.9));
    c.fillStyle = g; c.beginPath(); c.roundRect(x - w / 2, top, w, 78 * k, [9 * k, 9 * k, 0, 0]); c.fill();
  }
}

/** The place itself: ceiling, side walls with their balconies, the stage and its banners. Drawn once. */
const L = 150, R = W - L, T = 62;
function stage(c: CanvasRenderingContext2D, color: string, world: boolean, seed: number) {
  const r = rnd(seed + 9), grad = (x0: number, y0: number, x1: number, y1: number, ...s: [number, string][]) => { const g = c.createLinearGradient(x0, y0, x1, y1); s.forEach(([k, v]) => g.addColorStop(k, v)); return g; };
  const poly = (fill: string | CanvasGradient, ...p: number[]) => { c.fillStyle = fill; c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); c.fill(); };
  c.fillStyle = '#05070d'; c.fillRect(-60, -60, W + 120, H + 120);
  // `q`: how deep into the hall, 0 beside us, 1 at the stage; `d`: left or right. Height by the wall, 0 floor, 1 ceiling.
  const wx = (q: number, d: number) => W / 2 + d * (W / 2 + 70 - (W / 2 + 70 - (R - W / 2)) * q), wy = (q: number, v: number) => { const top = -70 + (T + 70) * q, low = H + 80 - (H + 80 - FLOOR) * q; return low + (top - low) * v; };
  // the ceiling: beams from wall to wall and sunk fields between them, with lamps
  poly(grad(0, 0, 0, T, [0, '#070a13'], [1, '#232a3d']), -70, -70, W + 70, -70, R, T, L, T);
  for (let i = 0; i < 6; i++) {
    const a = 0.18 + i * 0.145, b = a + 0.085, n = 7;
    for (let k = 0; k < n; k++) { const at = (q: number, u: number) => [wx(q, -1) + (wx(q, 1) - wx(q, -1)) * u, wy(q, 1)], u0 = (k + 0.1) / n, u1 = (k + 0.9) / n; poly(`rgba(3,5,10,${0.62 - i * 0.06})`, ...at(a, u0), ...at(a, u1), ...at(b, u1), ...at(b, u0));
      if (k % 2 === 1) { const [x, y] = at((a + b) / 2, (k + 0.5) / n), g = c.createRadialGradient(x, y, 0, x, y, 9 - i); g.addColorStop(0, 'rgba(255,224,170,.8)'); g.addColorStop(0.25, 'rgba(255,206,140,.3)'); g.addColorStop(1, 'rgba(255,206,140,0)'); c.fillStyle = g; c.fillRect(x - 10, y - 10, 20, 20); } }
  }
  for (const d of [-1, 1]) {
    const w = (q: number, v: number) => [wx(q, d), wy(q, v)];
    poly(grad(wx(0, d), 0, wx(1, d), 0, [0, '#05070d'], [0.5, '#121827'], [1, '#3a3038']), ...w(0, 0), ...w(0, 1), ...w(1, 1), ...w(1, 0));
    // high windows: the cool light of the evening
    for (let i = 0; i < 4; i++) { const a = 0.34 + i * 0.16, b = a + 0.075; poly(grad(0, wy(a, 0.96), 0, wy(a, 0.78), [0, 'rgba(120,160,225,.5)'], [1, 'rgba(70,105,170,.1)']), ...w(a, 0.78), ...w(a, 0.95), ...w(b, 0.95), ...w(b, 0.78)); }
    for (let i = 0; i < 5; i++) { const a = 0.26 + i * 0.16, b = a + 0.02; poly('rgba(226,196,150,.13)', ...w(a, 0), ...w(a, 1), ...w(b, 1), ...w(b, 0)); }
    // two balconies: people in them, a front with a brass rail, and small lamps under it
    for (const v of [0.4, 0.62]) {
      for (let i = 0; i < 34; i++) { const q = 0.2 + (i / 34) * 0.78, s = 11 * (1 - q) + 2.3, [x, y] = w(q, v + 0.055); c.fillStyle = shade([92, 76, 70], 0.28 + q * 0.5); c.beginPath(); c.ellipse(x - d * s * 0.6, y - s * (0.2 + r() * 0.5), s * 0.5, s * 0.62, 0, 0, 6.3); c.fill(); c.beginPath(); c.ellipse(x - d * s * 0.6, y + s * 0.9, s * 0.95, s * 0.8, 0, 0, 6.3); c.fill(); }
      poly(grad(wx(0.1, d), 0, wx(1, d), 0, [0, '#0a0c13'], [0.55, '#2b2429'], [1, '#76563c']), ...w(0.05, v - 0.045), ...w(0.05, v + 0.035), ...w(1, v + 0.035), ...w(1, v - 0.045));
      c.strokeStyle = grad(wx(0.1, d), 0, wx(1, d), 0, [0, 'rgba(217,180,91,.12)'], [1, 'rgba(255,220,140,.85)']); c.lineWidth = 1.4; c.beginPath(); c.moveTo(...(w(0.05, v + 0.037) as [number, number])); c.lineTo(...(w(1, v + 0.037) as [number, number])); c.stroke();
      for (let i = 0; i < 7; i++) { const q = 0.3 + i * 0.105, [x, y] = w(q, v - 0.01), s = 15 * (1 - q) + 5, g = c.createRadialGradient(x, y, 0, x, y, s); g.addColorStop(0, 'rgba(255,226,172,.9)'); g.addColorStop(0.16, 'rgba(255,200,126,.42)'); g.addColorStop(1, 'rgba(255,190,110,0)'); c.fillStyle = g; c.fillRect(x - s, y - s, s * 2, s * 2); }
    }
  }
  // the stage: a dark curtain in soft folds, or the panelled wall and seal of the Assembly
  if (world) {
    c.fillStyle = grad(L, 0, R, 0, [0, '#2e2218'], [0.5, '#8a6b45'], [1, '#2e2218']); c.fillRect(L, T, R - L, FLOOR - T);
    for (let x = L; x < R; x += 17) { c.fillStyle = 'rgba(0,0,0,.26)'; c.fillRect(x, T, 1.3, FLOOR - T); c.fillStyle = 'rgba(255,230,180,.08)'; c.fillRect(x + 1.3, T, 1, FLOOR - T); }
    c.strokeStyle = 'rgba(244,218,154,.9)'; c.lineWidth = 1.5; const y = 104; for (const rx of [27, 11]) { c.beginPath(); c.ellipse(W / 2, y, rx, 27, 0, 0, 6.3); c.stroke(); }
    for (const dy of [-13, 0, 13]) { const w = Math.sqrt(27 ** 2 - dy ** 2); c.beginPath(); c.moveTo(W / 2 - w, y + dy); c.lineTo(W / 2 + w, y + dy); c.stroke(); }
  } else {
    c.fillStyle = '#231a26'; c.fillRect(L, T, R - L, FLOOR - T);
    for (let x = L; x < R;) { const w = 7 + r() * 9; c.fillStyle = grad(x, 0, x + w, 0, [0, 'rgba(0,0,0,.55)'], [0.4, `rgba(255,214,190,${0.07 + r() * 0.07})`], [1, 'rgba(0,0,0,.5)']); c.fillRect(x, T, w + 0.5, FLOOR - T); x += w; }
  }
  // tall banners in the nation's colour, hanging in folds
  const hue = world ? '#3f6fb0' : color;
  for (const x of [L + 16, L + 62, R - 90, R - 44]) { const w = 28, y1 = FLOOR - 38;
    c.save(); c.beginPath(); c.moveTo(x, T - 2); c.lineTo(x + w, T - 2); c.lineTo(x + w, y1); c.lineTo(x + w / 2, y1 + 9); c.lineTo(x, y1); c.clip(); c.fillStyle = hue; c.fillRect(x, T - 2, w, FLOOR); c.fillStyle = grad(x, 0, x + w, 0, [0, 'rgba(0,0,0,.5)'], [0.22, 'rgba(255,255,255,.16)'], [0.42, 'rgba(0,0,0,.28)'], [0.66, 'rgba(255,255,255,.13)'], [1, 'rgba(0,0,0,.52)']); c.fillRect(x, T - 2, w, FLOOR); c.fillStyle = grad(0, T, 0, y1, [0, 'rgba(6,8,16,.55)'], [0.5, 'rgba(6,8,16,.12)'], [1, 'rgba(6,8,16,.3)']); c.fillRect(x, T - 2, w, FLOOR); c.restore();
    c.fillStyle = 'rgba(232,198,118,.9)'; c.fillRect(x - 1.5, T - 3, w + 3, 1.7); }
  // the boards, polished: the light and the lectern stand on their heads in them
  c.fillStyle = grad(0, FLOOR - 20, 0, FLOOR + 3, [0, '#6b4c31'], [0.5, '#a67a4c'], [1, '#54391f']); poly(c.fillStyle, L, FLOOR - 20, R, FLOOR - 20, R + 9, FLOOR + 3, L - 9, FLOOR + 3);
  const shine = c.createRadialGradient(W / 2, FLOOR - 8, 2, W / 2, FLOOR - 8, 88); shine.addColorStop(0, 'rgba(255,236,196,.75)'); shine.addColorStop(1, 'rgba(255,220,160,0)'); c.save(); c.beginPath(); c.rect(L, FLOOR - 20, R - L, 23); c.clip(); c.translate(0, (FLOOR - 8) * 0.72); c.scale(1, 0.28); c.fillStyle = shine; c.fillRect(L, FLOOR - 190, R - L, 380); c.restore();
  c.fillStyle = grad(0, FLOOR + 3, 0, FLOOR + 17, [0, '#3a2818'], [1, '#0c0907']); c.fillRect(L - 9, FLOOR + 3, R - L + 18, 15); c.fillStyle = 'rgba(255,214,140,.75)'; c.fillRect(L - 9, FLOOR + 2.4, R - L + 18, 1.1);
  // what the two lamps leave on the curtain behind
  const pool = c.createRadialGradient(W / 2, 152, 6, W / 2, 152, 118); pool.addColorStop(0, 'rgba(255,228,184,.5)'); pool.addColorStop(0.45, 'rgba(255,214,164,.15)'); pool.addColorStop(1, 'rgba(255,214,164,0)'); c.fillStyle = pool; c.fillRect(L, T, R - L, FLOOR - T);
  // the frame of the stage
  c.strokeStyle = grad(0, T, 0, FLOOR, [0, 'rgba(232,198,118,.75)'], [1, 'rgba(232,198,118,.35)']); c.lineWidth = 2.2; c.strokeRect(L, T - 4, R - L, FLOOR - T + 4);
}
/** The beams of the two lamps on the balconies, crossing on the leader; the dust in them is drawn over it as it drifts. */
const LAMPS: [number, number][] = [[92, 70], [W - 92, 70]];
function beams(px: number) {
  const cv = document.createElement('canvas'); cv.width = W * px; cv.height = FLOOR * px * 1.1; const c = cv.getContext('2d')!; c.scale(px, px); c.filter = `blur(${(5 * px).toFixed(1)}px)`;
  for (const [x, y] of LAMPS) { const g = c.createLinearGradient(x, y, W / 2, 180); g.addColorStop(0, 'rgba(255,226,176,.34)'); g.addColorStop(0.5, 'rgba(255,220,168,.14)'); g.addColorStop(1, 'rgba(255,220,168,.1)'); c.fillStyle = g; const d = Math.sign(W / 2 - x); c.beginPath(); c.moveTo(x, y - 3); c.lineTo(x, y + 4); c.lineTo(W / 2 - d * 10, FLOOR - 2); c.lineTo(W / 2 + d * 34, FLOOR - 6); c.lineTo(W / 2 + d * 22, 132); c.closePath(); c.fill(); }
  c.filter = 'none'; for (const [x, y] of LAMPS) { const g = c.createRadialGradient(x, y, 0, x, y, 17); g.addColorStop(0, 'rgba(255,248,230,1)'); g.addColorStop(0.18, 'rgba(255,230,180,.6)'); g.addColorStop(1, 'rgba(255,210,150,0)'); c.fillStyle = g; c.fillRect(x - 18, y - 18, 36, 36); }
  return cv;
}
function lectern(c: CanvasRenderingContext2D) {
  const x = W / 2, y = FLOOR - 33, g = c.createLinearGradient(x - 18, 0, x + 18, 0); g.addColorStop(0, '#2f1f13'); g.addColorStop(0.45, '#8a603a'); g.addColorStop(1, '#3a2616');
  c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(x, FLOOR - 5, 24, 3.4, 0, 0, 6.3); c.fill();
  c.fillStyle = g; c.beginPath(); c.moveTo(x - 17, y); c.lineTo(x + 17, y); c.lineTo(x + 14, FLOOR - 5); c.lineTo(x - 14, FLOOR - 5); c.fill();
  c.fillStyle = '#c29562'; c.beginPath(); c.moveTo(x - 20, y + 0.6); c.lineTo(x + 20, y + 0.6); c.lineTo(x + 17.5, y - 3.2); c.lineTo(x - 17.5, y - 3.2); c.fill(); c.fillStyle = '#fff7e6'; c.fillRect(x - 6, y - 3, 12, 1.5);
  c.strokeStyle = 'rgba(232,198,118,.9)'; c.lineWidth = 1; c.beginPath(); c.arc(x, y + 12, 5, 0, 6.3); c.stroke();
  c.strokeStyle = '#0b0e15'; c.lineWidth = 1.1; for (const d of [-1, 1]) { c.beginPath(); c.moveTo(x + d * 8, y - 2); c.quadraticCurveTo(x + d * 8.5, y - 9, x + d * 4.6, y - 11.5); c.stroke(); c.fillStyle = '#1a1f2a'; c.beginPath(); c.ellipse(x + d * 4.2, y - 12, 1.5, 2, d * 0.6, 0, 6.3); c.fill(); }
}
/** The leader thanks the hall: an open hand raised to it, laid on the chest, and a bow. To a silent hall only a nod. */
function leader(c: CanvasRenderingContext2D, t: number, share: number, tie: string, skin: string) {
  const warm = share > 0.2, up = warm ? ease((t - 0.5) / 0.6) * (1 - ease((t - 2.5) / 0.5)) : 0, chest = warm ? ease((t - 2.6) / 0.5) * (1 - ease((t - 5.4) / 0.7)) : 0, bow = ease((t - (warm ? 3.1 : 1)) / 0.7) * (1 - ease((t - (warm ? 4.5 : 1.8)) / 0.8)) * (warm ? 1 : 0.3);
  const x = W / 2, y = FLOOR - 66, turn = warm ? Math.sin(t * 0.8) * 1.3 * (1 - bow) : 0, coat = '#161b28';
  c.save(); c.translate(x, y + 36); c.scale(1.12, 1.12 * (1 - bow * 0.1)); c.translate(0, -36); c.lineCap = 'round'; c.lineJoin = 'round';
  const body = new Path2D('M-15 40C-16 22 -15.500 14 -12.500 11.500C-9.500 9.600 -5.500 9.300 -3.600 6.500L3.600 6.500C5.500 9.300 9.500 9.600 12.500 11.500C15.500 14 16 22 15 40Z');
  const arm = (d: number, ex: number, ey: number, hx: number, hy: number, palm: boolean) => { for (const [dx, w, col] of [[d * 0.5, 5.6, 'rgba(255,222,172,.75)'], [0, 5.2, coat]] as [number, number, string][]) { c.lineWidth = w; c.strokeStyle = col; c.beginPath(); c.moveTo(d * 12.3 + dx, 14.5); c.quadraticCurveTo(ex + dx, ey, hx + dx, hy); c.stroke(); } c.lineWidth = 1.6; c.strokeStyle = '#efe9dc'; c.beginPath(); c.moveTo(hx - 1.7, hy); c.lineTo(hx + 1.7, hy); c.stroke(); c.fillStyle = skin; c.beginPath(); c.ellipse(hx, hy + (palm ? -3.2 : 1.6), palm ? 2.2 : 2, palm ? 3.2 : 1.9, d * 0.12, 0, 6.3); c.fill(); };
  const mix = (a: number, b: number, k: number) => a + (b - a) * k, sway = Math.sin(t * 3.1) * 1.6 * up;
  arm(-1, -17.5, 24, -11, 32, false);
  // lit from both sides: a bright edge, and the coat in it
  c.save(); c.translate(-0.9, -0.3); c.fillStyle = 'rgba(255,224,176,.85)'; c.fill(body); c.translate(1.8, 0); c.fill(body); c.restore(); c.fillStyle = coat; c.fill(body);
  c.fillStyle = '#f5f1e8'; c.beginPath(); c.moveTo(-3.6, 7); c.lineTo(3.6, 7); c.lineTo(0, 21); c.fill(); c.fillStyle = tie; c.beginPath(); c.moveTo(-1.2, 8); c.lineTo(1.2, 8); c.lineTo(1.7, 17); c.lineTo(0, 20); c.lineTo(-1.7, 17); c.fill();
  c.strokeStyle = 'rgba(255,255,255,.14)'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(-4, 7.600); c.lineTo(-0.6, 21.500); c.moveTo(4, 7.600); c.lineTo(0.6, 21.500); c.stroke();
  const dy = bow * 4.5; c.save(); c.translate(turn, dy);
  c.fillStyle = skin; c.fillRect(-2.3, 2.5, 4.6, 5.5); c.fillStyle = 'rgba(40,16,6,.3)'; c.fillRect(-2.3, 2.5, 4.6, 5.5); c.fillStyle = skin; c.beginPath(); c.ellipse(0, -2.4, 5.1, 6.5, 0, 0, 6.3); c.fill(); c.beginPath(); c.ellipse(-5.1, -2, 1, 1.7, 0, 0, 6.3); c.ellipse(5.1, -2, 1, 1.7, 0, 0, 6.3); c.fill();
  const face = c.createLinearGradient(-5, 0, 5, 0); face.addColorStop(0, 'rgba(255,232,196,.5)'); face.addColorStop(0.5, 'rgba(90,50,30,.18)'); face.addColorStop(1, 'rgba(255,232,196,.5)'); c.fillStyle = face; c.beginPath(); c.ellipse(0, -2.4, 5.1, 6.5, 0, 0, 6.3); c.fill();
  c.fillStyle = '#2b211b'; c.beginPath(); c.moveTo(-5.5, -2.8 + bow * 2); c.bezierCurveTo(-6.5, -11.5, 6.5, -11.500, 5.5, -2.8 + bow * 2); c.bezierCurveTo(4.400, -6.4 + bow * 3, 1, -6.6 + bow * 3, -2, -6.2 + bow * 3); c.bezierCurveTo(-4, -5.8, -4.800, -4.500, -5.5, -2.8 + bow * 2); c.fill();
  c.strokeStyle = 'rgba(255,226,180,.55)'; c.lineWidth = 0.7; c.beginPath(); c.arc(0, -3.4, 6, 3.6, 5.8); c.stroke(); c.restore();
  const hand = Math.max(up, chest), hx = mix(mix(11, 22 + sway, up), 4.5, chest), hy = mix(mix(32, -9, up), 18.5, chest);
  arm(1, mix(17.5, mix(23, 19, chest), hand), mix(24, mix(12, 26, chest), hand), hx, hy, up > 0.45 && chest < 0.3);
  c.restore();
}

export function HallFlat({ share, color, world, seed, skin = '#d3a680', waiting = false }: { share: number; color: string; world: boolean; seed: number; /** the leader's own */ skin?: string; /** nobody at the lectern yet */ waiting?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current, c = cv?.getContext('2d');
    if (!cv || !c) return;
    const wide = Math.min(matchMedia('(pointer: coarse)').matches ? 1000 : 1500, Math.round(cv.clientWidth * Math.min(2, devicePixelRatio || 1))) || W;
    cv.width = wide; cv.height = Math.round(wide * H / W);
    const px = cv.width / W, IN = 1.1, bg = document.createElement('canvas'); bg.width = Math.round(cv.width * IN); bg.height = Math.round(cv.height * IN);   // a little larger: the camera goes in
    const b = bg.getContext('2d')!; b.scale(px * IN, px * IN); stage(b, color, world, seed); lectern(b);
    const light = beams(Math.min(1, px)), all = crowd(share, seed), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, end = 5.5 + share * 9, tie = world ? '#3f6fb0' : color, r = rnd(seed + 3);
    const looks = new Map<string, HTMLCanvasElement>(), rows = Array.from({ length: ROWS }, (_, row) => {
      const l = document.createElement('canvas'); const top = rowY(row), tall = 90 * rowK(row); l.width = Math.round((W + 80) * px); l.height = Math.ceil(tall * px);
      const g = l.getContext('2d')!; if (row > 3) g.filter = `blur(${((row - 3) * 0.9 * px).toFixed(1)}px)`; g.scale(px, px); g.translate(40, -top); chairs(g, row); return { l, top, tall };
    });
    const dust = Array.from({ length: 46 }, () => [r() * W, 60 + r() * 150, 0.35 + r() * 0.8, r() * 6.28, 2 + r() * 5]);
    const flashes = waiting || share < 0.3 ? [] : Array.from({ length: 4 + Math.round(share * 5) }, (_, i) => [0.9 + i * 0.75 + r() * 0.5, L + 30 + r() * (R - L - 60)]);   // the press at the foot of the stage
    const art = (g: Guest) => { const id = `${g.look}.${g.cloth}.${g.row}`; let a = looks.get(id); if (!a) looks.set(id, a = figure(g.look, CLOTH[g.cloth], g.row, px * rowK(g.row) * 1.1)); return a; };
    const haze = (y: number, a: number) => { const g = c.createLinearGradient(0, y - 34, 0, y + 62); g.addColorStop(0, 'rgba(255,206,150,0)'); g.addColorStop(0.4, `rgba(255,206,150,${a})`); g.addColorStop(1, 'rgba(255,206,150,0)'); c.fillStyle = g; c.fillRect(-40, y - 34, W + 80, 96); };
    const draw = (t: number) => {
      const go = calm ? 0 : 1 - Math.exp(-t / 7), AX = W / 2, AY = 168;   // one slow push in, locked on the lectern; what is near slides by faster
      const cam = (near: number) => { const s = 1 + go * (0.055 + near * 0.085); c.setTransform(px * s, 0, 0, px * s, px * AX * (1 - s), px * AY * (1 - s)); };
      cam(0); c.drawImage(bg, 0, 0, W, H);
      if (!waiting) { leader(c, t, share, tie, skin); c.save(); c.beginPath(); c.rect(AX - 30, FLOOR - 37, 60, 40); c.clip(); c.drawImage(bg, (AX - 21) * px * IN, (FLOOR - 36.6) * px * IN, 42 * px * IN, 34 * px * IN, AX - 21, FLOOR - 36.6, 42, 34); c.restore(); }
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = (waiting ? 0.75 : 0.92) + 0.06 * Math.sin(t * 1.3); c.drawImage(light, 0, 0, W, FLOOR * 1.1); c.globalAlpha = 1;
      for (const [x, y, s, ph, v] of dust) { const dx = (x + t * v + Math.sin(t * 0.5 + ph) * 6) % W, dy = y + Math.sin(t * 0.35 + ph) * 9, a = 0.5 * Math.max(0, 1 - Math.abs(dx - AX) / 190) * (0.55 + 0.45 * Math.sin(t * 1.1 + ph)); if (a < 0.03) continue; c.fillStyle = `rgba(255,232,190,${a.toFixed(3)})`; c.fillRect(dx, dy, s, s); }
      for (const [at, x] of flashes) { const k = 1 - (t - at) / 0.16; if (k <= 0 || k > 1) continue; const g = c.createRadialGradient(x, FLOOR + 12, 0, x, FLOOR + 12, 26); g.addColorStop(0, `rgba(235,243,255,${0.9 * k})`); g.addColorStop(0.2, `rgba(210,226,255,${0.35 * k})`); g.addColorStop(1, 'rgba(210,226,255,0)'); c.fillStyle = g; c.fillRect(x - 26, FLOOR - 14, 52, 52); }
      c.globalCompositeOperation = 'source-over';
      const still = waiting ? 0 : calm ? 0.5 : ease(t / 0.4) * (1 - ease((t - end) / 2));
      for (let row = 0, i = 0; row < ROWS; row++) {
        cam(row / (ROWS - 1));
        for (; i < all.length && all[i].row === row; i++) person(c, all[i], art(all[i]), t, still);
        c.drawImage(rows[row].l, -40, rows[row].top, W + 80, rows[row].tall);
        if (row < 4) haze(rowY(row), 0.12 - row * 0.022);
      }
      c.setTransform(px, 0, 0, px, 0, 0);
      const fade = c.createLinearGradient(0, H - 110, 0, H); fade.addColorStop(0, 'rgba(4,6,12,0)'); fade.addColorStop(1, 'rgba(4,6,12,.72)'); c.fillStyle = fade; c.fillRect(0, H - 110, W, 110);
      const edge = c.createRadialGradient(AX, 170, 150, AX, 170, 400); edge.addColorStop(0, 'rgba(3,5,12,0)'); edge.addColorStop(1, 'rgba(3,5,12,.66)'); c.fillStyle = edge; c.fillRect(0, 0, W, H);
    };
    if (calm) { draw(waiting ? 0 : 9); return; }
    const from = performance.now(), slow = waiting ? 78 : 30; let id = 0, was = 0;
    const tick = (now: number) => {
      const t = (now - from) / 1000;
      if (now - was > slow) { was = now; draw(Math.max(0, t)); }
      if (waiting || t < end + 2.2) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [share, color, world, seed, skin, waiting]);
  return <canvas ref={ref} className="pd-hall" aria-hidden />;
}
