// The sea at a stony shore, and what sails on it. What tells a wave from the wind is the slap when it falls, the drops and
// bubbles after it, and the quiet before the next one: so those are what this is made of, and little else.
const { SR, TAU, random, smooth, noise, filter, wander, space, place } = require('./kit.cjs');

exports.surf = () => {
  const T = 37, n = T * SR, r = random(19);
  // [when it falls, how big, seconds by which it falls later on the right]
  const waves = [[1.2, 0.95, 0.09], [6, 0.6, -0.06], [9.8, 0.8, 0.12], [15.1, 1, -0.1], [20.2, 0.55, 0.05], [23.7, 0.85, 0.08], [28.9, 0.7, -0.12], [32.8, 0.95, 0.06]];
  // each falls in a few slaps, the first the hardest
  const slaps = waves.map(([, size]) => [[0, 1], [r.of(0.07, 0.12), r.of(0.45, 0.7)], [r.of(0.2, 0.3), r.of(0.35, 0.6)], ...(size > 0.8 ? [[r.of(0.4, 0.55), r.of(0.2, 0.4)]] : [])]);
  const bands = [[95, 0.85], [190, 1], [380, 1], [760, 0.9], [1500, 0.75], [2900, 0.6], [5200, 0.42], [8800, 0.22]];
  return { T, ch: [0, 1].map((c) => {
    const y = new Float32Array(n), rc = random(40 + c);
    bands.forEach(([f, g], k) => {
      const h = k / 7, x = filter(noise(n, rc), 'bp', f, 0.9), e = new Float32Array(n), grit = wander(n, 22 + 14 * k, rc, 18), roll = wander(n, 5, rc, 12), norm = g / Math.sqrt(f / 1000);
      waves.forEach(([tb, size, late], w) => {
        const s0 = Math.round((tb + c * late - 0.7) * SR), m = Math.round(4.6 * SR);
        for (let i = 0; i < m; i++) {
          const t = i / SR - 0.7; let v = (1 - h) ** 2 * 0.09 * (t < 0 ? smooth((t + 0.7) / 0.7) : Math.exp(-t / 0.3));   // it draws itself up
          for (const [at, a] of slaps[w]) { const u = t - at; if (u > 0) v += a * smooth(u / (0.022 + 0.022 * h)) * (0.62 * Math.exp(-u / (0.075 + 0.035 * h)) + 0.4 * Math.exp(-u / (0.24 + 0.12 * h))); }
          if (t > 0.08) v += 0.5 * (0.25 + 0.75 * smooth((h - 0.2) / 0.45)) * smooth((t - 0.08) / 0.32) * Math.exp(-(t - 0.08) / 0.85);   // it runs up the stones
          if (t > 1.5) v += 0.1 * Math.exp(-((h - 0.62) ** 2) / 0.03) * smooth((t - 1.5) / 0.5) * smooth((3.7 - t) / 1.4);   // and back
          e[(((s0 + i) % n) + n) % n] += v * size ** 1.4;
        }
      });
      for (let i = 0; i < n; i++) y[i] += x[i] * norm * (e[i] * (0.35 + 1.3 * grit[i] ** 1.5) * (0.7 + 0.6 * roll[i]) + 0.018 * (1 - 0.6 * h)) * 2;
    });
    const drop = (at, f, tau, g, up) => { const s = Math.round(at * SR), m = Math.round(tau * 6 * SR); let ph = rc() * TAU; for (let i = 0; i < m; i++) { const u = i / SR / tau; ph += TAU * f * (1 + up * u) / SR; y[(((s + i) % n) + n) % n] += Math.sin(ph) * g * Math.exp(-u) * Math.min(1, i / 16); } };
    waves.forEach(([tb, size, late]) => {
      const at = tb + c * late;
      // spray falling back: drops and bubbles, each ringing up a little as it closes
      for (let i = 0; i < 1500 * size; i++) { const u = 0.03 - Math.log(1 - rc() * 0.98) * 0.55, f = 420 * 2 ** (rc() * 3.1); drop(at + u, f, rc.of(2.5, 7) / f, 0.2 * size * rc() ** 2 * Math.exp(-u / 1.1), rc.of(0.02, 0.09)); }
      // water swallowed between the stones
      for (let i = 0; i < 70 * size; i++) { const u = rc.of(0.7, 3.4), f = rc.of(260, 780); drop(at + u, f, rc.of(3.5, 8) / f, 0.08 * rc.of(0.3, 1), rc.of(0.04, 0.12)); }
      // stones dragged back, knocking
      for (let i = 0; i < 900 * size; i++) { const u = 1.4 + 2.2 * rc(), a = smooth((u - 1.4) / 0.6) * smooth((3.6 - u) / 1.3); drop(at + u, rc.of(1300, 4600), rc.of(0.0012, 0.0035), 0.12 * a * size * rc() ** 3, 0); }
    });
    // small water lapping between the waves
    for (let t = 0.4; t < T; t += rc.of(0.08, 0.5)) { const f = rc.of(320, 900), k = 1 + Math.floor(rc() * 3); for (let j = 0; j < k; j++) drop(t + j * rc.of(0.04, 0.09), f * rc.of(0.8, 1.3), rc.of(3, 7) / f, 0.035 * rc.of(0.3, 1), 0.08); }
    return filter(y, 'hp', 45);
  }) };
};

/** Ships' horns over the water, and gulls. */
exports.ships = () => {
  const r = random(5), out = [];
  /** pipes: pitches in Hz; blasts: [start, length]. A horn speaks a little flat, comes up to pitch, and brightens as it fills. */
  const horn = (name, pipes, blasts, dull, g) => {
    const y = new Float32Array(Math.ceil((Math.max(...blasts.map((b) => b[0] + b[1])) + 0.4) * SR));
    for (const [at, len] of blasts) for (const f of pipes) for (const off of [-0.0022, 0.0019]) {
      let ph = r(); const s = Math.round(at * SR), m = Math.round((len + 0.3) * SR), ps = Array.from({ length: 24 }, () => r() * 0.6);
      for (let i = 0; i < m; i++) {
        const t = i / SR, on = smooth(t / 0.16), go = smooth((len + 0.28 - t) / 0.28), e = on * go; ph += f * (1 + off) * (0.955 + 0.045 * smooth(t / 0.22)) * (1 - 0.03 * (1 - go)) / SR;
        let v = 0; for (let k = 1; k <= 22 && k * f < 3200; k++) v += Math.sin(TAU * k * ph + ps[k]) * k ** -0.55 * Math.exp(-k * f / (420 + 900 * e));
        y[s + i] += v * e * (1 + 0.05 * Math.sin(TAU * 23 * t));
      }
    }
    const breath = filter(noise(y.length, r), 'bp', 900, 0.6, false); let m = 0; for (const v of y) m = Math.max(m, Math.abs(v));
    for (const [at, len] of blasts) for (let i = 0; i < len * SR; i++) y[Math.round(at * SR) + i] += breath[i] * m * 0.05 * smooth(i / SR / 0.05);
    out.push([name, filter(y, 'lp', dull, 0.6, false), g, 0.5]);
  };
  horn('liner', [87, 110, 131], [[0.05, 2.6]], 1500, 1);
  horn('liner2', [98, 147], [[0.05, 1.5], [2.2, 2.4]], 1300, 0.95);
  horn('ferry', [165, 208], [[0.05, 1.1], [1.6, 1.3]], 1900, 0.8);
  horn('boat', [277, 349], [[0.05, 0.34], [0.62, 0.8]], 2400, 0.6);
  // gulls: a cry that leaps up and falls, over and over
  for (const [count, base] of [[5, 1], [3, 0.9]]) {
    const y = new Float32Array(Math.ceil((count * 0.52 + 0.7) * SR));
    for (let j = 0; j < count; j++) { const len = 0.42 - 0.035 * j, s = Math.round((0.05 + j * (0.5 - 0.03 * j) + r.of(0, 0.03)) * SR); let ph = 0;
      for (let i = 0; i < len * SR; i++) { const u = i / SR / len, f = base * (u < 0.22 ? 760 + 560 * smooth(u / 0.22) : 1320 - 430 * smooth((u - 0.22) / 0.78)) * (1 + 0.012 * Math.sin(TAU * 31 * i / SR)); ph += f / SR; let v = 0; for (let k = 1; k <= 8; k++) v += Math.sin(TAU * k * ph + k) * (0.35 + Math.exp(-((k * f - 2700) ** 2) / 1.6e6)) / k ** 0.6; y[s + i] += v * smooth(u / 0.08) * smooth((1 - u) / 0.35) * (1 - 0.09 * j); } }
    out.push(['gull', y, 0.5, 0.22]);
  }
  const water = place(random(9), { secs: 3.4, early: 9, first: 0.12, last: 1.3, tail: 0.8, dark: 0.3 });
  return out.map(([name, x, g, wet]) => { let p = 0; for (const v of x) p += v * v; const e = space(x, water, true), y = e.map((v, i) => (x[i] ?? 0) + v * wet); let m = 0; for (const v of y) m = Math.max(m, Math.abs(v)); return [name, y.map((v) => v / m * 0.6 * g)]; });
};
