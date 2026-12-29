// Draws a button as a block of marble with its label cut into it. Each picture is made once and kept; nothing runs
// afterwards, so a phone pays for it a single time. Without WebGL 2 the buttons simply keep their plain look.
import { getLang } from '../i18n';
import { FILM, LIGHT, SCREEN, SHAPE } from './shaders';

const ROOM = 14;                         // around the block, for its shadow
const SUN = [-0.55, -0.62, 0.56];        // over the left shoulder, as in the afternoon
/** Blocks whose veins and chips leave the letters alone. */
const WHITE = [12, 21, 18, 9], BLACK = [30, 27];
const FACE = { ko: ['Noto Serif KR', 900], zh: ['Noto Serif SC', 900], ru: ['Noto Serif', 800], en: ['Cinzel', 800] } as const;

interface Shop { cv: HTMLCanvasElement; gl: WebGL2RenderingContext; shape: WebGLProgram; light: WebGLProgram; film: WebGLProgram }
let shop: Shop | null | undefined, users = 0, closing = 0;
const done = new Map<string, HTMLCanvasElement>();

function open(): Shop | null {
  if (shop && !shop.gl.isContextLost()) return shop;
  if (shop === null) return null;
  shop = null;
  const cv = document.createElement('canvas'), gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
  if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) return null;
  const make = (frag: string) => {
    const p = gl.createProgram()!;
    for (const [kind, text] of [[gl.VERTEX_SHADER, SCREEN], [gl.FRAGMENT_SHADER, frag]] as const) { const x = gl.createShader(kind)!; gl.shaderSource(x, text); gl.compileShader(x); gl.attachShader(p, x); }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'stone');
    return p;
  };
  try { shop = { cv, gl, shape: make(SHAPE), light: make(LIGHT), film: make(FILM) }; } catch (e) { console.warn('No stone buttons here:', e); }
  return shop;
}
/** While a stone button is on screen the workshop stays open; a while after the last one it gives its memory back. */
export function hold() {
  users++; clearTimeout(closing);
  return () => { if (--users === 0) closing = window.setTimeout(() => { shop?.gl.getExtension('WEBGL_lose_context')?.loseContext(); if (shop) shop = undefined; }, 15000); };
}

/** The inscription letters. Only the characters in use are fetched, everything asked for at once in one go, and again
 *  if the network let us down. Gives the name of the face once all of the label is there. */
const asked = new Map<string, Promise<boolean>>();
let waiting: { name: string; weight: number; chars: Set<string>; there: Promise<boolean> } | undefined;
const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
async function fetchFace(name: string, weight: number, chars: string[]) {
  for (const rest of [0, 1500, 5000, 15000]) {
    await pause(rest);
    try {
      const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${name.replace(/ /g, '+')}:wght@${weight}&text=${encodeURIComponent(chars.join(''))}`)).text();
      const url = /url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/.exec(css)![1];
      const range = chars.map((x) => 'U+' + x.codePointAt(0)!.toString(16)).join(',');
      document.fonts.add(await new FontFace(`Stone ${name}`, `url(${url})`, { weight: String(weight), unicodeRange: range }).load());
      return true;
    } catch { /* try once more in a while */ }
  }
  return false;
}
export async function letters(label: string): Promise<string> {
  const [name, weight] = FACE[getLang()], all = [...new Set(label)], fresh = all.filter((x) => !asked.has(name + x));
  if (fresh.length) {
    if (waiting?.name !== name) {
      const batch = { name, weight, chars: new Set<string>(), there: Promise.resolve(false) };
      batch.there = pause(20).then(() => { if (waiting === batch) waiting = undefined; return fetchFace(name, weight, [...batch.chars]); });
      waiting = batch;
    }
    for (const x of fresh) { waiting.chars.add(x); asked.set(name + x, waiting.there); }
  }
  const there = await Promise.all(all.map((x) => asked.get(name + x)!));
  if (there.every(Boolean)) return `Stone ${name}`;
  all.forEach((x, k) => { if (!there[k]) asked.delete(name + x); });
  return '';
}

/** Squared distance of every inked pixel to the nearest bare one (Felzenszwalb and Huttenlocher). */
function depthOf(ink: Uint8ClampedArray, w: number, h: number) {
  const FAR = 1e9, f = new Float64Array(w * h), n = Math.max(w, h), g = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (let i = 0; i < w * h; i++) f[i] = ink[i * 4 + 3] > 127 ? FAR : 0;
  const line = (at: number, step: number, m: number) => {
    for (let i = 0; i < m; i++) g[i] = f[at + i * step];
    let k = 0; v[0] = 0; z[0] = -FAR; z[1] = FAR;
    for (let q = 1; q < m; q++) {
      let s = 0;
      for (;;) { const r = v[k]; s = (g[q] + q * q - g[r] - r * r) / (2 * q - 2 * r); if (s > z[k] || k === 0) break; k--; }
      if (s <= z[k]) { v[0] = q; z[0] = -FAR; z[1] = FAR; k = 0; continue; }
      k++; v[k] = q; z[k] = s; z[k + 1] = FAR;
    }
    k = 0;
    for (let q = 0; q < m; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) ** 2 + g[v[k]]; }
    for (let i = 0; i < m; i++) f[at + i * step] = d[i];
  };
  for (let x = 0; x < w; x++) line(x, w, h);
  for (let y = 0; y < h; y++) line(y * w, 1, w);
  return f;
}

/** How deep inside a stroke each point of the button lies, with the label exactly where the page has set it. */
function strokes(label: HTMLElement, box: DOMRect, zoom: number, S: number[], fine: boolean) {
  const k = 8, cs = getComputedStyle(label), t = document.createElement('canvas'), c = t.getContext('2d', { willReadFrequently: true })!, runs: { s: string; x: number; y: number }[] = [];
  let x0 = Infinity, y0 = Infinity, x1 = 0, y1 = 0;
  const range = document.createRange(), walk = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
  for (let node = walk.nextNode() as Text | null; node; node = walk.nextNode() as Text | null) {
    let run: { s: string; x: number; y: number } | null = null, top = 0;
    for (let i = 0; i < node.data.length; i++) {
      range.setStart(node, i); range.setEnd(node, i + 1);
      const r = range.getBoundingClientRect(); if (!r.width) continue;
      if (!run || Math.abs(r.top - top) > 4) { top = r.top; runs.push(run = { s: '', x: (r.left - box.left) / zoom + ROOM, y: ((r.top + r.bottom) / 2 - box.top) / zoom + ROOM }); }
      run.s += node.data[i];
      x0 = Math.min(x0, (r.left - box.left) / zoom + ROOM); x1 = Math.max(x1, (r.right - box.left) / zoom + ROOM); y0 = Math.min(y0, (r.top - box.top) / zoom + ROOM); y1 = Math.max(y1, (r.bottom - box.top) / zoom + ROOM);
    }
  }
  const svg = label.querySelector('svg'), mark = svg?.getBoundingClientRect();
  if (mark) { x0 = Math.min(x0, (mark.left - box.left) / zoom + ROOM); x1 = Math.max(x1, (mark.right - box.left) / zoom + ROOM); y0 = Math.min(y0, (mark.top - box.top) / zoom + ROOM); y1 = Math.max(y1, (mark.bottom - box.top) / zoom + ROOM); }
  if (!runs.length && !mark) return null;
  x0 = Math.max(0, Math.floor(x0 - 3)); y0 = Math.max(0, Math.floor(y0 - 3)); x1 = Math.min(S[0], Math.ceil(x1 + 3)); y1 = Math.min(S[1], Math.ceil(y1 + 3));
  t.width = (x1 - x0) * k; t.height = (y1 - y0) * k;
  c.scale(k, k); c.translate(-x0, -y0); c.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; c.lineWidth = fine ? 0.2 : 0.55; c.lineJoin = 'round';
  for (const r of runs) { const m = c.measureText(r.s), y = r.y + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2; c.fillText(r.s, r.x, y); c.strokeText(r.s, r.x, y); }
  if (svg && mark) {                       // an icon drawn in lines, cut like the letters
    c.translate((mark.left - box.left) / zoom + ROOM, (mark.top - box.top) / zoom + ROOM); c.scale(mark.width / zoom / svg.viewBox.baseVal.width, mark.height / zoom / svg.viewBox.baseVal.height);
    for (const x of svg.querySelectorAll('path, circle')) {
      const p = x instanceof SVGCircleElement ? new Path2D() : new Path2D(x.getAttribute('d')!);
      if (x instanceof SVGCircleElement) p.arc(x.cx.baseVal.value, x.cy.baseVal.value, x.r.baseVal.value, 0, 7);
      c.lineWidth = parseFloat(x.getAttribute('stroke-width') ?? '1'); c.stroke(p);
    }
  }
  const d = depthOf(c.getImageData(0, 0, t.width, t.height).data, t.width, t.height), px = new Float32Array(d.length);
  for (let i = 0; i < px.length; i++) px[i] = d[i] > 0 ? Math.sqrt(d[i]) / k : 0;
  return { px, w: t.width, h: t.height, at: [x0, y0, x1 - x0, y1 - y0] };
}

/** Puts the picture of the button on `to`. False: this device cannot, the button stays as it was. */
export function carve(button: HTMLElement, label: HTMLElement, to: HTMLCanvasElement, black: boolean, fine = false): boolean {
  const W = button.offsetWidth, H = button.offsetHeight, text = label.textContent || 'icon';
  if (!W || !H) return false;
  const S = [W + 2 * ROOM, H + 2 * ROOM], dpr = Math.min(3, window.devicePixelRatio || 1), key = [text, W, H, dpr, black, fine, getComputedStyle(label).fontFamily].join('|');
  let pic = done.get(key);
  if (!pic) {
    const s = open(), box = button.getBoundingClientRect(), ink = s && strokes(label, box, box.width / W || 1, S, fine);
    if (!s || !ink) return false;
    const { gl, cv } = s, K = Math.min(fine ? 6 : 4.5, dpr * 2), w = Math.round(S[0] * K), h = Math.round(S[1] * K);
    const list = black ? BLACK : WHITE, seed = list[[...text].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % list.length];
    const texture = (tw: number, th: number, data?: Float32Array) => {
      const x = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, x);
      if (data) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, tw, th, 0, gl.RED, gl.FLOAT, data); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, tw, th, 0, gl.RGBA, gl.HALF_FLOAT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, data ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return x;
    };
    gl.activeTexture(gl.TEXTURE0);
    const T = texture(ink.w, ink.h, ink.px), A = texture(w, h), C = texture(w, h), frame = gl.createFramebuffer();
    const pass = (p: WebGLProgram, out: WebGLTexture | null, vw: number, vh: number, from: [string, WebGLTexture][], set: Record<string, number | number[]>) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, out && frame);
      if (out) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, out, 0);
      gl.viewport(0, 0, vw, vh); gl.useProgram(p);
      from.forEach(([name, x], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); gl.uniform1i(gl.getUniformLocation(p, name), i); });
      for (const [name, x] of Object.entries(set)) { const u = gl.getUniformLocation(p, name); if (typeof x === 'number') gl.uniform1f(u, x); else if (x.length === 2) gl.uniform2f(u, x[0], x[1]); else if (x.length === 3) gl.uniform3f(u, x[0], x[1], x[2]); else gl.uniform4f(u, x[0], x[1], x[2], x[3]); }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (out) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, out); gl.generateMipmap(gl.TEXTURE_2D); }
    };
    const all = { S, B: [W, H], seed, dark: black ? 1 : 0, fine: fine ? 1 : 0, K };
    pass(s.shape, A, w, h, [['T', T]], { ...all, at: ink.at });
    pass(s.light, C, w, h, [['H', A]], { ...all, L: SUN });
    cv.width = Math.round(S[0] * dpr); cv.height = Math.round(S[1] * dpr);
    pass(s.film, null, cv.width, cv.height, [['C', C], ['H', A]], { ...all, F: dpr });
    const bad = gl.getError() || gl.isContextLost();
    pic = document.createElement('canvas'); pic.width = cv.width; pic.height = cv.height; pic.getContext('2d')!.drawImage(cv, 0, 0);
    for (const x of [T, A, C]) gl.deleteTexture(x);
    gl.deleteFramebuffer(frame); cv.width = cv.height = 1;
    if (bad) return false;
    done.set(key, pic); if (done.size > 40) done.delete(done.keys().next().value!);
  }
  to.width = pic.width; to.height = pic.height; to.getContext('2d')!.drawImage(pic, 0, 0);
  Object.assign(to.style, { left: `${-ROOM}px`, top: `${-ROOM}px`, width: `${S[0]}px`, height: `${S[1]}px` });
  return true;
}
