// node make.cjs <surf|grove|meadow|waste|square|ships|birds|street> <folder>: writes <name>.wav, and for the single sounds <name>.json with where each lies.
// Loops carry half a second of themselves before and after, so what an encoder does to the ends is never heard.
const fs = require('fs'), path = require('path'), { SR, level, loud, rms } = require('./kit.cjs'), { write } = require('../score/wav.cjs');
const [name, dir] = process.argv.slice(2), all = { ...require('./nature.cjs'), ...require('./town.cjs'), ...require('./sea.cjs'), ...require('./insects.cjs') }, made = all[name]();
if (Array.isArray(made)) {
  let n = Math.round(0.1 * SR); const at = [];
  for (const m of made) { let y = m[1], end = y.length; while (end > 1 && Math.abs(y[end - 1]) < 0.0012) end--; const f = Math.min(end, 3000); m[1] = y = y.slice(0, end); for (let i = 0; i < f; i++) y[end - 1 - i] *= i / f; at.push([m[0], +(n / SR).toFixed(3), +(end / SR).toFixed(3)]); n += end + Math.round(0.12 * SR); }
  const x = new Float32Array(n); made.forEach(([, y], i) => x.set(y, Math.round(at[i][1] * SR)));
  write(path.join(dir, name + '.wav'), x, x, SR); fs.writeFileSync(path.join(dir, name + '.json'), JSON.stringify(at)); console.log(name, (n / SR).toFixed(1) + 's', JSON.stringify(at));
} else {
  const ch = level(made.ch, -20), n = ch[0].length, pad = SR / 2, wide = ch.map((x) => { const y = new Float32Array(n + pad * 2); for (let i = 0; i < y.length; i++) y[i] = x[(i - pad + n) % n]; return y; });
  let p = 0, bad = 0; for (const x of ch) for (const v of x) { if (!Number.isFinite(v)) bad++; p = Math.max(p, Math.abs(v)); }
  write(path.join(dir, name + '.wav'), wide[0], wide[1], SR); console.log(name, made.T + 's', 'loud', loud(ch).toFixed(1), 'rms', (20 * Math.log10(rms(ch))).toFixed(1), 'peak', p.toFixed(2), 'bad', bad);
}
