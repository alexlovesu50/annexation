// The sea on a shingle beach, wind in the leaves, wind over bare land, and birds.
const { SR, TAU, random, clamp, smooth, noise, filter, wander, space, place } = require('./kit.cjs');
const pair = (f) => [f(0), f(1)];
const add = (y, x, g = 1) => { for (let i = 0; i < y.length; i++) y[i] += x[i] * g; return y; };

/** Waves that come in, break along the beach, run up hissing and drag the pebbles back. */
exports.shore = () => {
  const T = 38, n = T * SR, r = random(71);
  // [when it breaks, how big, seconds by which it reaches the right ear later]
  const waves = [[2.6, 0.86, 0.5], [9.9, 0.62, -0.35], [16.4, 1, 0.7], [24.9, 0.72, -0.6], [31.4, 0.9, 0.3]];
  const bands = [[70, 1.5], [140, 1.35], [280, 1.15], [520, 1], [950, 0.86], [1700, 0.7], [3000, 0.55], [5200, 0.4], [9000, 0.24]];
  const env = (k, t, size) => {   // how loud band k is, t seconds after the crest falls
    const h = k / 8, low = 1 - h;
    const swell = low * low * 0.4 * Math.exp(-((t + 0.5) ** 2) / 1.6) + low ** 3 * 0.16 * Math.exp(-((t + 1.6) ** 2) / 2.2);
    const at = t - h * 0.22, crash = at < -0.75 ? 0 : (at < 0 ? smooth((at + 0.75) / 0.75) ** 2 : Math.exp(-at / (0.75 + 0.7 * h))) * (0.95 - 0.2 * h);
    const w = t - 0.2, wash = w < 0 ? 0 : smooth(w / 1.3) * Math.exp(-Math.max(0, w - 1) / 1.9) * (0.1 + 0.62 * smooth((h - 0.2) / 0.5));
    const b = t - 3.3, back = b < 0 ? 0 : smooth(b / 1.2) * Math.exp(-Math.max(0, b - 1.1) / 1.15) * 0.2 * Math.exp(-((h - 0.66) ** 2) / 0.05);
    return size * (swell + crash * size + wash + back);
  };
  return { T, ch: pair((c) => {
    const y = new Float32Array(n), rc = random(500 + c);
    bands.forEach(([f, g], k) => {
      const x = filter(noise(n, rc), 'bp', f, 1.1), rough = wander(n, 7 + k * 2.4, rc, 14), slow = wander(n, 0.16, rc);
      const far = 0.05 * (k < 6 ? 1 - k * 0.13 : 0.12);
      const e = new Float32Array(Math.ceil(n / 64) + 1);
      for (let i = 0; i < e.length; i++) { const t = i * 64 / SR; let v = far * (0.6 + 0.8 * slow[Math.min(n - 1, i * 64)]);
        for (const [tb, size, late] of waves) { let d = t - tb - c * late; if (d > T - 5) d -= T; if (d < -5) d += T; if (d > -5 && d < 14) v += env(k, d, size); } e[i] = v; }
      const norm = 1 / Math.sqrt(f / 1000);   // equal-Q bands of white noise grow with their width
      for (let i = 0; i < n; i++) { const p = i / 64, j = p | 0, v = e[j] + (e[j + 1] - e[j]) * (p - j); y[i] += x[i] * v * g * norm * (0.62 + 0.76 * rough[i]) * 1.5; }
    });
    // foam: small bubbles bursting; then pebbles knocking together in the backwash
    const drop = (at, f, tau, g, up) => { const s = Math.round(at * SR), m = Math.round(tau * 6 * SR); let ph = rc() * TAU; for (let i = 0; i < m; i++) { const t = i / SR; ph += TAU * f * (1 + up * t / tau) / SR; y[(s + i + n * 2) % n] += Math.sin(ph) * g * Math.exp(-t / tau) * Math.min(1, i / 12); } };
    for (const [tb, size, late] of waves) {
      for (let i = 0; i < 1500 * size; i++) { const u = rc() ** 1.5 * 5.5, a = smooth(u / 1.2) * Math.exp(-u / 2.6); drop(tb + c * late + 0.5 + u, rc.of(900, 5200), rc.of(0.0015, 0.005), 0.028 * a * size * rc() ** 2, 0.1); }
      for (let i = 0; i < 950 * size; i++) { const u = rc.of(0, 1) * 4.2, a = smooth(u / 1.1) * smooth((4.2 - u) / 2.4); drop(tb + c * late * 0.6 + 3.1 + u, rc.of(1500, 5600), rc.of(0.001, 0.0032), 0.075 * a * size * rc() ** 3, 0); }
    }
    return filter(y, 'hp', 38);
  }) };
};

/** Soft gusts through leaves. */
exports.grove = () => {
  const T = 34, n = T * SR, r = random(12), gust = wander(n, 0.09, r, 7), near = wander(n, 0.25, r, 7);
  return { T, ch: pair((c) => {
    const rc = random(900 + c), y = new Float32Array(n), own = wander(n, 0.22, rc, 7);
    const g = gust.map((v, i) => 0.24 + 0.76 * (0.6 * v + 0.25 * own[i] + 0.15 * near[i]) ** 1.7);
    [[180, 0.5, 1], [420, 0.34, 1], [1100, 0.32, 1.2], [2300, 0.5, 1.5], [3900, 0.52, 1.7], [6400, 0.27, 1.9], [9800, 0.1, 2]].forEach(([f, a, p], k) => {
      const x = filter(noise(n, rc), 'bp', f, 0.8), fl = wander(n, 3 + k * 1.5, rc, 16), norm = a / Math.sqrt(f / 1000);
      for (let i = 0; i < n; i++) y[i] += x[i] * norm * g[i] ** p * (0.4 + 1.2 * fl[i]);
    });
    // single leaves touching
    for (let i = 0; i < T * 260; i++) { const s = Math.floor(rc() * n), v = g[s]; if (rc() > v * 1.1) continue; const m = Math.round(rc.of(0.002, 0.012) * SR), f = rc.of(0.2, 0.75), a = 0.2 * v * rc() ** 3; let lp = 0, lp2 = 0; for (let j = 0; j < m; j++) { const w = rc() * 2 - 1; lp += (w - lp) * f; lp2 += (lp - lp2) * 0.12; y[(s + j) % n] += (lp - lp2) * a * Math.sin(Math.PI * j / m) ** 2; } }
    return filter(y, 'hp', 70);
  }) };
};

/** Wind over desert, ice and bare rock: no tree and no bird in it. */
exports.waste = () => {
  const T = 31, n = T * SR, r = random(33), gust = wander(n, 0.12, r, 7), tone = wander(n, 0.2, r, 7);
  return { T, ch: pair((c) => {
    const rc = random(300 + c), y = new Float32Array(n), own = wander(n, 0.35, rc, 8);
    const g = gust.map((v, i) => 0.22 + 0.78 * (0.75 * v + 0.25 * own[i]) ** 1.5);
    [[90, 0.5], [190, 0.62], [380, 0.55], [760, 0.3], [1500, 0.13], [4200, 0.075], [7000, 0.05]].forEach(([f, a], k) => { const x = filter(noise(n, rc), 'bp', f, 0.8), fl = wander(n, 1.5 + k, rc, 12), nn = a / Math.sqrt(f / 1000); for (let i = 0; i < n; i++) y[i] += x[i] * nn * g[i] ** (1 + k * 0.22) * (0.55 + 0.9 * fl[i]); });
    // the note a gust finds round a rock: a narrow band that slides with it
    const x = noise(n, rc); let a1 = 0, a2 = 0, b1 = 0, b2 = 0;
    for (let i = -SR; i < n; i++) { const j = i < 0 ? i + n : i, f = 300 + 330 * tone[j] * (0.5 + g[j]), k = 2 * Math.sin(Math.PI * f / SR), q = 0.09; let v = x[j]; b1 += k * a1; a1 += k * (v - b1 - q * a1); b2 += k * a2; a2 += k * (a1 * q * 2 - b2 - q * 2 * a2); if (i >= 0) y[j] += a2 * 0.16 * g[j] ** 2.2; }
    return filter(y, 'hp', 45);
  }) };
};

/** A bird's call from notes: [start, length, [pitch…] in kHz, loudness, extra: { w: warble Hz, d: its depth, h: overtone, a: attack }]. */
function sing(notes, r) {
  const end = Math.max(...notes.map((x) => x[0] + x[1])) + 0.05, y = new Float32Array(Math.ceil(end * SR));
  for (const [at, len, pitch, g = 1, o = {}] of notes) {
    const s = Math.round(at * SR), m = Math.round(len * SR), pts = pitch.length > 1 ? pitch : [pitch[0], pitch[0]]; let ph = r() * TAU, drift = 0; const wp = r() * TAU;
    for (let i = 0; i < m && s + i < y.length; i++) {
      const u = i / m, k = u * (pts.length - 1), j = Math.min(pts.length - 2, k | 0), q = smooth(k - j); drift += (r() - 0.5) * 0.0004 - drift * 0.002;
      const f = 1000 * (pts[j] + (pts[j + 1] - pts[j]) * q) * (1 + drift + (o.w ? o.d * Math.sin(TAU * o.w * i / SR + wp) : 0));
      ph += TAU * f / SR;
      const e = smooth(i / SR / (o.a ?? Math.min(0.012, len * 0.3))) * smooth((m - i) / SR / Math.min(0.03, len * 0.5)) * (0.75 + 0.25 * Math.sin(Math.PI * u));
      y[s + i] += g * e * (Math.sin(ph) + (o.h ?? 0.05) * Math.sin(2 * ph + 0.4) + (o.h ?? 0.05) * 0.4 * Math.sin(3 * ph));
    }
  }
  return y;
}
exports.birds = () => {
  const r = random(2024), out = [], j = (x, p = 0.03) => x * r.of(1 - p, 1 + p);
  const run = (n, f) => Array.from({ length: n }, (_, i) => f(i)).flat(1);
  const put = (name, notes, g = 1) => out.push([name, sing(notes, r), g]);
  // great tit: two notes, sawing
  for (const [hi, lo, n] of [[4.6, 3.35, 5], [5.1, 3.9, 4]]) put('tit', run(n, (i) => [[i * 0.4, 0.13, [hi * 0.98, hi, hi * 0.97], 0.8], [i * 0.4 + 0.165, 0.17, [lo * 1.02, lo, lo * 0.985], 1]]));
  // blackbird: slow, fluted, a small twitter at the end
  for (let v = 0; v < 3; v++) { let t = 0; const l = []; const base = r.pick([1.9, 2.05, 2.2]); for (let i = 0; i < 4 + v % 2; i++) { const d = r.of(0.14, 0.34), a = base * r.pick([0.89, 1, 1.12, 1.26, 1.33]), b = a * r.pick([0.84, 0.94, 1.06, 1.19]); l.push([t, d, [a, (a + b) / 2 * j(1), b], r.of(0.7, 1), { w: r.pick([0, 0, 26]), d: 0.025, h: 0.07, a: 0.025 }]); t += d + r.of(0.02, 0.09); } for (let i = 0; i < 5; i++) { l.push([t, 0.05, [r.of(3.6, 6), r.of(3.2, 6.4)], 0.22]); t += r.of(0.055, 0.085); } put('blackbird', l); }
  // robin: thin silver runs, falling and climbing
  for (let v = 0; v < 2; v++) { let t = 0; const l = []; for (let i = 0; i < 15; i++) { const a = r.of(3, 6.6), d = r.pick([0.04, 0.05, 0.07, 0.12, 0.2]); l.push([t, d, [a, a * r.of(0.75, 1.25), a * r.of(0.7, 1.2)], r.of(0.35, 0.95), d > 0.1 ? { w: 34, d: 0.05 } : {}]); t += d + r.of(0.008, 0.06) + (i === 5 ? 0.18 : 0); } put('robin', l, 0.85); }
  // willow warbler: a cadence that runs down and dies away
  put('warbler', run(17, (i) => [[i * 0.112 + i * i * 0.0012, 0.075, [5.5 - i * 0.16, 4.7 - i * 0.14, 4.2 - i * 0.11].map((x) => j(x, 0.02)), i < 4 ? 0.3 + i * 0.18 : 1 - (i - 4) * 0.055]]));
  // chiffchaff: a clock of two pitches
  put('chiffchaff', run(8, (i) => [[i * 0.29 + r.of(0, 0.02), 0.085, [6.1, r.pick([4.5, 4.1]), r.pick([4.7, 3.7])], j(0.9, 0.1)]]), 0.8);
  // wren: hurried, with a dry trill
  put('wren', [...run(8, (i) => [[i * 0.085, 0.055, [j(6.2, 0.1), j(4.6, 0.12)], 0.8]]), ...run(18, (i) => [[0.74 + i * 0.045, 0.028, [5.4, 4.2], 0.55 + 0.02 * i]]), ...run(5, (i) => [[1.6 + i * 0.1, 0.06, [j(5, 0.1), j(6.4, 0.1)], 0.7]])], 0.75);
  // sparrows: plain chirps
  put('sparrow', run(6, (i) => [[i * 0.33 + r.of(-0.05, 0.08), r.of(0.06, 0.1), [j(3.2, 0.06), j(4.5, 0.06), j(3, 0.08)], r.of(0.5, 1), { h: 0.22 }]]), 0.8);
  // wood pigeon and cuckoo, both from far off
  put('pigeon', run(2, (i) => [[0, 0.24, 0.8], [0.32, 0.5, 1], [0.92, 0.36, 0.85], [1.5, 0.2, 0.6], [1.76, 0.24, 0.62]].map(([a, d, g]) => [a + i * 2.25, d, [0.44, 0.475, 0.45], g, { h: 0.16, a: 0.05, w: 19, d: 0.012 }])), 1.1);
  put('cuckoo', run(3, (i) => [[i * 1.28, 0.19, [0.7, 0.69], 0.9, { h: 0.1, a: 0.03 }], [i * 1.28 + 0.36, 0.3, [0.56, 0.55], 1, { h: 0.1, a: 0.04 }]]), 1.1);
  // finches in passing: tiny calls
  put('finch', run(4, (i) => [[i * 0.42 + r.of(0, 0.12), 0.045, [j(4.4), j(5.6), j(4.9)], 0.8, { h: 0.12 }], [i * 0.42 + 0.075 + r.of(0, 0.12), 0.04, [j(5), j(4.2)], 0.6, { h: 0.12 }]]), 0.7);
  const wood = place(random(8), { secs: 1.1, early: 26, first: 0.018, last: 0.35, tail: 1, dark: 0.55 });
  return out.map(([name, x, g]) => { const e = space(x, wood, true); let m = 0; const y = e.map((v, i) => (x[i] ?? 0) + v * 0.2); for (const v of y) m = Math.max(m, Math.abs(v)); return [name, y.map((v) => v / m * 0.6 * g)]; });
};
