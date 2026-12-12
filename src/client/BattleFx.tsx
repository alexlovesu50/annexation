// Canvas particle overlay for the battle board: explosions, tracers, dust, shockwaves.
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

interface P { x: number; y: number; vx: number; vy: number; life: number; max: number; r0: number; r1: number; kind: 'fire' | 'smoke' | 'spark' | 'ring' | 'flash' | 'tracer'; color: string; x2?: number; y2?: number }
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
      add({ x, y, vx: 0, vy: 0, life: 0, max: 0.3, r0: 10 * k, r1: 70 * k, kind: 'flash', color: '#fff6d0' });
      add({ x, y, vx: 0, vy: 0, life: 0, max: 0.7, r0: 6 * k, r1: 90 * k, kind: 'ring', color: 'rgba(255,210,140,' });
      for (let i = 0; i < 26; i++) {
        const a = Math.random() * Math.PI * 2, v = (60 + Math.random() * 220) * k;
        add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 0.35 + Math.random() * 0.5, r0: (8 + Math.random() * 10) * k, r1: 2, kind: 'fire', color: ['#ffb347', '#ff6a1f', '#ffe08a'][i % 3] });
      }
      for (let i = 0; i < 18; i++) {
        const a = Math.random() * Math.PI * 2, v = (200 + Math.random() * 350) * k;
        add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 0.3 + Math.random() * 0.4, r0: 2, r1: 1, kind: 'spark', color: '#fff2b0' });
      }
      for (let i = 0; i < 12; i++) {
        const a = Math.random() * Math.PI * 2, v = (15 + Math.random() * 40) * k;
        add({ x: x + Math.cos(a) * 8, y: y + Math.sin(a) * 8, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30 * k, life: -Math.random() * 0.25, max: 1.4 + Math.random(), r0: 10 * k, r1: 40 * k, kind: 'smoke', color: 'rgba(55,55,60,' });
      }
    },
    tracer(x1, y1, x2, y2) {
      ps.current.push({ x: x1, y: y1, x2, y2, vx: 0, vy: 0, life: 0, max: 0.35, r0: 3, r1: 1, kind: 'tracer', color: '#ffe9a8' });
      ps.current.push({ x: x1, y: y1, vx: 0, vy: 0, life: 0, max: 0.18, r0: 6, r1: 26, kind: 'flash', color: '#fff0c0' });
    },
    dust(x, y) {
      for (let i = 0; i < 8; i++) {
        const a = Math.random() * Math.PI * 2, v = 20 + Math.random() * 40;
        ps.current.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.5, life: 0, max: 0.7 + Math.random() * 0.4, r0: 5, r1: 18, kind: 'smoke', color: 'rgba(170,150,120,' });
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
        const drag = p.kind === 'smoke' ? 0.96 : 0.9;
        p.vx *= Math.pow(drag, dt * 60); p.vy *= Math.pow(drag, dt * 60);
        const r = p.r0 + (p.r1 - p.r0) * (1 - Math.pow(1 - f, 2));
        if (p.kind === 'fire' || p.kind === 'flash') {
          c.globalCompositeOperation = 'lighter';
          const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
          g.addColorStop(0, p.color); g.addColorStop(1, 'rgba(255,80,0,0)');
          c.globalAlpha = 1 - f; c.fillStyle = g;
          c.beginPath(); c.arc(p.x, p.y, r, 0, Math.PI * 2); c.fill();
        } else if (p.kind === 'spark') {
          c.globalCompositeOperation = 'lighter'; c.globalAlpha = 1 - f;
          c.strokeStyle = p.color; c.lineWidth = 1.6;
          c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); c.stroke();
        } else if (p.kind === 'smoke') {
          c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
          const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
          const a = 0.55 * (1 - f) * Math.min(1, f * 8);
          g.addColorStop(0, p.color + a + ')'); g.addColorStop(1, p.color + '0)');
          c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, r, 0, Math.PI * 2); c.fill();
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
