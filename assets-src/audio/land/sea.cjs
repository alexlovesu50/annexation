// The sea at a shore, and what sails on it. A burst of noise that is there at once and dies away is a gun, however it is
// coloured. Water comes in: it hisses nearer, topples over along the shore in a great many small splashes, a duller handful
// and then a brighter one, and the foam runs out for a long while. There is next to nothing below 150 Hz, where the boom lives.
const { SR, TAU, random, smooth, noise, filter, wander, space, place } = require('./kit.cjs');

exports.surf = () => {
  const T = 37, n = T * SR, r = random(19), y = [new Float32Array(n), new Float32Array(n)], at = (s) => Math.round(((s % T) + T) % T * SR) % n;
  // [when it topples, how big, which way it runs along the shore]
  const waves = [[2.2, 0.9, 1], [7.1, 0.62, -1], [11, 0.8, 1], [16, 1, -1], [21.3, 0.6, 1], [25, 0.86, -1], [29.9, 0.7, 1], [34, 0.94, -1]];
  // the body of the water: hiss drawing near, then foam running out. The bright part comes last and goes first
  const bands = [[210, 0.3], [390, 0.62], [720, 0.9], [1300, 1], [2300, 0.85], [4000, 0.6], [7000, 0.32]];
  for (const c of [0, 1]) {
    const rc = random(40 + c);
    bands.forEach(([f, g], k) => {
      const h = k / 6, x = filter(noise(n, rc), 'bp', f, 0.8), e = new Float32Array(n), fizz = wander(n, 9 + 9 * k, rc, 18), roll = wander(n, 1.6, rc, 10), norm = g / Math.sqrt(f / 1000);
      for (const [when, size, way] of waves) {
        const s = at(when + (c ? 0.16 : -0.16) * way - 2.4), m = Math.round(8.2 * SR);
        for (let i = 0; i < m; i++) {
          const u = i / SR - 2.4;
          let v = u < 0.25 ? 0.27 * smooth((u + 2.4) / 2.65) ** (2.2 + 2.6 * h) : 0.27 * Math.exp(-(u - 0.25) / (1.35 - 0.5 * h));
          if (u > 1.2) v += 0.09 * Math.exp(-((h - 0.6) ** 2) / 0.05) * smooth((u - 1.2) / 1.1) * smooth((5.6 - u) / 2.6);   // drawn back down the shore
          e[(s + i) % n] += v * size ** 1.2 * smooth((5.8 - u) / 1.5);
        }
      }
      for (let i = 0; i < n; i++) y[c][i] += x[i] * norm * (e[i] * (0.55 + 0.9 * fizz[i] ** 1.4) * (0.75 + 0.5 * roll[i]) + 0.012 * (1 - 0.5 * h)) * 1.5;
    });
  }
  // the splashes: slivers of noise, each with its own pitch and its own place on the shore
  const pots = [480, 700, 1000, 1450, 2100, 3000, 4300, 6000].map((f) => { const x = filter(noise(SR * 3, r), 'bp', f, 1.5, false); let p = 0; for (const v of x) p += v * v; const g = 1 / Math.sqrt(p / x.length); return x.map((v) => v * g); });
  const splash = (when, pot, len, g, pan) => {
    const x = pots[pot], from = Math.floor(r() * (x.length - 0.4 * SR)), m = Math.round(len * 5 * SR), up = r.of(0.006, 0.016) * SR, l = (pan + 1) * Math.PI / 4, s = at(when), late = Math.round(pan * 20);
    const gl = g * Math.cos(l), gr = g * Math.sin(l);
    for (let i = 0; i < m && from + i < x.length; i++) { const v = x[from + i] * smooth(i / up) * Math.exp(-i / SR / len); y[0][(s + i) % n] += v * gl; y[1][(s + i + late + n) % n] += v * gr; }
  };
  // a drop shutting in the water rings, and rings up a little
  const drop = (when, f, tau, g, up, pan) => {
    const m = Math.round(tau * 6 * SR), l = (pan + 1) * Math.PI / 4, gl = g * Math.cos(l), gr = g * Math.sin(l), s = at(when); let ph = r() * TAU;
    for (let i = 0; i < m; i++) { const u = i / SR / tau; ph += TAU * f * (1 + up * u) / SR; const v = Math.sin(ph) * Math.exp(-u) * Math.min(1, i / 24); y[0][(s + i) % n] += v * gl; y[1][(s + i) % n] += v * gr; }
  };
  const swell = (mean) => -0.5 * mean * (Math.log(1 - r() * 0.995) + Math.log(1 - r() * 0.995));   // few at first, soon many, then fewer
  for (const [when, size, way] of waves) {
    const along = (u) => Math.max(-0.95, Math.min(0.95, way * (u * 1.5 - 0.6) + r.of(-0.35, 0.35)));
    for (let i = 0; i < 90 * size; i++) { const u = swell(0.17); splash(when - 0.06 + u, Math.floor(r() * 4), r.of(0.022, 0.06), 0.2 * size * r.of(0.3, 1) ** 1.5, along(u)); }
    for (let i = 0; i < 260 * size; i++) { const u = swell(0.3); splash(when + 0.2 + u, 3 + Math.floor(r() * 5), r.of(0.01, 0.036), 0.19 * size * r.of(0.25, 1) ** 1.6, along(u)); }
    for (let i = 0; i < 240 * size; i++) { const u = r.of(0.5, 3.6); splash(when + u, 3 + Math.floor(r() * 5), r.of(0.006, 0.02), 0.05 * size * r() ** 1.5 * Math.exp(-u / 1.4), r.of(-0.9, 0.9)); }
    for (let i = 0; i < 900 * size; i++) { const u = swell(0.9), f = 500 * 2 ** (r() * 2.8); drop(when + 0.1 + u, f, r.of(3, 8) / f, 0.12 * size * r() ** 2 * Math.exp(-u / 1.8), r.of(0.02, 0.09), r.of(-0.9, 0.9)); }
    for (let i = 0; i < 70 * size; i++) { const f = r.of(330, 820); drop(when + r.of(1, 4.4), f, r.of(3.5, 8) / f, 0.045 * r.of(0.3, 1), r.of(0.04, 0.12), r.of(-0.8, 0.8)); }
  }
  // small water lapping between the waves
  for (let t = 0.4; t < T; t += r.of(0.1, 0.5)) { const f = r.of(380, 950), k = 1 + Math.floor(r() * 3), pan = r.of(-0.9, 0.9); for (let j = 0; j < k; j++) drop(t + j * r.of(0.04, 0.09), f * r.of(0.8, 1.3), r.of(3, 7) / f, 0.032 * r.of(0.3, 1), 0.08, pan); }
  return { T, ch: y.map((x) => filter(filter(x, 'hp', 150), 'lp', 9500)) };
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
