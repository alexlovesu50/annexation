// A square on market day, from a way off: a hundred people talking (in no language), and what goes on between them.
const { SR, TAU, random, clamp, smooth, noise, filter, wander, space, place } = require('./kit.cjs');
const VOWELS = [[290, 2250, 3000], [450, 1950, 2600], [750, 1250, 2550], [480, 900, 2500], [330, 900, 2350], [520, 1450, 2500], [660, 1700, 2450], [600, 1050, 2500]];
const PLAZA = { secs: 1.9, early: 34, first: 0.03, last: 0.3, tail: 1, dark: 0.4 };

/** One person, written into `y` round the loop from sample `s`: syllables of [vowel, length, pitch from, to, loudness, consonant]. */
function speak(y, s, who, syl, r) {
  const n = y.length, F = [[0, 0], [0, 0], [0, 0], [0, 0]], K = F.map(() => [0, 0, 0]); let ph = 0, v = syl[0][0].slice(), was = 0, hiss = 0, jit = 1, bright = 0;
  const set = (i, f, bw) => { const e = Math.exp(-Math.PI * bw / SR), b = 2 * e * Math.cos(TAU * f / SR), c = -e * e; K[i] = [1 - b - c, b, c]; };
  for (const [vow, len, f0, f1, g, con] of syl) {
    const m = Math.round(len * SR), lead = con === 'stop' ? 0.055 : con === 's' ? 0.085 : con === 'n' ? 0.06 : 0.015;
    for (let i = 0; i < m; i++, s++) {
      const t = i / SR, u = i / m, on = smooth((t - lead) / 0.035) * smooth((len - t) / 0.05);
      if (i % 48 === 0) { for (let k = 0; k < 3; k++) v[k] += ((con === 'n' && t < lead ? [260, 1200, 2300][k] : vow[k]) - v[k]) * 0.045; [70, 95, 130].forEach((b, k) => set(k, v[k] * who.tract, b * 1.2)); set(3, 3500 * who.tract, 240); jit = 1 + (r() - 0.5) * 0.018; }
      ph += (f0 + (f1 - f0) * u) * jit / SR; if (ph >= 1) ph -= 1;
      const p = ph < 0.42 ? 0.5 - 0.5 * Math.cos(Math.PI * ph / 0.42) : ph < 0.56 ? Math.cos(Math.PI / 2 * (ph - 0.42) / 0.14) : 0, pulse = (p - was) * SR / 3200; was = p;
      const w = r() * 2 - 1; hiss += (w - hiss) * 0.5;
      let x = pulse * (con === 'n' && t < lead ? 0.35 * smooth(t / 0.02) : on) + w * 0.035 * on * who.breath;
      for (let k = 0; k < 4; k++) { const o = K[k][0] * x + K[k][1] * F[k][0] + K[k][2] * F[k][1]; F[k][1] = F[k][0]; F[k][0] = o; x = o; }
      const cn = con === 's' ? smooth(t / 0.03) * smooth((lead + 0.02 - t) / 0.03) * 0.22 : con === 'stop' ? (t > lead - 0.014 && t < lead + 0.012 ? 0.3 : 0) : con === 'h' ? smooth(t / 0.02) * smooth((0.08 - t) / 0.04) * 0.05 : 0;
      y[((s % n) + n) % n] += (x + (w - hiss) * cn) * g;
    }
  }
  return s;
}
const person = (r) => { const k = r(); return k < 0.46 ? { f: r.of(95, 145), tract: r.of(0.96, 1.05), breath: 1 } : k < 0.9 ? { f: r.of(170, 235), tract: r.of(1.12, 1.22), breath: 1.5 } : { f: r.of(250, 320), tract: r.of(1.28, 1.4), breath: 1.6 }; };
function phrase(who, r, live) {
  const n = Math.floor(r.of(3, 13)), pace = r.of(0.145, 0.215), rise = r() < 0.25, out = [];
  for (let i = 0; i < n; i++) { const u = i / n, acc = r() < 0.3 ? 1.16 : 1, f = who.f * live * (1.14 - 0.26 * u + (rise && u > 0.75 ? 0.4 * (u - 0.75) * 4 : 0)) * acc; out.push([r.pick(VOWELS), pace * r.of(0.7, 1.35) * (i === n - 1 ? 1.5 : 1), f, f * r.of(0.9, 1.05), (acc > 1 ? 1.15 : r.of(0.6, 1)) * (1 - 0.35 * u), r.pick(['stop', 'stop', 's', 'n', 'n', 'h', '', ''])]); }
  return out;
}
exports.square = () => {
  const T = 35, n = T * SR, r = random(4242), dry = [new Float32Array(n), new Float32Array(n)], send = new Float32Array(n);
  const mix = (x, far, pan) => { const l = filter(filter(x, 'lp', 24000 / (0.8 + far), 0.6), 'hp', 110), a = (pan + 1) * Math.PI / 4, g = 1 / (0.5 + far), w = 0.45 + 0.12 * far, gl = Math.cos(a) * g, gr = Math.sin(a) * g, late = Math.round(pan * 22); for (let i = 0; i < n; i++) { const v = l[i]; dry[0][i] += v * gl; dry[1][(i + late + n) % n] += v * gr; send[i] += v * g * w; } };
  // each ring of the crowd shares a few tracks; no voice stands close enough to be followed
  const rings = [[2, 8, 0.7], [3.2, 16, 0.9], [5, 40, 1]];
  for (const [far, people, talk] of rings) for (let t = 0; t < 8; t++) {
    const x = new Float32Array(n);
    for (let k = 0; k < Math.ceil(people / 8); k++) { const who = person(r), live = r.of(0.95, 1.25), g = r.of(0.55, 1); let s = Math.floor(r() * n); const end = s + n - SR * 3; while (s < end) { s = speak(x, s, who, phrase(who, r, live).map((q) => (q[4] *= g, q)), r) + Math.round(r.of(0.25, 2.6 / talk) * SR); } }
    mix(x, far, -0.9 + 1.8 * (t + r()) / 8);
  }
  // someone laughs; someone cries their wares across the square
  { const x = new Float32Array(n); for (const [at, f] of [[6.2, 235], [21.7, 165]]) { const who = { f, tract: f > 200 ? 1.17 : 1.02, breath: 3 }; speak(x, at * SR, who, Array.from({ length: 6 }, (_, i) => [VOWELS[i % 2 ? 6 : 2], 0.175 + i * 0.006, f * (1.45 - i * 0.1), f * (1.25 - i * 0.1), 0.95 - i * 0.12, 'h']), r); } mix(x, 2.6, 0.5); }
  for (const [at, f, tr, pan] of [[12.6, 215, 1.05, -0.6], [28.3, 330, 1.18, 0.35], [31, 225, 1.05, -0.65]]) { const x = new Float32Array(n), who = { f, tract: tr, breath: 1 }; speak(x, at * SR, who, [[VOWELS[1], 0.22, f, f * 1.12, 0.9, 'h'], [VOWELS[2], 0.5, f * 1.2, f * 1.16, 1.2, 'n'], [VOWELS[3], 0.2, f * 1.05, f, 0.8, 'stop'], [VOWELS[0], 0.62, f * 1.12, f * 0.84, 1, 'n']], r); mix(x, 3.4, pan); }
  const hum = wander(n, 0.1, r);
  return { T, ch: [0, 1].map((c) => { const wet = space(send, place(random(60 + c), PLAZA)), rc = random(80 + c), low = filter(filter(noise(n, rc), 'bp', 110, 0.6), 'lp', 260), air = filter(noise(n, rc), 'bp', 900, 0.4);
    return dry[c].map((v, i) => v * 0.9 + wet[i] * 0.4 + low[i] * 0.02 * (0.6 + 0.8 * hum[i]) + air[i] * 0.0035); }) };
};

/** What is heard now and then: people walking by, cups, crates, wings, a bicycle bell, a handcart. */
exports.street = () => {
  const r = random(777), out = [];
  const make = (name, secs, f, g = 1) => { const y = new Float32Array(Math.round(secs * SR)); f(y); out.push([name, y, g]); };
  const ring = (y, at, partials, g) => { const s = Math.round(at * SR); for (const [f, tau, a] of partials) { const p = r() * TAU; for (let i = 0; i < tau * 7 * SR && s + i < y.length; i++) y[s + i] += g * a * Math.sin(TAU * f * i / SR + p) * Math.exp(-i / SR / tau) * Math.min(1, i / 20); } };
  const puff = (y, at, len, f, q, g, a = 0.15) => { const s = Math.round(at * SR), m = Math.round(len * SR), x = filter(noise(m, r), 'bp', f, q, false); for (let i = 0; i < m && s + i < y.length; i++) { const u = i / m; y[s + i] += x[i] * g * (u < a ? smooth(u / a) : (1 - (u - a) / (1 - a)) ** 2.4); } };
  // steps: the heel, a breath later the sole; they come nearer and go by
  for (const [n, gap, heel, hard] of [[9, 0.52, 95, 0.5], [10, 0.47, 130, 1], [12, 0.4, 150, 0.7], [8, 0.6, 80, 0.35]]) make('steps', n * gap + 0.6, (y) => { for (let i = 0; i < n; i++) { const t = 0.1 + i * gap + r.of(-0.012, 0.012), g = (0.35 + 0.65 * Math.sin(Math.PI * (i + 0.7) / (n + 0.4))) * r.of(0.8, 1), odd = i % 2 ? 1.07 : 1; ring(y, t, [[heel * odd, 0.018, 0.5], [heel * 2.3 * odd, 0.01, 0.3]], g); puff(y, t, 0.03, 1500 * odd + 900 * hard, 1.1, g * (0.35 + 0.8 * hard), 0.05); puff(y, t + 0.07, 0.075, 1900 * odd, 0.7, g * 0.4, 0.3); } }, 0.8);
  // cups and plates
  for (const base of [2350, 3100]) make('cups', 1.3, (y) => { for (let i = 0; i < 4; i++) { const f = base * r.of(0.85, 1.2); ring(y, [0.05, 0.13, 0.42, 0.55][i] + r.of(0, 0.03), [[f, 0.07, 0.5], [f * 1.72, 0.045, 0.35], [f * 2.61, 0.025, 0.25], [f * 0.47, 0.02, 0.2]], r.of(0.35, 1)); } }, 0.45);
  make('crate', 1, (y) => { for (const [t, g] of [[0.05, 1], [0.21, 0.45], [0.3, 0.25]]) { ring(y, t, [[118, 0.035, 0.6], [243, 0.03, 0.45], [415, 0.022, 0.35], [690, 0.014, 0.25]], g); puff(y, t, 0.05, 900, 0.7, g * 0.5, 0.05); } }, 0.75);
  // pigeons going up
  make('wings', 1.7, (y) => { for (let b = 0; b < 3; b++) for (let i = 0; i < 13 - b * 2; i++) { const t = 0.05 + b * 0.13 + i * (0.075 + b * 0.007) + r.of(0, 0.008); puff(y, t, 0.055, 750 + b * 260, 0.7, Math.sin(Math.PI * (i + 1) / 14) * (1 - b * 0.22), 0.4); } }, 0.6);
  make('bell', 1.9, (y) => { for (const t of [0.05, 0.17, 0.62, 0.74]) ring(y, t, [[2090, 0.28, 0.5], [2106, 0.25, 0.4], [4630, 0.12, 0.28], [7480, 0.05, 0.14]], t === 0.05 ? 1 : 0.75); }, 0.32);
  make('cart', 4.2, (y) => { const m = y.length, x = filter(noise(m, r), 'bp', 210, 0.8, false), z = filter(noise(m, r), 'bp', 1300, 0.8, false); for (let i = 0; i < m; i++) { const e = Math.sin(Math.PI * i / m) ** 1.5; y[i] += (x[i] * 0.9 + z[i] * 0.12) * e; } for (let t = 0.2; t < 4; t += r.of(0.09, 0.2)) { const e = Math.sin(Math.PI * t / 4.2); ring(y, t, [[r.of(130, 190), 0.02, 0.5], [r.of(500, 900), 0.008, 0.25]], e * r.of(0.3, 1)); } }, 0.6);
  const wall = place(random(61), PLAZA);
  return out.map(([name, x, g]) => { const e = space(x, wall, true), y = filter(e.map((v, i) => (x[i] ?? 0) * 0.8 + v * 0.24), 'lp', 7000, 0.6, false); let m = 0; for (const v of y) m = Math.max(m, Math.abs(v)); return [name, y.map((v) => v / m * 0.6 * g)]; });
};
