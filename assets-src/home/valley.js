// Draws valley.glsl tile by tile (so the graphics driver never waits too long), four points to a pixel, then the grass in front.
(async () => {
  const S = window.SHOT, say = (u, b, h) => fetch(u, { method: 'POST', body: b, headers: h });
  try {
    const AA = S.scale >= .7 ? 2 : 1, W = Math.round(S.w * S.scale), H = Math.round(S.h * S.scale), w = W * AA, h = H * AA, T = 96;
    const c = document.createElement('canvas'); c.width = c.height = T; const g = c.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false });
    const info = g.getExtension('WEBGL_debug_renderer_info'); await say('/log', info ? g.getParameter(info.UNMASKED_RENDERER_WEBGL) : '?');
    const src = await (await fetch('/valley.glsl')).text();
    const mk = (t, s) => { const x = g.createShader(t); g.shaderSource(x, '#version 300 es\n' + s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(x)); return x; };
    const prog = (pre) => { const p = g.createProgram(); g.attachShader(p, mk(g.VERTEX_SHADER, 'void main(){vec2 v=vec2(gl_VertexID%2,gl_VertexID/2)*4.-1.;gl_Position=vec4(v,0.,1.);}')); g.attachShader(p, mk(g.FRAGMENT_SHADER, pre + src)); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p)); return p; };
    g.getExtension('EXT_color_buffer_float'); g.getExtension('OES_texture_float_linear');
    const plan = prog('#define PLAN\n'); g.useProgram(plan);
    const pic = (unit, W, H, fmt, f, soft) => { const t = g.createTexture(); g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, 1, fmt, W, H); for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, soft ? g.LINEAR : g.NEAREST); for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE);
      const fb = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, fb); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); g.viewport(0, 0, W, H); g.uniform2f(g.getUniformLocation(plan, 'uRes'), W, H); g.drawArrays(g.TRIANGLES, 0, 3); g.finish(); g.bindFramebuffer(g.FRAMEBUFFER, null); };
    pic(2, 340, 330, g.RGBA32F, 0, false); pic(1, 4096, 4096, g.R32F, 0, true); g.viewport(0, 0, T, T);
    const p = prog(''); g.useProgram(p); g.uniform1i(g.getUniformLocation(p, 'uLand'), 1); g.uniform1i(g.getUniformLocation(p, 'uWood'), 2);
    await say('/log', 'compiled ' + (performance.now() / 1000).toFixed(1) + 's'); g.useProgram(p); const u = (n) => g.getUniformLocation(p, n); g.uniform2f(u('uRes'), w, h); g.uniform1f(u('uFov'), S.fov); g.uniform1f(u('uYaw'), S.yaw); g.uniform1f(u('uPitch'), S.pitch); g.uniform1f(u('uDusk'), S.dusk); g.uniform1f(u('uShiftX'), S.x); g.uniform3f(u('uSun'), ...S.sun);
    const big = new OffscreenCanvas(w, h), b = big.getContext('2d'), px = new Uint8Array(4);
    for (let y = 0; y < h; y += T) for (let x = 0; x < w; x += T) { g.uniform2f(u('uOff'), x, h - y - T); g.drawArrays(g.TRIANGLES, 0, 3); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); b.drawImage(c, x, y); if (x + T >= w) say('/log', y + '/' + h + ' ' + (performance.now() / 1000).toFixed(1) + 's'); }
    const o = new OffscreenCanvas(W, H), d = o.getContext('2d'); d.imageSmoothingQuality = 'high'; d.drawImage(big, 0, 0, W, H);
    if (window.foreground) window.foreground(d, W, H, S);
    await say('/' + S.name + (S.scale < 1 ? '.png' : '.webp'), await o.convertToBlob(S.scale < 1 ? { type: 'image/png' } : { type: 'image/webp', quality: .84 }), { 'x-last': 1 });
  } catch (e) { say('/fail', String(e.stack || e)); }
})();
