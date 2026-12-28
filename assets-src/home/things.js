// The knight's things beside the shields: crossed lances, a helm on its cushion, the victory banner (things.glsl), 384 x 456 with a clear ground.
(async () => {
  const S = window.SHOT, say = (u, b, h) => fetch(u, { method: 'POST', body: b, headers: h });
  try {
    const src = await (await fetch('/things.glsl')).text(), W = 384, H = 456, K = S.sheet ? 3 : 5, names = ['go', 'me', 'past'], sheet = new OffscreenCanvas(W * 3, H), q = sheet.getContext('2d'); q.fillStyle = '#6f8a48'; q.fillRect(0, 0, W * 3, H);
    for (const [i, name] of names.entries()) {
      const c = new OffscreenCanvas(W * K, H * K), gl = c.getContext('webgl2', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true }), pr = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}'], [gl.FRAGMENT_SHADER, `#version 300 es\nprecision highp float;precision highp int;\n#define OBJ ${i}\n#define ZOOM 1.07\n#define BLUE vec3(.020,.048,.135)\n#define PLUME vec3(.80,.72,.56)\n#define FIELD vec3(.74,.64,.44)\n#define EDGE vec3(.020,.048,.135)\n${src}`]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(pr, o); }
      gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr)); gl.useProgram(pr); gl.uniform2f(gl.getUniformLocation(pr, 'uRes'), W * K, H * K);
      gl.enable(gl.SCISSOR_TEST); const T = 192; for (let y = 0; y < H * K; y += T) for (let x = 0; x < W * K; x += T) { gl.scissor(x, y, T, T); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish(); }   // in tiles, so the card never stalls
      const f = new OffscreenCanvas(W, H), z = f.getContext('2d'); z.imageSmoothingQuality = 'high'; z.drawImage(c, 0, 0, W, H); gl.getExtension('WEBGL_lose_context')?.loseContext();
      if (S.sheet) q.drawImage(f, W * i, 0); else await say(`/arms-${name}.webp`, await f.convertToBlob({ type: 'image/webp', quality: .9 }), i === 2 ? { 'x-last': 1 } : {});
    }
    if (S.sheet) await say('/things-sheet.png', await sheet.convertToBlob({ type: 'image/png' }), { 'x-last': 1 });
  } catch (e) { say('/fail', String(e.stack || e)); }
})();
