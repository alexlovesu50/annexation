// Canvas particle overlay for the battle board: explosions, tracers, dust, shockwaves.
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { noise } from './globe/ground';
import { PALE, SOOT } from './globe/vapour';

// The same ragged clouds as on the battlefield (globe/vapour.ts), painted once: three shapes, each at every heat from
// white-hot to black smoke, and once as pale smoke. A puff fades from one to the next as it cools.
const HEATS = [1.3, 1, 0.75, 0.5, 0], SIDE = 96;
let made: HTMLCanvasElement[][] | null = null;
function clouds() {
  if (made) return made;
  const n = noise(), cv = n.image as HTMLCanvasElement, S = cv.width, g = cv.getContext('2d')!.getImageData(0, 0, S, S).data; n.dispose();
  const at = (x: number, y: number) => (((Math.floor(y * S) % S) + S) % S * S + ((Math.floor(x * S) % S) + S) % S) * 4;
  const film = (v: number) => Math.round(255 * Math.pow(1 - Math.exp(-v * 1.5), 1 / 2.2)), step = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  return made = [...HEATS, -1].map((heat) => [0.13, 0.47, 0.81].map((seed) => {
    const o = document.createElement('canvas'); o.width = o.height = SIDE;
    const c = o.getContext('2d')!, img = c.createImageData(SIDE, SIDE), tint = heat < 0 ? PALE : SOOT;
    for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) {
      const x = (i + 0.5) / SIDE * 2 - 1, y = 1 - (j + 0.5) / SIDE * 2, r = Math.hypot(x, y), k = (j * SIDE + i) * 4; if (r >= 1) continue;
      const a = at(x * 0.17 + seed * 7.31, y * 0.17 + seed * 3.17), b = at((x * 0.17 + seed * 7.31) * 3.1, (y * 0.17 + seed * 3.17) * 3.1);
      const h = (g[a + 2] * 0.68 + g[b + 2] * 0.32) / 255, nx = x * 0.95 - (g[a] / 255 - 0.5) * 1.5 - (g[b] / 255 - 0.5) * 0.9, ny = y * 0.95 - (g[a + 1] / 255 - 0.5) * 1.5 - (g[b + 1] / 255 - 0.5) * 0.9, nz = Math.sqrt(1 - r * r) + 0.22;
      const lit = Math.pow(0.5 + 0.5 * (-nx * 0.45 + ny * 0.7 + nz * 0.55) / Math.hypot(nx, ny, nz), 1.6), t = Math.max(0, heat) * (0.35 + 1.05 * h) * (0.62 + 0.6 * (1 - r)), u = t * t, hot = step(0.12, 0.45, t) * 1.5, seen = (0.55 + 0.75 * h) * (0.35 + 0.9 * lit) * (1 - Math.min(1, t * 0.8));
      img.data[k] = film(2.6 * u * hot + tint[0] * seen); img.data[k + 1] = film(1.05 * u * t * hot + tint[1] * seen); img.data[k + 2] = film(0.42 * u * u * t * hot + tint[2] * seen);
      img.data[k + 3] = 255 * step(0, 0.65, (1 - r) * 1.35 + (h - 0.56) * 2.3 - 0.06) * step(1, 0.72, r);
    }
    c.putImageData(img, 0, 0); return o;
  }));
}

interface P { x: number; y: number; vx: number; vy: number; life: number; max: number; r0: number; r1: number; kind: 'fire' | 'dust' | 'spark' | 'ring' | 'flash' | 'tracer'; color: string; turn?: number; spin?: number; shape?: number; heat?: number; x2?: number; y2?: number }
export interface FxHandle {
  explode(x: number, y: number, k?: number): void;
  tracer(x1: number, y1: number, x2: number, y2: number): void;
  dust(x: number, y: number): void;
  ring(x: number, y: number, r: number, color?: string): void;
}

export const BattleFxCanvas = forwardRef<FxHandle>(function BattleFxCanvas(_, ref) {
  const cv = useRef<HTMLCanvasElement>(null);
  const ps = useRef<P[]>([]);
  useImperativeHandle(ref, () => ({
    explode(x, y, k = 1) {
      const add = (p: P) => ps.current.push(p);
      const cloud = () => ({ turn: Math.random() * 6.28, spin: Math.random() - 0.5, shape: Math.floor(Math.random() * 3) });
      add({ x, y, vx: 0, vy: 0, life: 0, max: 0.22, r0: 20 * k, r1: 62 * k, kind: 'flash', color: '#fff0cf' });
      for (let i = 0; i < 14; i++) {
        const a = Math.random() * Math.PI * 2, v = (60 + Math.random() * 220) * k;
        add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 0.9 + Math.random() * 0.7, r0: 10 * k, r1: (22 + Math.random() * 12) * k, kind: 'fire', color: '', heat: 1.15 + Math.random() * 0.35, ...cloud() });
      }
      for (let i = 0; i < 18; i++) {
        const a = Math.random() * Math.PI * 2, v = (200 + Math.random() * 350) * k;
        add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 0.3 + Math.random() * 0.4, r0: 2, r1: 1, kind: 'spark', color: '#fff2b0' });
      }
      for (let i = 0; i < 9; i++) {
        const a = Math.random() * Math.PI * 2, v = (15 + Math.random() * 40) * k;
        add({ x: x + Math.cos(a) * 8, y: y + Math.sin(a) * 8, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 45 * k, life: -0.1 - Math.random() * 0.4, max: 1.6 + Math.random(), r0: 12 * k, r1: (30 + Math.random() * 18) * k, kind: 'fire', color: '', heat: 0.4, ...cloud() });
      }
    },
    tracer(x1, y1, x2, y2) {
      ps.current.push({ x: x1, y: y1, x2, y2, vx: 0, vy: 0, life: 0, max: 0.35, r0: 3, r1: 1, kind: 'tracer', color: '#ffe9a8' });
      ps.current.push({ x: x1, y: y1, vx: 0, vy: 0, life: 0, max: 0.18, r0: 6, r1: 26, kind: 'flash', color: '#fff0c0' });
    },
    dust(x, y) {
      for (let i = 0; i < 8; i++) {
        const a = Math.random() * Math.PI * 2, v = 20 + Math.random() * 40;
        ps.current.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.5, life: 0, max: 0.7 + Math.random() * 0.4, r0: 5, r1: 18, kind: 'dust', color: '', turn: a, spin: 0.4, shape: i % 3 });
      }
    },
    ring(x, y, r, color = 'rgba(255,90,60,') {
      ps.current.push({ x, y, vx: 0, vy: 0, life: 0, max: 0.8, r0: 4, r1: r, kind: 'ring', color });
    },
  }), []);

  useEffect(() => {
    let raf = 0, last = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const el = cv.current;
      if (!el) return;
      const dpr = window.devicePixelRatio || 1;
      const w = el.clientWidth, h = el.clientHeight;
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(h * dpr); }
      const c = el.getContext('2d')!;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, w, h);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const arr = ps.current;
      for (let i = arr.length - 1; i >= 0; i--) {
        const p = arr[i];
        p.life += dt;
        if (p.life < 0) continue;
        const f = p.life / p.max;
        if (f >= 1) { arr.splice(i, 1); continue; }
        p.x += p.vx * dt; p.y += p.vy * dt;
        const drag = p.kind === 'dust' ? 0.96 : 0.9;
        p.vx *= Math.pow(drag, dt * 60); p.vy *= Math.pow(drag, dt * 60);
        const r = p.r0 + (p.r1 - p.r0) * (1 - Math.pow(1 - f, 2));
        if (p.kind === 'fire' || p.kind === 'dust') {
          const all = clouds(), show = Math.min(1, p.life / 0.05) * (f < 0.45 ? 1 : 1 - (f - 0.45) / 0.55) * (p.kind === 'dust' ? 0.4 : 0.92);
          c.globalCompositeOperation = 'source-over'; c.save(); c.translate(p.x, p.y); c.rotate((p.turn ?? 0) + (p.spin ?? 0) * p.life);
          const lay = (row: number, a: number) => { if (a > 0.01) { c.globalAlpha = a; c.drawImage(all[row][p.shape ?? 0], -r * 1.2, -r * 1.2, r * 2.4, r * 2.4); } };
          if (p.kind === 'dust') lay(HEATS.length, show);
          else {
            const heat = (p.heat ?? 0) * Math.exp(-2 * p.life); let i = 0; while (i < HEATS.length - 2 && heat < HEATS[i + 1]) i++;
            const w = Math.max(0, Math.min(1, (heat - HEATS[i + 1]) / (HEATS[i] - HEATS[i + 1]))); lay(i + 1, show); lay(i, show * w);
          }
          c.restore();
        } else if (p.kind === 'flash') {
          c.globalCompositeOperation = 'lighter';
          const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
          g.addColorStop(0, p.color); g.addColorStop(1, 'rgba(255,80,0,0)');
          c.globalAlpha = 1 - f; c.fillStyle = g;
          c.beginPath(); c.arc(p.x, p.y, r, 0, Math.PI * 2); c.fill();
        } else if (p.kind === 'spark') {
          c.globalCompositeOperation = 'lighter'; c.globalAlpha = 1 - f;
          c.strokeStyle = p.color; c.lineWidth = 1.6;
          c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); c.stroke();
        } else if (p.kind === 'ring') {
          c.globalCompositeOperation = 'lighter'; c.globalAlpha = 1;
          c.strokeStyle = p.color + (1 - f) * 0.9 + ')'; c.lineWidth = 4 * (1 - f) + 1;
          c.beginPath(); c.arc(p.x, p.y, r, 0, Math.PI * 2); c.stroke();
        } else if (p.kind === 'tracer') {
          c.globalCompositeOperation = 'lighter'; c.globalAlpha = 1 - f;
          const t = Math.min(1, f * 2.2);
          const hx = p.x + (p.x2! - p.x) * t, hy = p.y + (p.y2! - p.y) * t;
          const tx = p.x + (p.x2! - p.x) * Math.max(0, t - 0.35), ty = p.y + (p.y2! - p.y) * Math.max(0, t - 0.35);
          const g = c.createLinearGradient(tx, ty, hx, hy);
          g.addColorStop(0, 'rgba(255,200,80,0)'); g.addColorStop(1, p.color);
          c.strokeStyle = g; c.lineWidth = 3; c.lineCap = 'round';
          c.beginPath(); c.moveTo(tx, ty); c.lineTo(hx, hy); c.stroke();
        }
      }
      c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return <canvas ref={cv} className="bfx" />;
});
