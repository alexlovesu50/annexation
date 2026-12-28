// The meadow's edge right in front: blades and wild flowers painted over the bottom of the picture, a little out of focus.
window.foreground = (d, W, H, S) => {
  let s = 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, tall = H > W, u = H / 1080 * (tall ? .62 : 1), dusk = S.dusk;
  const mix = (a, b, t) => a.map((x, i) => Math.round(x + (b[i] - x) * t)), css = (c, a = 1) => `rgba(${c},${a})`;
  const low = dusk ? [30, 30, 20] : [26, 46, 14], mid = dusk ? [92, 78, 36] : [82, 118, 36], tip = dusk ? [236, 176, 92] : [196, 214, 104];
  const edge = (x) => H * (tall ? .962 : .925) + Math.sin(x / W * 5.1 + 1) * 16 * u - 58 * u * Math.pow(Math.abs(x / W - .5) * 2, 2.2);
  const layer = (blur, n, len, from, light) => { const c = new OffscreenCanvas(W, H), g = c.getContext('2d'); g.lineCap = 'round';
    for (let i = 0; i < n; i++) { const x = r() * W * 1.04 - W * .02, y0 = edge(x) + from * u + r() * 120 * u, L = len * u * (.45 + .75 * r()), lean = (r() - .42) * L * .75, w = (1.5 + 3 * r()) * u;
      const gr = g.createLinearGradient(x, y0, x + lean, y0 - L), k = r(); gr.addColorStop(0, css(low)); gr.addColorStop(.45, css(mix(low, mid, .55 + .45 * k))); gr.addColorStop(1, css(mix(mid, tip, light * (.35 + .65 * k))));
      g.fillStyle = gr; g.beginPath(); g.moveTo(x - w, y0); g.quadraticCurveTo(x - w * .6 + lean * .25, y0 - L * .6, x + lean, y0 - L); g.quadraticCurveTo(x + w * .6 + lean * .25, y0 - L * .55, x + w, y0); g.fill(); }
    return { g, put: () => { d.filter = blur ? `blur(${blur * u}px)` : 'none'; d.drawImage(c, 0, 0); d.filter = 'none'; } }; };
  const flower = (g, x, y, z, kind) => { const sh = dusk ? .82 : 1, C = (c) => css(c.map((v) => Math.round(v * sh)));
    g.strokeStyle = css(mix(low, mid, .7)); g.lineWidth = 1.8 * u; g.beginPath(); g.moveTo(x + (r() - .5) * 18 * u, y + 95 * u); g.quadraticCurveTo(x, y + 45 * u, x, y); g.stroke();
    if (kind === 0) { g.fillStyle = C([250, 246, 234]); for (let k = 0; k < 11; k++) { const a = k / 11 * 6.283 + .2; g.beginPath(); g.ellipse(x + Math.cos(a) * z * .62, y + Math.sin(a) * z * .40, z * .42, z * .15, Math.atan2(Math.sin(a) * .65, Math.cos(a)), 0, 7); g.fill(); } g.fillStyle = C([236, 180, 40]); g.beginPath(); g.ellipse(x, y, z * .28, z * .20, 0, 0, 7); g.fill(); }
    else if (kind === 1) { for (const [a, b, c, q] of [[-.36, .06, .56, [176, 30, 22]], [.36, .04, .56, [198, 40, 26]], [0, -.10, .66, [222, 58, 34]], [.02, .16, .54, [206, 46, 28]]]) { g.fillStyle = C(q); g.beginPath(); g.ellipse(x + a * z, y + b * z, c * z, c * z * .74, a * .8, 0, 7); g.fill(); } g.fillStyle = C([46, 18, 24]); g.beginPath(); g.ellipse(x, y + .06 * z, z * .16, z * .12, 0, 0, 7); g.fill(); }
    else { g.fillStyle = C([92, 104, 206]); for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283; g.beginPath(); g.ellipse(x + Math.cos(a) * z * .42, y + Math.sin(a) * z * .30, z * .30, z * .14, a, 0, 7); g.fill(); } g.fillStyle = C([64, 58, 150]); g.beginPath(); g.arc(x, y, z * .18, 0, 7); g.fill(); } };
  const n = W / u; let a = layer(1.1, n * 1.7, 74, 34, .8); for (let i = 0; i < n / 74; i++) { const x = r() * W; flower(a.g, x, edge(x) - (8 + 44 * r()) * u, (8 + 5 * r()) * u, r() < .5 ? 0 : r() < .55 ? 1 : 2); } a.put();
  a = layer(2.6, n * 1.1, 112, 84, 1); for (let i = 0; i < n / 210; i++) { const x = (r() < .5 ? r() * .34 : 1 - r() * .34) * W; flower(a.g, x, edge(x) - (4 + 40 * r()) * u, (15 + 8 * r()) * u, i % 3 === 0 ? 0 : 1); } a.put();
};
