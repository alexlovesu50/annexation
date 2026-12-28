// Draws earth.glsl tile by tile into real light values, then develops it like a photograph: a soft glow, exposure, film curve.
(async () => {
  const S = window.SHOT, say = (u, b, h) => fetch(u, { method: 'POST', body: b, headers: h });
  try {
    const W = Math.round(S.w * S.scale), H = Math.round(S.h * S.scale), T = 160, AA = S.scale >= .7 ? 3 : 2;
    const c = document.createElement('canvas'); c.width = c.height = T; const g = c.getContext('webgl2', { antialias: false }); g.getExtension('EXT_color_buffer_float');
    const mk = (t, s) => { const x = g.createShader(t); g.shaderSource(x, '#version 300 es\n' + s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(x)); return x; };
    const p = g.createProgram(); g.attachShader(p, mk(g.VERTEX_SHADER, 'void main(){vec2 v=vec2(gl_VertexID%2,gl_VertexID/2)*4.-1.;gl_Position=vec4(v,0.,1.);}')); g.attachShader(p, mk(g.FRAGMENT_SHADER, `#define AA ${AA}\n` + await (await fetch('/earth.glsl')).text())); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p)); g.useProgram(p);
    const u = (n) => g.getUniformLocation(p, n);
    for (const [i, n, f] of [[0, 'uDay', 'color'], [1, 'uNight', 'night']]) { const im = await createImageBitmap(await (await fetch(`/earth/${f}.jpg`)).blob()); g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, g.createTexture()); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, im); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.REPEAT); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); g.uniform1i(u(n), i); }
    g.activeTexture(g.TEXTURE2); const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA32F, T, T); g.bindFramebuffer(g.FRAMEBUFFER, g.createFramebuffer()); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); g.viewport(0, 0, T, T);
    // the earth turned so that (lon, lat) faces us, leaning by `roll`
    const r = Math.PI / 180, lo = S.lon * r, la = S.lat * r, ro = (S.roll || 0) * r, z = [Math.sin(lo) * Math.cos(la), Math.sin(la), Math.cos(lo) * Math.cos(la)], x0 = [Math.cos(lo), 0, -Math.sin(lo)], y0 = [z[1] * x0[2] - z[2] * x0[1], z[2] * x0[0] - z[0] * x0[2], z[0] * x0[1] - z[1] * x0[0]];
    const x = x0.map((v, i) => v * Math.cos(ro) + y0[i] * Math.sin(ro)), y = y0.map((v, i) => v * Math.cos(ro) - x0[i] * Math.sin(ro)); g.uniformMatrix3fv(u('uTurn'), false, [...x, ...y, ...z]);
    g.uniform2f(u('uRes'), W, H); g.uniform2f(u('uMid'), S.mid[0] * W, (1 - S.mid[1]) * H); g.uniform1f(u('uR'), S.r * H); g.uniform1f(u('uDist'), S.dist || 6); g.uniform3f(u('uSun'), ...S.sun); g.uniform3f(u('uWind'), ...S.wind);
    const F = new Float32Array(W * H * 3), b = new Float32Array(T * T * 4);
    for (let y = 0; y < H; y += T) for (let x = 0; x < W; x += T) { g.uniform2f(u('uOff'), x, y); g.drawArrays(g.TRIANGLES, 0, 3); g.readPixels(0, 0, T, T, g.RGBA, g.FLOAT, b);
      for (let j = 0; j < T && y + j < H; j++) for (let i = 0; i < T && x + i < W; i++) { const a = ((H - 1 - y - j) * W + x + i) * 3, q = (j * T + i) * 4; F[a] = b[q]; F[a + 1] = b[q + 1]; F[a + 2] = b[q + 2]; } }
    // the glow of bright parts, wide and narrow
    const blur = (src, rad) => { let a = src, o = new Float32Array(src.length); const R = Math.max(1, Math.round(rad)); for (let n = 0; n < 3; n++) for (const [st, len, other, os] of [[3, W, H, W * 3], [W * 3, H, W, 3]]) { for (let l = 0; l < other; l++) for (let k = 0; k < 3; k++) { const at = l * os + k; let s = 0; for (let i = -R; i <= R; i++) s += a[at + Math.min(len - 1, Math.max(0, i)) * st]; for (let i = 0; i < len; i++) { o[at + i * st] = s / (2 * R + 1); s += a[at + Math.min(len - 1, i + R + 1) * st] - a[at + Math.max(0, i - R) * st]; } } [a, o] = [o, a === src ? new Float32Array(src.length) : a]; } return a; };
    const hot = F.map((v) => Math.min(6, Math.max(0, v - .75))), g1 = blur(hot, H * .004), g2 = blur(hot, H * .02), g3 = blur(F.map((v) => Math.min(v, 4)), H * .055);
    const o = new OffscreenCanvas(W, H), d = o.getContext('2d'), im = d.createImageData(W, H), film = (v) => { v *= .62 * (S.gain || 1); return Math.min(1, Math.max(0, v * (2.51 * v + .03) / (v * (2.43 * v + .59) + .14))); };
    for (let i = 0; i < W * H; i++) { const q = [0, 1, 2].map((k) => film(F[i * 3 + k] + g1[i * 3 + k] * .35 + g2[i * 3 + k] * .28 + g3[i * 3 + k] * .05)), l = q[0] * .3 + q[1] * .59 + q[2] * .11, n = (Math.random() + Math.random() - 1) * 1.1; for (let k = 0; k < 3; k++) im.data[i * 4 + k] = 255 * Math.pow(Math.min(1, Math.max(0, l + (q[k] - l) * 1.1)), 1 / 2.2) + n; im.data[i * 4 + 3] = 255; }
    d.putImageData(im, 0, 0); await say('/' + S.name + (S.scale < 1 ? '.png' : '.webp'), await o.convertToBlob(S.scale < 1 ? { type: 'image/png' } : { type: 'image/webp', quality: .86 }), { 'x-last': 1 });
  } catch (e) { say('/fail', String(e.stack || e)); }
})();
