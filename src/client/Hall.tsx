/** The end of a speech, seen from the back of the hall: the leader small in the light, the rows dark in front of us, and as
 *  many people on their feet as the speech deserved. */
import { useEffect, useRef } from 'react';

const W = 640, H = 400, FLOOR = 212;   // the drawing's own units; FLOOR: the foot of the stage
const ROWS = 6, UP = 50;   // UP: how much higher a head is when its owner stands
interface Guest { x: number; y: number; k: number; row: number; at: number; beat: number; ph: number; look: number; cloth: number; skin: string; high: boolean }
const rnd = (seed: number) => { let a = seed; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; };
const rowY = (row: number) => FLOOR + 27 + 152 * (row / (ROWS - 1)) ** 1.3, rowK = (row: number) => 0.44 + 0.72 * (row / (ROWS - 1)) ** 1.25;
const CLOTH = [[34, 39, 54], [48, 42, 46], [29, 36, 44], [54, 47, 40], [40, 34, 48]], SKIN = ['224,178,142', '196,146,108', '148,102, 72', '104,70,50', '232,190,156'];

/** Everyone in the hall, the nearest row last. `share` of them rise, the first ones quickly and the rest after them. */
function crowd(share: number, seed: number): Guest[] {
  const r = rnd(seed), out: Guest[] = [];
  for (let row = 0; row < ROWS; row++) {
    const k = rowK(row), gap = 52 * k, n = Math.ceil(W / gap) + 1;
    for (let i = 0; i <= n; i++) if (r() < 0.95) out.push({ x: W / 2 + (i - n / 2 + (row % 2) / 2) * gap + (r() - 0.5) * 7 * k, y: rowY(row) + (r() - 0.5) * 7 * k, k: k * (0.94 + r() * 0.12), row, at: 0, beat: 3.4 + r() * 1.6, ph: r() * 6.28, look: Math.floor(r() * 4), cloth: Math.floor(r() * CLOTH.length), skin: SKIN[Math.floor(r() * SKIN.length)], high: r() < 0.22 });
  }
  const order = out.map((g) => ({ g, o: r() })).sort((a, b) => a.o - b.o), n = Math.round(out.length * share);
  order.forEach(({ g }, i) => { g.at = i < n ? 0.5 + (i / Math.max(1, n)) ** 1.2 * 3.4 : Infinity; });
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
  lit(back, cloth, 1.7); lit(head, [[38, 29, 24], [60, 44, 32], [26, 22, 22], [70, 65, 62]][look], 1.5);
  return cv;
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
  if (arms) draw();
  c.drawImage(art, -SW / 2, -OY, SW, SH);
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

function stage(c: CanvasRenderingContext2D, color: string, world: boolean) {
  const wall = c.createLinearGradient(0, 0, 0, FLOOR); wall.addColorStop(0, '#070a12'); wall.addColorStop(0.45, '#141b2b'); wall.addColorStop(1, '#2a2f3f');
  c.fillStyle = wall; c.fillRect(0, 0, W, H);
  const L = 168, R = W - L, T = 46;
  if (world) {   // panelled wall and the seal of the Assembly
    const g = c.createLinearGradient(L, 0, R, 0); g.addColorStop(0, '#3b2d1f'); g.addColorStop(0.5, '#8a6b45'); g.addColorStop(1, '#3b2d1f'); c.fillStyle = g; c.fillRect(L, T, R - L, FLOOR - T);
    c.fillStyle = 'rgba(0,0,0,.24)'; for (let x = L; x < R; x += 19) c.fillRect(x, T, 1.4, FLOOR - T);
    c.strokeStyle = 'rgba(240,214,150,.85)'; c.lineWidth = 1.5; for (const rx of [31, 13]) { c.beginPath(); c.ellipse(W / 2, 92, rx, 31, 0, 0, 6.3); c.stroke(); }
    for (const dy of [-15, 0, 15]) { const w = Math.sqrt(31 ** 2 - dy ** 2); c.beginPath(); c.moveTo(W / 2 - w, 92 + dy); c.lineTo(W / 2 + w, 92 + dy); c.stroke(); }
  } else {   // curtains in the nation's colour
    c.fillStyle = color; c.fillRect(L, T, R - L, FLOOR - T); c.fillStyle = 'rgba(8,10,18,.42)'; c.fillRect(L, T, R - L, FLOOR - T);
    for (let x = L; x < R; x += 16) { const g = c.createLinearGradient(x, 0, x + 16, 0); g.addColorStop(0, 'rgba(0,0,0,.42)'); g.addColorStop(0.45, 'rgba(255,255,255,.13)'); g.addColorStop(1, 'rgba(0,0,0,.42)'); c.fillStyle = g; c.fillRect(x, T, 16, FLOOR - T); }
  }
  // the light of the hall falls on the middle of the stage
  const spot = c.createRadialGradient(W / 2, 150, 8, W / 2, 150, 200); spot.addColorStop(0, 'rgba(255,232,190,.62)'); spot.addColorStop(0.5, 'rgba(255,220,170,.16)'); spot.addColorStop(1, 'rgba(255,220,170,0)'); c.fillStyle = spot; c.fillRect(0, 0, W, H);
  const floor = c.createLinearGradient(0, FLOOR - 16, 0, FLOOR + 6); floor.addColorStop(0, '#8b6a45'); floor.addColorStop(1, '#2c2017'); c.fillStyle = floor; c.fillRect(L - 10, FLOOR - 16, R - L + 20, 22);
  // the frame of the stage
  c.fillStyle = '#0a0d15'; c.fillRect(0, 0, L - 10, FLOOR + 6); c.fillRect(R + 10, 0, L, FLOOR + 6); c.fillRect(0, 0, W, T - 8);
  c.fillStyle = 'rgba(217,180,91,.5)'; c.fillRect(L - 11, T - 9, R - L + 22, 1.6); c.fillRect(L - 11, T - 9, 1.6, FLOOR - T); c.fillRect(R + 9.4, T - 9, 1.6, FLOOR - T);
}
function leader(c: CanvasRenderingContext2D, t: number, share: number) {
  const x = W / 2, y = FLOOR - 48, bow = share > 0.2 ? ease((t - 2.6) / 0.6) * (1 - ease((t - 4) / 0.8)) : 0;
  c.save(); c.translate(x, y + 26); c.rotate(0); c.scale(1, 1 - bow * 0.13); c.translate(0, -26);
  c.fillStyle = '#1a1f2c'; c.beginPath(); c.moveTo(-13, 36); c.bezierCurveTo(-14, 14, -12, 8, -4, 5); c.lineTo(4, 5); c.bezierCurveTo(12, 8, 14, 14, 13, 36); c.fill();
  c.fillStyle = '#f3efe6'; c.beginPath(); c.moveTo(-3.4, 5); c.lineTo(3.4, 5); c.lineTo(0, 17); c.fill();
  c.fillStyle = '#c99c78'; c.fillRect(-2, 1, 4, 5); c.beginPath(); c.ellipse(0, -4 + bow * 2, 5, 6.3, 0, 0, 6.3); c.fill();
  c.fillStyle = '#2a211c'; c.beginPath(); c.ellipse(0, -6.4 + bow * 2, 5.4, 5, 0, Math.PI, 6.29); c.fill(); c.restore();
  c.fillStyle = '#6d4d2f'; c.beginPath(); c.moveTo(x - 17, y + 21); c.lineTo(x + 17, y + 21); c.lineTo(x + 14, FLOOR - 4); c.lineTo(x - 14, FLOOR - 4); c.fill();
  c.fillStyle = '#a97f52'; c.fillRect(x - 19, y + 19, 38, 3.4);
  c.strokeStyle = '#0c0f16'; c.lineWidth = 1; for (const d of [-1, 1]) { c.beginPath(); c.moveTo(x + d * 5, y + 19); c.lineTo(x + d * 3, y + 12); c.stroke(); }
}

export function Hall({ share, color, world, seed }: { share: number; color: string; world: boolean; seed: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current, c = cv?.getContext('2d');
    if (!cv || !c) return;
    const wide = Math.min(960, Math.round(cv.clientWidth * Math.min(2, devicePixelRatio || 1))) || W;
    cv.width = wide; cv.height = Math.round(wide * H / W);
    const bg = document.createElement('canvas'); bg.width = cv.width; bg.height = cv.height;
    const b = bg.getContext('2d')!; b.scale(cv.width / W, cv.width / W); stage(b, color, world);
    const all = crowd(share, seed), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, end = 5.5 + share * 9;
    const px = cv.width / W, looks = new Map<string, HTMLCanvasElement>(), rows = Array.from({ length: ROWS }, (_, row) => {
      const l = document.createElement('canvas'); const top = rowY(row), tall = 90 * rowK(row); l.width = cv.width; l.height = Math.ceil(tall * px);
      const g = l.getContext('2d')!; g.scale(px, px); g.translate(0, -top); chairs(g, row); return { l, top, tall };
    });
    const art = (g: Guest) => { const id = `${g.look}.${g.cloth}.${g.row}`; let a = looks.get(id); if (!a) looks.set(id, a = figure(g.look, CLOTH[g.cloth], g.row, px * rowK(g.row) * 1.1)); return a; };
    const draw = (t: number) => {
      c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(bg, 0, 0);
      c.setTransform(cv.width / W, 0, 0, cv.width / W, 0, 0);
      leader(c, t, share);
      const still = calm ? 0.5 : ease(t / 0.4) * (1 - ease((t - end) / 2));
      for (let row = 0, i = 0; row < ROWS; row++) {
        for (; i < all.length && all[i].row === row; i++) person(c, all[i], art(all[i]), t, still);
        c.drawImage(rows[row].l, 0, rows[row].top, W, rows[row].tall);
        if (row === 1) { const haze = c.createLinearGradient(0, FLOOR - 30, 0, FLOOR + 90); haze.addColorStop(0, 'rgba(255,214,160,.0)'); haze.addColorStop(0.35, 'rgba(255,206,150,.13)'); haze.addColorStop(1, 'rgba(255,206,150,0)'); c.fillStyle = haze; c.fillRect(0, FLOOR - 30, W, 120); }
      }
      const fade = c.createLinearGradient(0, H - 90, 0, H); fade.addColorStop(0, 'rgba(4,6,12,0)'); fade.addColorStop(1, 'rgba(4,6,12,.6)'); c.fillStyle = fade; c.fillRect(0, H - 90, W, 90);
    };
    if (calm) { draw(9); return; }
    const from = performance.now(); let id = 0, was = 0;
    const tick = (now: number) => {
      const t = (now - from) / 1000;
      if (now - was > 38) { was = now; draw(Math.max(0, t)); }
      if (t < end + 2.2) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [share, color, world, seed]);
  return <canvas ref={ref} className="pd-hall" aria-hidden />;
}
