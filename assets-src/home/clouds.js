// Draws the weather of earth.glsl over the whole Earth as one flat map: the turning globe on the home screen wears it.
(async () => {
  const S = window.SHOT, say = (u, b, h) => fetch(u, { method: 'POST', body: b, headers: h });
  try {
    const W = S.w, H = S.h, T = 256, c = document.createElement('canvas'); c.width = c.height = T; const g = c.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true });
    const mk = (t, s) => { const x = g.createShader(t); g.shaderSource(x, '#version 300 es\n' + s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(x)); return x; };
    const src = (await (await fetch('/earth.glsl')).text()).split('vec3 sunlight(')[0] + `
      vec3 at(vec2 p) { float lo = (p.x / uRes.x - .5) * 2. * PI, la = (.5 - p.y / uRes.y) * PI; return vec3(sin(lo) * cos(la), sin(la), cos(lo) * cos(la)); }
      void main() { vec2 p = vec2(gl_FragCoord.x, ${T}. - gl_FragCoord.y) + uOff; float s = 0.; for (int i = 0; i < 4; i++) s += cloud(at(p + vec2(i % 2, i / 2) * .5 - .25), 7); o = vec4(vec3(s * .25), 1); }`;
    const p = g.createProgram(); g.attachShader(p, mk(g.VERTEX_SHADER, 'void main(){vec2 v=vec2(gl_VertexID%2,gl_VertexID/2)*4.-1.;gl_Position=vec4(v,0.,1.);}')); g.attachShader(p, mk(g.FRAGMENT_SHADER, src)); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p)); g.useProgram(p);
    const u = (n) => g.getUniformLocation(p, n); g.viewport(0, 0, T, T); g.uniform2f(u('uRes'), W, H); g.uniform3f(u('uWind'), ...S.wind);
    const o = new OffscreenCanvas(W, H), d = o.getContext('2d');
    for (let y = 0; y < H; y += T) for (let x = 0; x < W; x += T) { g.uniform2f(u('uOff'), x, y); g.drawArrays(g.TRIANGLES, 0, 3); d.drawImage(c, x, y); }
    const small = new OffscreenCanvas(W / 2, H / 2), e = small.getContext('2d'); e.imageSmoothingQuality = 'high'; e.drawImage(o, 0, 0, W / 2, H / 2);
    await say('/' + S.name + '-small.webp', await small.convertToBlob({ type: 'image/webp', quality: .7 }));
    await say('/' + S.name + '.webp', await o.convertToBlob({ type: 'image/webp', quality: .62 }), { 'x-last': 1 });
  } catch (e) { say('/fail', String(e.stack || e)); }
})();
