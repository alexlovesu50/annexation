// Tools for making sounds that go round without a seam: everything is written "modulo" the length of the loop.
const { fft } = require('../score/wav.cjs');
const SR = 44100, TAU = Math.PI * 2;
function random(seed) { let a = seed >>> 0; const f = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.of = (lo, hi) => lo + (hi - lo) * f(); f.pick = (l) => l[Math.floor(f() * l.length)]; return f; }
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const noise = (n, r) => Float32Array.from({ length: n }, () => r() * 2 - 1);
/** A second-order filter, round the loop. kind: 'lp' | 'hp' | 'bp' */
function filter(x, kind, f, q = 0.707, round = true) {
  const w = TAU * Math.min(f, SR * 0.47) / SR, al = Math.sin(w) / 2 / q, c = Math.cos(w), a0 = 1 + al;
  const [b0, b1, b2] = kind === 'lp' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : kind === 'hp' ? [(1 + c) / 2, -1 - c, (1 + c) / 2] : [al, 0, -al];
  const y = new Float32Array(x.length), n = x.length; let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = round ? -Math.min(n, SR) : 0; i < n; i++) { const v = x[i < 0 ? i + n : i], o = (b0 * v + b1 * x1 + b2 * x2 + 2 * c * y1 - (1 - al) * y2) / a0; x2 = x1; x1 = v; y2 = y1; y1 = o; if (i >= 0) y[i] = o; }
  return y;
}
/** A curve that wanders between 0 and 1 and ends where it began; `hz`: about how fast. */
function wander(n, hz, r, parts = 9) {
  const T = n / SR, s = Array.from({ length: parts }, () => [Math.max(1, Math.round(T * hz * r.of(0.25, 1.6))), r() * TAU, r.of(0.5, 1)]), y = new Float32Array(n), step = 32;
  const at = (i) => { let v = 0, m = 0; for (const [k, p, a] of s) { v += a * Math.sin(TAU * k * i / n + p); m += a * a; } return clamp(0.5 + v / Math.sqrt(m) * 0.32); };
  let a = at(0); for (let i = 0; i < n; i += step) { const b = at(i + step); for (let j = 0; j < step && i + j < n; j++) y[i + j] = a + (b - a) * j / step; a = b; }
  return y;
}
/** Sound carried on in a space: `ir` is a pair of echoes. Round the loop unless `open`. */
function space(x, ir, open = false) {
  const n = x.length; let size = 1; while (size < n + ir.length) size <<= 1;
  const re = new Float64Array(size), im = new Float64Array(size), hr = new Float64Array(size), hi = new Float64Array(size);
  re.set(x); hr.set(ir); fft(re, im); fft(hr, hi);
  for (let i = 0; i < size; i++) { const a = re[i] * hr[i] - im[i] * hi[i], b = re[i] * hi[i] + im[i] * hr[i]; re[i] = a; im[i] = -b; }
  fft(re, im); const y = new Float32Array(open ? n + ir.length : n);
  for (let i = 0; i < n + ir.length; i++) y[open ? i : i % n] += re[i] / size;
  return y;
}
/** Echo of a place: early returns from walls or trunks, then a thinning, darkening tail. */
function place(r, { secs, early, first, last, tail, dark }) {
  const n = Math.round(secs * SR), y = new Float32Array(n); let s = 0;
  for (let i = 0; i < n; i++) { const t = i / n, k = dark * (1 - 0.75 * t); s += (r() * 2 - 1 - s) * k; y[i] = s * tail * Math.exp(-5.5 * t) * smooth(i / SR / first / 1.5); }
  for (let e = 0; e < early; e++) { const t = r.of(first, last), i = Math.round(t * SR), g = (r() < 0.5 ? -1 : 1) * 0.5 * Math.exp(-3 * t / last); for (let j = 0; j < 40 && i + j < n; j++) y[i + j] += g * Math.exp(-j / 7) / 7; }
  let e = 0; for (const v of y) e += v * v; const g = 1 / Math.sqrt(e); return y.map((v) => v * g);
}
const rms = (l) => { let s = 0, n = 0; for (const x of l) { for (const v of x) s += v * v; n += x.length; } return Math.sqrt(s / n); };
/** Loudness as the ear weighs it (a rough K-weighting: less low, a little more high), in dB. */
const loud = (l) => 20 * Math.log10(rms(l.map((x) => { const h = filter(x, 'hp', 60), t = filter(x, 'hp', 1700); return h.map((v, i) => v + 0.55 * t[i]); })) + 1e-9);
/** To one loudness, peaks rounded off softly. */
function level(l, db, top = 0.89) { const g = 10 ** ((db - loud(l)) / 20); return l.map((x) => x.map((v) => { const a = v * g, m = Math.abs(a); return m < top * 0.7 ? a : Math.sign(a) * (top * 0.7 + top * 0.3 * Math.tanh((m - top * 0.7) / (top * 0.3))); })); }
module.exports = { SR, TAU, random, clamp, smooth, noise, filter, wander, space, place, rms, loud, level };
