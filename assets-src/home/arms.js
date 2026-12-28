// The three coats of arms on the home screen: enamel and gold struck in relief. Each charge is drawn flat, turned into a
// height map (distance from its edge), then lit like metal. One picture per shield, 384 x 456, clear around the shield.
(async () => {
  const S = window.SHOT, say = (u, b, h) => fetch(u, { method: 'POST', body: b, headers: h });
  try {
    const K = 2, W = 384 * K, H = 456 * K, P = (s) => new Path2D(s);
    // drawn on a 100 x 118 field
    const SHIELD = 'M8 7C22 9 36 8 50 3C64 8 78 9 92 7C95 40 95 60 86 78C78 94 64 105 50 113C36 105 22 94 14 78C5 60 5 40 8 7Z';
    const G = (w) => ({ stroke: w });
    const star = (x, y, r, k = .42) => { let s = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * k : r; s += (i ? 'L' : 'M') + (x + q * Math.cos(a)).toFixed(2) + ' ' + (y + q * Math.sin(a)).toFixed(2); } return s + 'Z'; };
    const NIGHT = [[24, 38, 66], [44, 66, 104]];   // one enamel for all: the blue of the castle's roofs
    const ARMS = {
      // a castle with an open gate: a realm to found
      found: { a: NIGHT[0], b: NIGHT[1], gold: [
        ['M24 86L24 50L21 50L21 40L26 40L26 44L30 44L30 40L35 40L35 44L38 44L38 50L38 86Z'], ['M76 86L76 50L79 50L79 40L74 40L74 44L70 44L70 40L65 40L65 44L62 44L62 50L62 86Z'],
        ['M38 86L38 56L42 56L42 60L47 60L47 56L53 56L53 60L58 60L58 56L62 56L62 86Z'], ['M41 57L41 36L38 36L38 26L43 26L43 30L47.500 30L47.500 26L52.500 26L52.500 30L57 30L57 26L62 26L62 36L59 36L59 57Z'], ['M50 27L50 14', G(1.800)], ['M50.500 14L62 17.500L50.500 21Z']],
        cut: [['M44.500 86L44.500 74C44.500 66 55.500 66 55.500 74L55.500 86Z'], ['M50 40L50 48', G(3)], ['M30 56L30 64', G(3)], ['M70 56L70 64', G(3)]] },
      // two keys crossed: a door a friend has opened
      join: { a: NIGHT[0], b: NIGHT[1], gold: [
        ['M34 34L70 86', G(5.500)], ['M62 79L70.500 73.200L73.500 77.500L70.500 79.600L73 83.200L69 86L71 89L66.500 91Z'], ['M29 20C38 14 46 22 41 31C46 37 38 46 31 41C22 46 14 38 20 31C15 23 22 15 29 20Z']],
        silver: [['M66 34L30 86', G(5.500)], ['M38 79L29.500 73.200L26.500 77.500L29.500 79.600L27 83.200L31 86L29 89L33.500 91Z'], ['M71 20C62 14 54 22 59 31C54 37 62 46 69 41C78 46 86 38 80 31C85 23 78 15 71 20Z']],
        cut: [['M30.300 26.600a4.200 4.200 0 1 0 .1 0Z'], ['M69.700 26.600a4.200 4.200 0 1 0 .1 0Z']] },
      // an open book beneath three stars, as universities bear it
      learn: { a: NIGHT[0], b: NIGHT[1], silver: [
        ['M49 47C41 40 28 40 19 44L19 80C28 76 41 77 49 84Z'], ['M51 47C59 40 72 40 81 44L81 80C72 76 59 77 51 84Z']], gold: [[star(50, 25, 9.500)], [star(27, 27, 6)], [star(73, 27, 6)], ['M16 47L16 85C28 81 40 82 50 89C60 82 72 81 84 85L84 47', G(3)]],
        cut: [52, 59, 66, 73].flatMap((y) => [[`M24 ${y - 2}C31 ${y - 4.500} 38 ${y - 4} 44 ${y}`, G(1.500)], [`M76 ${y - 2}C69 ${y - 4.500} 62 ${y - 4} 56 ${y}`, G(1.500)]]) },
    };
    const canvas = () => { const c = new OffscreenCanvas(W, H), g = c.getContext('2d', { willReadFrequently: true }); g.setTransform(K * 3.840 * .94, 0, 0, K * 3.840 * .94, K * 384 * .03, K * 6); g.lineCap = 'round'; g.lineJoin = 'round'; return g; };
    const mask = (list, scale) => { const g = canvas(); if (scale) { g.translate(50, 55); g.scale(scale, scale); g.translate(-50, -55); } g.fillStyle = g.strokeStyle = '#fff'; for (const [s, o] of list ?? []) if (o) { g.lineWidth = o.stroke; g.stroke(P(s)); } else g.fill(P(s)); const d = g.getImageData(0, 0, W, H).data, a = new Float32Array(W * H); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] / 255; return a; };
    // distance inside a shape (exact, two passes of parabolas)
    const inside = (m) => { const INF = 1e12, f = new Float64Array(W * H); for (let i = 0; i < f.length; i++) f[i] = m[i] > .5 ? INF : 0; const n = Math.max(W, H), v = new Int32Array(n), z = new Float64Array(n + 1), l = new Float64Array(n), d = new Float64Array(n);
      const one = (len) => { let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 1; q < len; q++) { let s; do { const r = v[k]; s = (l[q] + q * q - l[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; } k = 0; for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) ** 2 + l[v[k]]; } };
      for (let x = 0; x < W; x++) { for (let y = 0; y < H; y++) l[y] = f[y * W + x]; one(H); for (let y = 0; y < H; y++) f[y * W + x] = d[y]; } for (let y = 0; y < H; y++) { for (let x = 0; x < W; x++) l[x] = f[y * W + x]; one(W); for (let x = 0; x < W; x++) f[y * W + x] = d[x]; }
      const o = new Float32Array(W * H); for (let i = 0; i < o.length; i++) o[i] = Math.sqrt(f[i]); return o; };
    const soft = (a, r) => { const b = new Float32Array(a.length), n = 2 * r + 1; for (let pass = 0; pass < 2; pass++) { for (let y = 0; y < H; y++) { let s = 0; for (let x = -r; x < W; x++) { if (x + r < W) s += a[y * W + x + r]; if (x - r - 1 >= 0) s -= a[y * W + x - r - 1]; if (x >= 0) b[y * W + x] = s / n; } } for (let x = 0; x < W; x++) { let s = 0; for (let y = -r; y < H; y++) { if (y + r < H) s += b[(y + r) * W + x]; if (y - r - 1 >= 0) s -= b[(y - r - 1) * W + x]; if (y >= 0) a[y * W + x] = s / n; } } } return a; };
    const dome = (t) => Math.sqrt(Math.max(0, 1 - (1 - Math.min(t, 1)) ** 2));
    let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const grain = new Float32Array(W * H).map(() => rnd() - .5); soft(grain, 2); const wide = new Float32Array(W * H).map(() => rnd() - .5); soft(wide, 14);
    const names = Object.keys(ARMS); let done = 0;
    const body = mask([[SHIELD]]), db = inside(body);
    for (const name of names) {
      const A = ARMS[name], fit = .80, gold = mask(A.gold, fit), silver = mask(A.silver, fit), cut = mask(A.cut, fit), sand = mask(A.sand, fit), any = gold.map((v, i) => Math.max(v, silver[i]));
      const dg = inside(gold), ds = inside(silver), dc = inside(cut), h = new Float32Array(W * H), R = 11 * K, IN = 4 * K;
      const field = new Float32Array(W * H), rim = new Float32Array(W * H);
      for (let i = 0; i < h.length; i++) { const d = db[i]; if (d <= 0) continue; const x = i % W, y = (i / W) | 0; rim[i] = d < R ? 1 : 0;
        const belly = 15 * K * dome(d / (W * .42)); let z = belly; if (d < R) z += 5.500 * K * dome(Math.min(d, R - d) / (R * .5)); else if (d < R + IN) z -= 1.200 * K; else if (d < R + IN + 2.200 * K) { z += 1.600 * K * dome(Math.min(d - R - IN, R + IN + 2.200 * K - d) / (1.100 * K)); rim[i] = 1; }
        const c = any[i] > .5; if (c) { z += 2.200 * K + 5.200 * K * dome((gold[i] > .5 ? dg[i] : ds[i]) / (9 * K)); if (cut[i] > .5) z -= 3.200 * K * Math.min(1, dc[i] / (1.600 * K)); } else if (!rim[i]) { const u = (x / K + y / K) / 15, v = (x / K - y / K) / 15; z += .34 * K * Math.max(0, Math.cos(u * 6.283) * Math.cos(v * 6.283)); }   // the field is chased with small diamonds
        h[i] = z + grain[i] * .8 + wide[i] * 5; }
      const hs = soft(Float32Array.from(h), 1), oc = soft(Float32Array.from(h), 9 * K);
      const g = new OffscreenCanvas(W, H), c2 = g.getContext('2d'), im = c2.createImageData(W, H), o = im.data, L = [-.50, -.62, .60], ll = Math.hypot(...L), lx = L[0] / ll, ly = L[1] / ll, lz = L[2] / ll;
      // what the metal mirrors: bright sky above, warm meadow below, a dark band of woods between
      const env = (nx, ny, nz) => { const ry = 2 * nz * ny, rx = 2 * nz * nx, t = -ry * .8 - rx * .25; const s = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }; const up = s(-.02, .55, t), dn = s(-.05, -.7, t); return .11 + 1.10 * up + .30 * dn + .75 * s(.55, .80, t) * s(1.05, .85, t); };
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x, al = body[i]; if (al <= 0) continue; let nx = -(hs[i + 1] - hs[i - 1]) * .5, ny = -(hs[i + W] - hs[i - W]) * .5; const l = Math.hypot(nx, ny, 1); nx /= l; ny /= l; const nz = 1 / l;
        const df = Math.max(0, nx * lx + ny * ly + nz * lz), hx = lx, hy = ly, hz = lz + 1, hl = Math.hypot(hx, hy, hz), nh = Math.max(0, (nx * hx + ny * hy + nz * hz) / hl), e = env(nx, ny, nz), ao = Math.min(1, Math.max(.32, 1 + (h[i] - oc[i]) / (10 * K)));
        const met = rim[i] ? 1 : any[i] > .5 ? 1 : 0, sil = !rim[i] && silver[i] > .5 && !(gold[i] > .5); let r, gg, b;
        if (met) { let F = sil ? [.70, .72, .77] : [.94, .60, .22]; if (sil && A.sand && sand[i] > .5) F = [1., .58, .16]; const k = (cut[i] > .5 && !rim[i] ? .34 : 1) * ao, q = e * .78 + df * .30, sp = Math.pow(nh, 60) * .9 + Math.pow(nh, 12) * .16; r = F[0] * (q * k + sp); gg = F[1] * (q * k + sp); b = F[2] * (q * k + sp * 1.1); if (cut[i] > .5 && !rim[i] && !sil) { r *= .75; gg *= .62; b *= .55; } }
        else { const v = (y / H), t = .5 + .5 * Math.sin(v * 3), C = A.a.map((q, j) => q + (A.b[j] - q) * (1 - v)); let m = 1; if (A.split) { const w = Math.sin(x / K / 26) * 5 * K, base = H * .69 + w; const s = (y - base) / (15 * K); if (s > 0) m = (Math.floor(s) % 2 === 0) ? 1.75 : .92; } const lin = C.map((q) => Math.pow(q / 255, 2.2) * m), q = (.34 + .95 * df) * ao, gl = Math.pow(nh, 90) * .55 + Math.pow(nh, 14) * .07 + .035 * e * e; r = lin[0] * q * 1.5 + gl; gg = lin[1] * q * 1.5 + gl; b = lin[2] * q * 1.5 + gl; }
        const tone = (v) => { v = Math.max(0, v * .92); v = v * (2.51 * v + .03) / (v * (2.43 * v + .59) + .14); return 255 * Math.pow(Math.min(1, v), 1 / 2.2); };
        o[i * 4] = tone(r); o[i * 4 + 1] = tone(gg); o[i * 4 + 2] = tone(b); o[i * 4 + 3] = 255 * al; }
      c2.putImageData(im, 0, 0);
      const f = new OffscreenCanvas(384, 456), z = f.getContext('2d'); z.imageSmoothingQuality = 'high'; z.drawImage(g, 0, 0, 384, 456);
      if (S.sheet) { window.sheet ??= new OffscreenCanvas(384 * 3, 456); const q = window.sheet.getContext('2d'); if (!done) { q.fillStyle = '#7f9a58'; q.fillRect(0, 0, 2000, 2000); } q.drawImage(f, 384 * (done % 3), 456 * Math.floor(done / 3)); done++; if (done === names.length) await say('/arms-sheet.png', await window.sheet.convertToBlob({ type: 'image/png' }), { 'x-last': 1 }); }
      else { done++; await say('/arms-' + name + '.webp', await f.convertToBlob({ type: 'image/webp', quality: .88 }), done === names.length ? { 'x-last': 1 } : {}); }
    }
  } catch (e) { say('/fail', String(e.stack || e)); }
})();
