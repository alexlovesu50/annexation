// npx tsx assets-src/audio/trailer/make.mts <folder>: the sound of the trailer, as <folder>/trailer.wav. It needs the two songs as
// raw floats, left and right by turns (README.md), in that folder. Everything that is not a song is worked out by code.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { CUT, HIT, PENS, SHOTS_AT, SIGN, SKIP, begins } from '../../../src/client/trailer/cut';
import { FIRST, volley } from '../../../src/client/trailer/world';
const need = createRequire(import.meta.url), { SR, TAU, random, clamp, smooth, noise, filter, wander, space, place } = need('../land/kit.cjs'), { write } = need('../score/wav.cjs');
const dir = process.argv[2], r = random(2027), LONG = 106, N = LONG * SR;
type Pair = [Float32Array, Float32Array];
const bus = (): Pair => [new Float32Array(N), new Float32Array(N)];
const music = bus(), dry = bus(), sends = { hall: new Float32Array(N), field: new Float32Array(N) };
const pan = (p: number) => [Math.cos((p + 1) * Math.PI / 4) * 1.414, Math.sin((p + 1) * Math.PI / 4) * 1.414];
function put(x: Float32Array, t: number, g = 1, p = 0, wet = 0, room: keyof typeof sends = 'field') {
  const o = Math.round(t * SR), [l, h] = pan(p), s = sends[room];
  for (let i = Math.max(0, -o); i < x.length && o + i < N; i++) { const v = x[i] * g; dry[0][o + i] += v * l; dry[1][o + i] += v * h; s[o + i] += v * wet; }
}
function wav(file: string): Pair {
  const b = fs.readFileSync(path.join(dir, file)), d = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), n = d.length / 2, l = new Float32Array(n), h = new Float32Array(n);
  for (let i = 0; i < n; i++) { l[i] = d[i * 2]; h[i] = d[i * 2 + 1]; } return [l, h];
}
/** A stretch of a song: from second `a` of it, laid at `t` for `secs`. `env`: how loud, by the seconds since it began. */
function song(s: Pair, a: number, t: number, secs: number, env: (q: number) => number, open?: (q: number) => number) {
  for (const ch of [0, 1]) {
    let y1 = 0, y2 = 0;
    for (let i = 0, o = Math.round(t * SR), q0 = Math.round(a * SR); i < secs * SR && o + i < N; i++) {
      const q = i / SR, edge = Math.min(1, q / 0.012, (secs - q) / 0.02); let v = s[ch][q0 + i] ?? 0;
      if (open) { const k = 1 - Math.exp(-TAU * open(q) / SR); y1 += (v - y1) * k; y2 += (y1 - y2) * k; v = y2; }
      music[ch][o + i] += v * env(q) * edge;
    }
  }
}
const make = (secs: number, f: (t: number, i: number) => number) => Float32Array.from({ length: Math.round(secs * SR) }, (_, i) => f(i / SR, i));

/** An explosion. `big`: 0 a shell, 1 a city. `far`: 0 beside one, 1 beyond the horizon. */
function boom(big: number, far: number) {
  const secs = 1.6 + big * 3.4, tau = 0.16 + big * 0.55; let a = 0, b = 0, c = 0, ph = 0;
  const grit = new Float32Array(Math.round(secs * SR));   // what comes down again
  for (let k = 0; k < 40 + big * 260; k++) { const at = 0.06 + secs * 0.75 * r() ** 1.8, i = Math.round(at * SR), g = (1 - far) * 0.22 * r() ** 2 * Math.exp(-at * 1.1), d = 12 + r() * 60; for (let j = 0; j < d * 5 && i + j < grit.length; j++) grit[i + j] += g * (r() * 2 - 1) * Math.exp(-j / d); }
  const out = make(secs, (t, i) => {
    const w = r() * 2 - 1, cut = (1 - far * 0.86) * (5200 * Math.exp(-t / 0.045) + 1500 * Math.exp(-t / (tau * 0.7)) + 130), k = 1 - Math.exp(-TAU * cut / SR);
    a += (w - a) * k; b += (a - b) * k; c += (b - c) * Math.min(1, k * 3);
    const roll = Math.exp(-t / tau) + 0.24 * Math.exp(-t / (tau * 3.2)), f = (34 + big * -6) + 74 * Math.exp(-t / 0.07); ph += TAU * f / SR;
    const gain = 5.2 * Math.sqrt(160 / (cut + 90)) + 1.2;   // as it dulls it does not get thin
    const crack = w * Math.exp(-t / 0.009) * 0.9 * (1 - far) ** 2;
    return Math.tanh(1.5 * (c * roll * gain * 1.5 + Math.sin(ph) * 0.85 * Math.exp(-t / (0.2 + big * 0.45)) * smooth(t / 0.006) + crack)) * 0.8 * smooth((secs - t) / 0.5) * smooth(t / (0.001 + far * 0.05)) + grit[i];
  });
  return far > 0.5 ? filter(out, 'lp', 700 - far * 420, 0.6, false) : out;
}
/** Somebody in the hall claps: two cupped hands, each pair of its own pitch. */
function applause(secs: number, people: number) {
  const L = new Float32Array(Math.round(secs * SR)), R = new Float32Array(L.length), rise = 1.0, fall = secs * 0.5;
  for (let p = 0; p < people; p++) {
    const f = r.of(720, 1750), near = r() ** 2.2, kinds = [0, 1, 2].map(() => { const n = Math.round(0.05 * SR), x = make(0.05, (t) => (r() * 2 - 1) * (Math.exp(-t / r.of(0.005, 0.009)) * 0.9 + 0.3 * Math.exp(-t / 0.018)) * smooth(t / 0.0006)), y = filter(x, 'bp', f * r.of(0.94, 1.07), 1.1, false), z = filter(x, 'hp', 2600 + near * 900, 0.7, false); for (let i = 0; i < n; i++) y[i] = y[i] * 1.9 + z[i] * (0.14 + near * 0.28); return y; });
    const every = 1 / r.of(3.3, 5.2), [l, h] = pan(r.of(-0.9, 0.9)), g = 0.018 + near * 0.085, stop = secs - fall * r() ** 1.3;
    for (let t = rise * r() ** 0.8 + r() * 0.2; t < stop; t += every * r.of(0.88, 1.13)) { const o = Math.round(t * SR), x = r.pick(kinds), v = g * r.of(0.65, 1) * smooth((stop - t) / 0.5 + 0.25); for (let i = 0; i < x.length && o + i < L.length; i++) { L[o + i] += x[i] * v * l; R[o + i] += x[i] * v * h; } }
  }
  return [L, R] as Pair;
}
/** A hall of voices cheering, no one of them to be made out. */
function cheer(secs: number) {
  const out = new Float32Array(Math.round(secs * SR));
  for (let k = 0; k < 46; k++) {
    const at = r() * 0.8, len = r.of(0.9, secs * 0.62), f0 = r.pick([r.of(150, 230), r.of(260, 400)]), up = r.of(1.08, 1.35), v = r.of(4.5, 6.5), form = r.of(560, 820); let ph = 0;
    const x = make(len, (t) => { const q = t / len, f = f0 * (1 + (up - 1) * Math.sin(Math.PI * Math.min(1, q * 1.25))) * (1 + 0.013 * Math.sin(TAU * v * t)); ph += f / SR; ph %= 1; return ((ph < 0.34 ? Math.sin(Math.PI * ph / 0.34) ** 2 : 0) - 0.17 + (r() - 0.5) * 0.18) * smooth(q * 5) * smooth((1 - q) * 2.2); });
    const y = filter(x, 'bp', form, 2.2, false), z = filter(x, 'bp', form * 1.75, 3, false), o = Math.round(at * SR), g = r.of(0.3, 1);
    for (let i = 0; i < y.length && o + i < out.length; i++) out[o + i] += (y[i] + z[i] * 0.55) * g;
  }
  return filter(out, 'lp', 2300, 0.6, false);
}
/** A hammer: on wood it knocks (`ring` 0), on a nail or a beam of steel it rings (1). */
function hammer(ring: number) {
  const k = r.of(0.93, 1.08), wood = [172, 318, 540, 905].map((f) => [f * k * r.of(0.98, 1.02), r.of(0.022, 0.05)]), steel = [1420, 2310, 3560, 5180, 7350].map((f, i) => [f * k * r.of(0.99, 1.01), (0.1 - i * 0.014) * r.of(0.8, 1.2)]);
  return make(0.5, (t) => { let v = (r() * 2 - 1) * Math.exp(-t / 0.0022) * (0.5 + ring * 0.25); wood.forEach(([f, d], i) => { v += Math.sin(TAU * f * t) * Math.exp(-t / d) * (0.75 - i * 0.13) * (1 - ring * 0.55); }); steel.forEach(([f, d], i) => { v += Math.sin(TAU * f * t + i) * Math.exp(-t / d) * ring * (0.27 - i * 0.04); }); return v * 0.62 * smooth(t / 0.0005); });
}
/** A hand saw going there and back. */
const saw = (strokes: number, every: number) => { const body = filter(make(strokes * every, (t) => { const s = t / every, q = s % 1, back = Math.floor(s) % 2; return (r() * 2 - 1) * Math.sin(Math.PI * clamp(q / 0.86)) ** 0.7 * (back ? 0.55 : 1) * (0.55 + 0.45 * Math.sin(TAU * (back ? 92 : 124) * t) ** 2); }), 'bp', 2100, 0.8, false); return filter(body, 'hp', 700, 0.7, false); };
/** A sheet of paper torn across. */
const tear = () => { let g = 0; const x = make(0.62, (t) => { if (r() < 0.02 + 0.05 * t) g = r.of(0.35, 1); g *= 0.9965; return (r() * 2 - 1) * g * smooth(t / 0.03) * smooth((0.62 - t) / 0.06) * (0.6 + t); }), y = filter(x, 'bp', 3300, 0.6, false), z = filter(x, 'bp', 900, 0.8, false); return y.map((v: number, i: number) => v * 1.7 + z[i] * 0.5) as Float32Array; };
/** A pen on paper, by the loops of a signature. */
const pen = (secs: number) => { const x = filter(make(secs, (t) => (r() * 2 - 1) * (0.25 + 0.75 * Math.abs(Math.sin(TAU * 3.1 * t + Math.sin(t * 7)))) * smooth(t / 0.03) * smooth((secs - t) / 0.06)), 'bp', 4300, 0.9, false); return filter(x, 'hp', 1900, 0.7, false); };
/** A rocket: lit, and gone by `secs`. `come`: it draws nearer instead. */
function rocket(secs: number, come: boolean) {
  let a = 0, b = 0, low = 0; const shake = wander(Math.round(secs * SR), 7, r);
  return make(secs, (t, i) => { const q = t / secs, near = come ? q ** 2.6 : smooth(t / 0.18) * (1 - q) ** 1.5, cut = 260 + near * 2600, k = 1 - Math.exp(-TAU * cut / SR), w = r() * 2 - 1; a += (w - a) * k; b += (a - b) * k; low += (w - low) * 0.012; return Math.tanh((b * (1.1 + near) + low * 5) * (0.55 + 0.75 * shake[i])) * near * smooth((secs - t) / 0.03); });
}
/** An air-raid siren over the roofs, far off. */
function siren(secs: number) {
  let ph = 0; const x = make(secs, (t) => { const f = 205 + 225 * smooth(t / 2.3) * (1 - 0.35 * smooth((t - 3.3) / 2)); ph += f / SR; ph %= 1; return (Math.tanh(3 * Math.sin(TAU * ph)) * 0.6 + 0.35 * Math.sin(TAU * ph * 1.5)) * smooth(t / 1.2) * smooth((secs - t) / 1.6); });
  return filter(filter(x, 'lp', 1100, 0.6, false), 'hp', 260, 0.7, false);
}
const wind = (secs: number) => { const n = Math.round(secs * SR), x = noise(n, r), a = filter(x, 'bp', 380, 1.4, false), b = filter(x, 'bp', 820, 2.6, false), c = filter(x, 'lp', 190, 0.7, false), g = wander(n, 0.45, r), h = wander(n, 0.7, r); return make(secs, (t, i) => (a[i] * (0.5 + g[i]) + b[i] * h[i] ** 2 * 0.9 + c[i] * 0.8) * smooth(t / 1.6) * smooth((secs - t) / 1.8)); };
const bell = () => { const f = 131; return make(5.5, (t) => [[0.5, 1, 2.4], [1, 0.8, 1.7], [1.19, 0.5, 1.3], [1.5, 0.35, 1], [2, 0.5, 0.9], [2.74, 0.25, 0.5], [3.76, 0.15, 0.3]].reduce((s, [k, g, d]) => s + g * Math.sin(TAU * f * k * t) * Math.exp(-t / d), 0) * 0.3 * smooth(t / 0.004) * smooth((5.5 - t) / 1)); };
const swell = (secs: number) => filter(make(secs, (t) => (r() * 2 - 1) * (t / secs) ** 3.2 * smooth((secs - t) / 0.02)), 'bp', 1500, 0.5, false);   // air drawn in before a blow

// ---- the songs ----
const theme = wav('triumph-title.f32'), clash = wav('ah-ah-ah.f32'), at = (id: Parameters<typeof begins>[0], q = 0) => SKIP + begins(id) + q;
const first = at('promise', FIRST.wait + FIRST.dur), hit = at('strike', HIT);
song(theme, 0, 0.15, first - 0.15, (q) => 1.25 * smooth(q / 0.2), () => 2600);                              // the old world has the same song, heard through a door; the first missile cuts it off
song(clash, 163.17, at('fire', 0.2), 5.4, (q) => 0.62 * smooth(q / 0.1) * (1 - smooth((q - 3.1) / 2.2)), (q) => 9000 * 0.022 ** smooth((q - 2.6) / 1.6) + 60);
song(theme, 0.05, at('speech'), at('news') - at('speech'), (q) => 1.12 - 0.12 * smooth(q / 6));              // and begins again, and grows with the towns
song(clash, 151.147, at('news'), hit - at('news'), () => 0.76);         // it breaks out at once with the front page, on the first beat after its last hush, and does not let go until the city is hit
song(theme, 109.41 - (at('ways') - hit - 0.9), hit + 0.9, 124.3 - 109.41 + at('ways') - hit - 0.9, (q) => 1.05 * smooth(q / 1.2));   // its own ending, with its great chord where the ways to win come up
// ---- the sounds ----
put(rocket(FIRST.dur + FIRST.wait, false), 0.45, 0.34, -0.45, 0.3); put(swell(0.9), first - 0.9, 0.5);
put(siren(5.4), at('promise', 0.4), 0.1, 0.35, 0.5);
put(boom(0.75, 0.12), first, 0.66, 0.08, 0.3);
volley(20).forEach((v, i) => { const t = at('fire', v.wait + v.dur); if (i % 2 === 0) put(rocket(1.5, false), at('fire', v.wait), 0.13, r.of(-0.8, 0.8), 0.2); put(boom(r.of(0.3, 0.8), r.of(0.35, 0.9)), t, r.of(0.16, 0.34), r.of(-0.85, 0.85), 0.35); });
put(wind(6), at('winter', -0.1), 0.95, -0.15, 0.1); put(wind(5.4), at('winter', 0.5), 0.6, 0.5, 0.1); put(bell(), at('winter', 1.5), 0.3, 0.15, 0.7, 'hall');
{ const [l, h] = applause(6.4, 210), t = at('speech', 0.25), o = Math.round(t * SR); for (let i = 0; i < l.length; i++) { dry[0][o + i] += l[i] * 0.85; dry[1][o + i] += h[i] * 0.85; sends.hall[o + i] += (l[i] + h[i]) * 0.22; } put(cheer(4.2), t + 0.3, 0.07, -0.2, 0.5, 'hall'); put(cheer(3.6), t + 1, 0.05, 0.4, 0.5, 'hall'); }
/** Work on a building site, in time with the song: `beat0` is a beat of it. Each worker has a place and a rhythm of eighths. */
function works(from: number, to: number, beat0: number, g: number, crew: [number, number, string][]) {
  const e = 60 / 117.5 / 2; crew.forEach(([p, ring, beat], w) => { let k = Math.ceil((from - beat0) / e); for (; beat0 + k * e < to; k++) { const b = beat[((k % beat.length) + beat.length) % beat.length], t = beat0 + k * e, in0 = from + w * 0.55; if (b === '.' || t < in0) continue; put(hammer(b === 'x' ? ring : ring * 0.25), t + r.of(-0.008, 0.008), g * (b === 'x' ? 1 : 0.72) * r.of(0.8, 1) * smooth((to - t) / 0.9 + 0.2), p, 0.16); } });
}
works(at('build', 0.9), at('rate', 0.3), at('speech') + 0.279 - 0.05, 0.42, [[-0.35, 0.3, 'ox.ox...'], [0.5, 0.95, '..x...xx']]);
put(rocket(3.4, false), at('science', 0.35), 0.2, 0.2, 0.3);
for (const q of PENS) put(pen(0.85), at('talk', SIGN + q), 0.2, q > 1 ? 0.35 : -0.35, 0.08, 'hall');
put(tear(), at('news', -0.12), 0.75, 0, 0.2, 'hall'); put(boom(0.25, 0.3), at('news', 0.12), 0.4, 0, 0.3);
put(rocket(2.2, false), at('again', 0.3), 0.5, -0.5, 0.35); put(rocket(hit - at('strike', -0.3), true), at('strike', -0.3), 0.62, 0.1, 0.2); put(swell(1.1), hit - 1.1, 0.5);
put(boom(1, 0), hit, 0.85, 0, 0.3); put(boom(0.9, 0.55), hit + 0.22, 0.3, -0.5, 0.4); put(boom(0.7, 0.8), hit + 0.75, 0.24, 0.5, 0.4);
const mend = at('ways') - 109.41 + 98.449;   // a beat of the song as it lies here
works(at('heal', 0.9), at('ways', 1.2), mend, 0.85, [[-0.45, 0.35, 'ox.ox...'], [0.4, 0.95, '..x.x.xx'], [0.05, 0.7, 'x...o.x.'], [-0.8, 0.15, '.o.o..ox']]);
put(saw(7, 0.255), at('heal', 1.7), 0.2, 0.7, 0.15); put(saw(6, 0.255), at('heal', 3.9), 0.15, -0.7, 0.15);
// ---- singly, for the fight itself ----
put(boom(0.16, 0.05), SHOTS_AT.gun[0], 0.8, 0, 0.3); put(boom(0.2, 0.3), SHOTS_AT.gun2[0], 0.8, 0, 0.35); put(boom(0.5, 0.05), SHOTS_AT.blast[0], 0.9, 0, 0.3);
for (let i = 0; i < 4; i++) put(filter(make(0.12, (t) => (r() * 2 - 1) * Math.exp(-t / 0.011)), 'bp', 1500, 0.6, false), SHOTS_AT.rifle[0] + i * 0.105, 2.2, 0, 0.3);

// the song gives way to a blow and comes back
const duck = new Float32Array(N).fill(1); for (const [t, k, s] of [[first, 0.2, 2], [hit, 0.1, 2.2], [at('news', 0.12), 0.8, 0.4]]) for (let i = 0; i < s * SR; i++) { const o = Math.round(t * SR) + i; duck[o] = Math.min(duck[o], k + (1 - k) * smooth(i / s / SR)); }
const rooms = { hall: [random(5), random(6)].map((q) => place(q, { secs: 2.4, early: 14, first: 0.012, last: 0.09, tail: 0.5, dark: 0.45 })), field: [random(7), random(8)].map((q) => place(q, { secs: 3, early: 5, first: 0.05, last: 0.35, tail: 0.5, dark: 0.16 })) };
const out = [0, 1].map((ch) => { const h = space(sends.hall, rooms.hall[ch], true), f = space(sends.field, rooms.field[ch], true); return make(LONG, (_, i) => { const v = (music[ch][i] * duck[i] + dry[ch][i] + (h[i] + f[i]) * 0.9) * 0.9, m = Math.abs(v); return m < 0.6 ? v : Math.sign(v) * (0.6 + 0.35 * Math.tanh((m - 0.6) / 0.35)); }); });
write(path.join(dir, 'trailer.wav'), out[0], out[1], SR);
// what it comes to, second by second
const db = (x: Pair | Float32Array[], t: number) => { let e = 0; for (let i = t * SR; i < (t + 1) * SR; i++) e += x[0][i] ** 2 + x[1][i] ** 2; return Math.round(10 * Math.log10(e / 2 / SR + 1e-9)); };
for (const [id, s] of CUT) { const a = Math.round(begins(id)), n = Math.max(1, Math.round(s)); console.log(id.padEnd(8), begins(id).toFixed(1).padStart(5), ' all', Array.from({ length: n }, (_, k) => db(out, a + k)).join(' '), ' song', Array.from({ length: n }, (_, k) => db(music, a + k)).join(' '), ' sounds', Array.from({ length: n }, (_, k) => db(dry, a + k)).join(' ')); }
console.log('singles', Object.entries(SHOTS_AT).map(([k, [t]]) => k + ' ' + db(out, t)).join(', '), 'bad', out.reduce((s, x) => s + x.filter((v) => !Number.isFinite(v)).length, 0), 'peak', Math.max(...out.map((x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0))).toFixed(2));
process.exit(0);
