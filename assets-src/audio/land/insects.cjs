// Crickets and grasshoppers in the grass, near and far. Each sings for a while and rests, so no note hangs in the air.
const { SR, TAU, random, smooth, noise, filter, space, place } = require('./kit.cjs');

exports.meadow = () => {
  const T = 33, n = T * SR, r = random(88), dry = [new Float32Array(n), new Float32Array(n)], send = new Float32Array(n);
  // each is turned round the loop by its own amount, so they never all rest at once
  const put = (x, far, pan) => { const by = Math.floor(r() * n), y = filter(x.map((_, i) => x[(i + by) % n]), 'lp', 13000 / (0.7 + 0.5 * far), 0.6), a = (pan + 1) * Math.PI / 4, g = 1 / far, late = Math.round(pan * 24); for (let i = 0; i < n; i++) { dry[0][i] += y[i] * Math.cos(a) * g; dry[1][(i + late + n) % n] += y[i] * Math.sin(a) * g; send[i] += y[i] * g * (0.25 + 0.12 * far); } };
  /** Stretches of song round the loop: [from, to] in seconds. */
  const turns = (sing, rest) => { const out = []; let t = r.of(0, rest[1]); while (t < T - 1.5) { const e = Math.min(T - 0.4, t + r.of(...sing)); out.push([t, e]); t = e + r.of(...rest); } return out; };
  // one rub of the wings: a clean note that swells and slides down a touch
  const rub = (x, at, len, f, g) => { const s = Math.round(at * SR), m = Math.round(len * SR); let ph = r() * TAU; for (let i = 0; i < m; i++) { const u = i / m; ph += TAU * f * (1.012 - 0.03 * u) / SR; x[(s + i) % n] += g * smooth(u / 0.35) * smooth((1 - u) / 0.45) * (Math.sin(ph) + 0.09 * Math.sin(2 * ph) + 0.03 * Math.sin(3 * ph)); } };
  // field crickets: chirps of three or four rubs, two or three chirps a second
  for (const [far, pan, f, pace, rubs] of [[1.4, -0.55, 4350, 0.44, 4], [2.1, 0.6, 4720, 0.37, 3], [3, 0.1, 4530, 0.5, 4], [3.6, -0.85, 4900, 0.41, 3], [4.4, 0.85, 4250, 0.47, 3]]) {
    const x = new Float32Array(n);
    for (const [a, b] of turns([3.5, 9], [1.8, 5])) { let k = 0; for (let t = a; t < b; t += pace * r.of(0.96, 1.05), k++) { const g = Math.min(1, 0.45 + k * 0.2) * r.of(0.85, 1); for (let j = 0; j < rubs; j++) rub(x, t + j * 0.036, 0.021, f * (1 + 0.004 * r.of(-1, 1)), g * [0.6, 0.85, 1, 0.95][j]); } }
    put(x, far, pan);
  }
  // tree crickets from the edge of the wood: a soft, long, purring note
  for (const [far, pan, f, rate] of [[5.5, 0.4, 2950, 41], [7, -0.35, 3180, 46]]) { const x = new Float32Array(n); for (const [a, b] of turns([4, 8], [3, 6])) for (let t = a; t < b; t += 1 / rate) rub(x, t, 0.7 / rate, f, 0.8 * smooth((t - a) / 0.8) * smooth((b - t) / 1)); put(x, far, pan); }
  // grasshoppers: a dry rasp, a run of ticks that quickens
  for (const [far, pan, f] of [[2, 0.25, 7600], [2.8, -0.3, 8700]]) {
    const x = new Float32Array(n), hiss = filter(filter(noise(n, r), 'bp', f, 1.6), 'hp', 4500);
    for (let t = r.of(1, 4); t < T - 2.5; t += r.of(4, 8)) { const len = r.of(0.7, 1.7); for (let u = 0; u < len; u += 0.021 - 0.005 * u / len) { const s = Math.round((t + u) * SR), g = 1.5 * smooth(u / len / 0.45) * smooth((len - u) / 0.12) * r.of(0.75, 1); for (let i = 0; i < 420; i++) x[(s + i) % n] += hiss[(s + i) % n] * g * smooth(i / 50) * Math.exp(-i / 130); } }
    put(x, far, pan);
  }
  return { T, ch: [0, 1].map((c) => { const wet = space(send, place(random(20 + c), { secs: 0.9, early: 16, first: 0.015, last: 0.25, tail: 1, dark: 0.7 })); return filter(dry[c].map((v, i) => v + wet[i]), 'hp', 1500); }) };
};
