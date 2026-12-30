// The Earth of the home screen, turning. The ready-made picture (assets-src/home) stays underneath: it gives the stars and
// the air around the globe, and is all that shows until this is ready, or where there is no WebGL. Here only the disc of the
// globe is drawn, over the same spot. Sun and air stand still and the ground passes under them, so their light is worked out
// once, into small tables; each pixel then costs a few look-ups, light enough for a phone.
import { mapFrozen } from '../globe/pace';
const D = '/assets/home/', E = '/assets/earth/';
/** Where the globe stands in each picture: shares of its width and height (assets-src/home/shots.cjs). */
const SHOTS = { wide: { w: 2000, h: 1125, lon: 130, lat: 27, roll: -8, mid: [0.675, 0.6], r: 0.7 }, tall: { w: 1080, h: 2100, lon: 129, lat: 27, roll: -8, mid: [0.56, 0.335], r: 0.335 } };
const L = Math.hypot(0.92, 0.3, 0.12), SUN = [0.92 / L, 0.3 / L, 0.12 / L], DIST = 6;
const PACE = (-1.3 * Math.PI) / 180;   // radians a second: once round in four and a half minutes, eastward as the Earth does
const TOP = 1.028, HR = 0.0046, HM = 0.0016, BR = [5.8 * 1.9, 13.5 * 1.9, 33.1 * 1.9], BO = [0.65 * 4, 1.88 * 4, 0.085 * 4], BM = 14;

/** Rows of the tables of the air: from the very middle of the disc (where every direction must agree, or the table's sectors
 *  show there as a cone) to its rim, ever closer together. */
const ROWS = 64;

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uDay, uNight, uCloud, uAir, uThru, uSunny; uniform vec2 uMid; uniform float uR, uSpin, uTexel; uniform vec3 uSun; uniform mat3 uTurn;
out vec4 o; const float PI = 3.14159265;
vec2 uvOf(vec3 e) { return vec2(atan(e.x, e.z) / (2. * PI) + .5 + uSpin, .5 - asin(clamp(e.y, -1., 1.)) / PI); }
void main() {
  vec2 v = (gl_FragCoord.xy - uMid) / uR; float r2 = dot(v, v), r = sqrt(r2), edge = clamp((1. - r) * uR + .5, 0., 1.); if (edge <= 0.) { o = vec4(0); return; }
  if (r > .9995) { v *= .9995 / r; r2 = dot(v, v); }
  vec3 ro = vec3(0, 0, ${DIST}.), rd = normalize(vec3(v / sqrt(${DIST * DIST - 1}.), -1.)); float b = dot(ro, rd), t = -b - sqrt(max(b * b - ${DIST * DIST - 1}., 0.));
  vec3 n = normalize(ro + rd * t), e = uTurn * n, sE = uTurn * uSun; vec2 uv = uvOf(e), dx = dFdx(uv), dy = dFdy(uv); dx.x -= round(dx.x); dy.x -= round(dy.x);
  vec2 q = vec2(uTexel, 0.);
  vec3 pic = textureGrad(uDay, uv, dx, dy).rgb, day = pow(pic, vec3(2.2)), nt = pow(max(textureGrad(uNight, uv, dx, dy).rgb - .055, 0.) / .945, vec3(2.2)), halo = pow(max(textureGrad(uNight, uv, dx * 9. + vec2(.0012, 0), dy * 9. + vec2(0, .0024)).rgb - .055, 0.) / .945, vec3(2.2));
  float mu = dot(n, uSun), sea = smoothstep(.02, .10, (day.b - day.r * 1.08) / (day.r + day.g + day.b + .02)), fr = pow(1. - max(dot(n, -rd), 0.), 5.);
  float gx = dot(textureGrad(uDay, uv + q.xy, dx, dy).rgb - textureGrad(uDay, uv - q.xy, dx, dy).rgb, vec3(.4)), gy = dot(textureGrad(uDay, uv - q.yx * 2., dx, dy).rgb - textureGrad(uDay, uv + q.yx * 2., dx, dy).rgb, vec3(.4));
  vec3 Ea = normalize(vec3(e.z, 0., -e.x)), Nn = cross(e, Ea), ne = normalize(e - (Ea * gx + Nn * gy) * 1.5 * (1. - sea)); float lit = max(dot(ne, sE), 0.) * smoothstep(-.02, .06, mu);
  float c = textureGrad(uCloud, uv, dx, dy).r, cu = textureGrad(uCloud, uvOf(normalize(e + sE * .010)), dx, dy).r;
  vec2 at = vec2(mu * .5 + .5, .25); vec3 S = texture(uSunny, at).rgb * 20., Sc = texture(uSunny, at + vec2(0., .5)).rgb * 20.;
  day = mix(day, vec3(.006, .028, .070) + day * .4, sea);
  vec3 col = day * (S * lit * (1. - .72 * cu) / PI * 1.15 + vec3(.10, .17, .32) * smoothstep(-.12, .35, mu) * .82);
  vec3 hv = normalize(uSun - rd); float gl = pow(max(dot(n, hv), 0.), 60.) * .05 + pow(max(dot(n, hv), 0.), 14.) * .012; col += S * gl * sea * (1. - cu * .8) * smoothstep(0., .1, mu) * (.25 + fr * 1.2);
  float nl = dot(nt, vec3(.4, .4, .2)), hl = dot(halo, vec3(.4, .4, .2)), dark = 1. - smoothstep(-.10, .045, mu);
  col += (nl * vec3(1.25, .88, .58) * 3.4 + nl * nl * vec3(1.1, .92, .74) * 6. + hl * vec3(1.2, .80, .46) * .95) * dark; col += (day * .5 + vec3(.004, .008, .018)) * vec3(.035, .065, .16) * dark;
  float dens = smoothstep(.02, .85, c), side = clamp(1. + (c - cu) * 1.8, .35, 1.5);
  vec3 cc = Sc * (max(mu, 0.) * .85 + .035 * smoothstep(-.06, .05, mu)) / PI * .62 * side + vec3(.10, .16, .30) * smoothstep(-.12, .35, mu) * .7 + vec3(.0050, .0075, .0130) + (nl + hl) * vec3(1.2, .85, .55) * .5 * dark;
  col = mix(col, cc, dens * .93);
  vec2 p = vec2(atan(v.y, v.x) / (2. * PI) + .5, ((1. - sqrt(1. - sqrt(r2))) * ${ROWS - 1}. + .5) / ${ROWS}.); col = col * texture(uThru, p).rgb + texture(uAir, p).rgb;
  col += vec3(.035, .085, .20) * pow(1. - max(dot(n, -rd), 0.), 3.2);
  col *= .62 * 1.04; col = clamp(col * (2.51 * col + .03) / (col * (2.43 * col + .59) + .14), 0., 1.); float l = dot(col, vec3(.3, .59, .11));
  col = pow(clamp(l + (col - l) * 1.1, 0., 1.), vec3(1. / 2.2)) + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 170.;
  o = vec4(clamp(col, 0., 1.) * edge, edge);
}`;

type V = number[];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const breathe = () => new Promise((r) => setTimeout(r));
/** The light of the sun and of the air, as in earth.glsl: what of the sun arrives at each height and angle, then what a look
 *  at each spot of the disc gathers on its way through the air. Worked out in small bites, so nothing on screen stutters. */
async function light() {
  const M = 384, H = 40, sun = new Float32Array(M * H * 3), thick = TOP - 1;
  for (let j = 0; j < H; j++) {
    const r = 1 + thick * (j / (H - 1)) ** 2 + 1e-5;
    for (let i = 0; i < M; i++) {
      const mu = (i / (M - 1)) * 2 - 1, b = r * mu, under = b * b - (r * r - 0.9995 ** 2); if (b < 0 && under > 0) continue;
      const s = (-b + Math.sqrt(Math.max(0, b * b - r * r + TOP * TOP))) / 24; let a = 0, m = 0, z = 0;
      for (let k = 0; k < 24; k++) { const t = (k + 0.5) * s, h = Math.sqrt(r * r + t * t + 2 * t * b) - 1; a += Math.exp(-h / HR) * s; m += Math.exp(-h / HM) * s; z += Math.max(0, 1 - Math.abs(h - 0.011) / 0.006) * s; }
      for (let k = 0; k < 3; k++) sun[(j * M + i) * 3 + k] = Math.exp(-(BR[k] * a + BM * 1.1 * m + BO[k] * z));
    }
    if (j % 6 === 5) await breathe();
  }
  const got = [0, 0, 0], sunAt = (h: number, mu: number) => {
    const y = Math.sqrt(Math.min(1, h / thick)) * (H - 1), x = (mu * 0.5 + 0.5) * (M - 1), j = Math.min(H - 2, y | 0), i = Math.min(M - 2, x | 0), fy = y - j, fx = x - i;
    for (let k = 0; k < 3; k++) { const p = (j * M + i) * 3 + k; got[k] = (sun[p] * (1 - fx) + sun[p + 3] * fx) * (1 - fy) + (sun[p + M * 3] * (1 - fx) + sun[p + M * 3 + 3] * fx) * fy; }
    return got;
  };
  const sunny = new Float32Array(M * 2 * 4);
  for (let j = 0; j < 2; j++) for (let i = 0; i < M; i++) sunny.set(sunAt(j ? 0.005 : 0.0003, (i / (M - 1)) * 2 - 1), (j * M + i) * 4);
  const A = 128, W = ROWS, air = new Float32Array(A * W * 4), thru = new Float32Array(A * W * 4), N = 56;
  for (let j = 0; j < W; j++) {
    const r = (1 - (1 - j / (W - 1)) ** 2) * 0.99995;
    for (let i = 0; i < A; i++) {
      const an = ((i + 0.5) / A - 0.5) * 2 * Math.PI, k0 = Math.sqrt(DIST * DIST - 1); let rd = [(Math.cos(an) * r) / k0, (Math.sin(an) * r) / k0, -1]; const l = Math.hypot(...rd); rd = rd.map((x) => x / l);
      const b = DIST * rd[2], t0 = -b - Math.sqrt(b * b - DIST * DIST + TOP * TOP), t1 = -b - Math.sqrt(Math.max(0, b * b - DIST * DIST + 1)), s = (t1 - t0) / N;
      let a = 0, m = 0, z = 0; const sum = [0, 0, 0], mie = [0, 0, 0];
      for (let n = 0; n < N; n++) {
        const t = t0 + (n + 0.5) * s, p = [rd[0] * t, rd[1] * t, DIST + rd[2] * t], len = Math.hypot(...p), h = Math.max(0, len - 1), da = Math.exp(-h / HR) * s, dm = Math.exp(-h / HM) * s;
        a += da; m += dm; z += Math.max(0, 1 - Math.abs(h - 0.011) / 0.006) * s; const S = sunAt(h, dot(p, SUN) / len);
        for (let k = 0; k < 3; k++) { const T = Math.exp(-(BR[k] * a + BM * 1.1 * m + BO[k] * z)) * S[k]; sum[k] += T * da; mie[k] += T * dm; }
      }
      const mu = dot(rd, SUN), G = 0.76, pr = (3 / (16 * Math.PI)) * (1 + mu * mu), pm = ((3 / (8 * Math.PI)) * (1 - G * G) * (1 + mu * mu)) / ((2 + G * G) * (1 + G * G - 2 * G * mu) ** 1.5), q = (j * A + i) * 4;
      for (let k = 0; k < 3; k++) { air[q + k] = 20 * (sum[k] * BR[k] * pr + mie[k] * BM * pm); thru[q + k] = Math.exp(-(BR[k] * a + BM * 1.1 * m + BO[k] * z)); }
    }
    if (j % 5 === 4) await breathe();
  }
  return { sunny: [sunny, M, 2] as const, air: [air, A, W] as const, thru: [thru, A, W] as const };
}

const coarse = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** One globe for the whole visit: the waiting room goes on with the one from the home screen. */
class Globe {
  readonly canvas = document.createElement('canvas');
  private gl: WebGL2RenderingContext | null = null;
  private at = new Map<string, WebGLUniformLocation | null>();
  private img: HTMLImageElement | null = null;
  private spin = 0; private speed = still() ? 0 : PACE; private held = false;
  private raf = 0; private last = 0; private sharp = 1; private beat: number[] = []; private was = 0; private settled = false; private ready = false; private leaving = 0;
  constructor() { this.canvas.className = 'orbit-live'; void this.load(); }

  private async load() {
    const small = coarse(), g = (this.gl = this.canvas.getContext('webgl2', { antialias: false, depth: false, premultipliedAlpha: true, powerPreference: 'low-power' })); if (!g) return;
    this.canvas.addEventListener('webglcontextlost', () => { this.ready = false; this.canvas.classList.remove('on'); });
    try {
      const pic = async (u: string) => { const r = await fetch(u); if (!r.ok) throw new Error(u); return createImageBitmap(await r.blob()); };
      const [day, night, cloud, tables] = await Promise.all([pic(small ? `${D}ground-small.webp` : `${E}color.jpg`), pic(small ? `${D}night-small.webp` : `${E}night.jpg`), pic(`${D}earth-clouds${small ? '-small' : ''}.webp`), light()]);
      if (!this.gl || g.isContextLost()) return;
      const mk = (t: number, s: string) => { const x = g.createShader(t)!; g.shaderSource(x, s); g.compileShader(x); return x; }, p = g.createProgram()!;
      g.attachShader(p, mk(g.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 v=vec2(gl_VertexID%2,gl_VertexID/2)*4.-1.;gl_Position=vec4(v,0.,1.);}')); g.attachShader(p, mk(g.FRAGMENT_SHADER, FRAG)); g.linkProgram(p);
      if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p) ?? 'link'); g.useProgram(p);
      for (const n of ['uMid', 'uR', 'uSpin', 'uTurn']) this.at.set(n, g.getUniformLocation(p, n));
      const fine = g.getExtension('EXT_texture_filter_anisotropic');
      const put = (unit: number, name: string, wrap: number, fill: () => void, mips: boolean) => {
        g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(g.TEXTURE_2D, g.createTexture()); fill();
        g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, wrap); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, mips ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR);
        if (mips) { g.generateMipmap(g.TEXTURE_2D); if (fine) g.texParameterf(g.TEXTURE_2D, fine.TEXTURE_MAX_ANISOTROPY_EXT, small ? 2 : 6); }
        g.uniform1i(g.getUniformLocation(p, name), unit);
      };
      for (const [i, n, im] of [[0, 'uDay', day], [1, 'uNight', night], [2, 'uCloud', cloud]] as const) {
        put(i, n, g.REPEAT, () => (n === 'uCloud' ? g.texImage2D(g.TEXTURE_2D, 0, g.R8, g.RED, g.UNSIGNED_BYTE, im) : g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, im)), true); await breathe();
      }
      for (const [i, n, [d, w, h], wrap] of [[3, 'uAir', tables.air, g.REPEAT], [4, 'uThru', tables.thru, g.REPEAT], [5, 'uSunny', tables.sunny, g.CLAMP_TO_EDGE]] as const) put(i, n, wrap, () => g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, w, h, 0, g.RGBA, g.FLOAT, d), false);
      g.uniform1f(g.getUniformLocation(p, 'uTexel'), 1 / day.width); g.uniform3f(g.getUniformLocation(p, 'uSun'), SUN[0], SUN[1], SUN[2]);
      for (const x of [day, night, cloud]) x.close();
      this.ready = true; this.wake();
    } catch (e) { console.warn('The globe stays a picture.', e); }
  }

  /** Lay the globe over the picture `img`, in the same box. */
  show(img: HTMLImageElement) { clearTimeout(this.leaving); this.img = img; img.closest('.orbit')!.append(this.canvas); this.wake(); }
  /** Taken off the screen; put away unless another one shows it soon. */
  hide(img: HTMLImageElement) { if (this.img !== img) return; this.img = null; cancelAnimationFrame(this.raf); this.raf = 0; this.leaving = window.setTimeout(() => { this.gl?.getExtension('WEBGL_lose_context')?.loseContext(); this.gl = null; if (globe === this) globe = null; }, 4000); }

  /** Where the globe is on the screen, in CSS pixels of its box. */
  private spot() {
    const im = this.img; if (!im || !im.naturalWidth) return null;
    const s = /tall/.test(im.currentSrc) ? SHOTS.tall : SHOTS.wide, w = im.offsetWidth, h = im.offsetHeight, k = Math.max(w / s.w, h / s.h), [px, py] = getComputedStyle(im).objectPosition.split(' ').map((x) => parseFloat(x) / 100);
    return { s, w, h, x: (w - s.w * k) * px + s.mid[0] * s.w * k, y: (h - s.h * k) * py + s.mid[1] * s.h * k, r: s.r * s.h * k };
  }
  /** Is this point of the window on the globe? */
  over(x: number, y: number) { const p = this.ready && this.spot(); if (!p) return false; const b = this.canvas.getBoundingClientRect(); return y < b.bottom && Math.hypot(x - b.left - p.x, y - b.top - p.y) < p.r; }

  grab() { this.held = true; this.speed = 0; this.wake(); }
  /** The finger moved by `dx` pixels: the ground under it goes along. */
  pull(dx: number) { const p = this.spot(); if (p) this.spin -= dx / (p.r * 0.89); }
  /** Let go at `v` pixels a second: it runs on and settles into its own slow turn. */
  release(v: number) { const p = this.spot(); this.held = false; this.speed = p ? Math.max(-2.5, Math.min(2.5, -v / (p.r * 0.89))) : 0; this.wake(); }

  private wake() { if (!this.raf && this.ready && this.img) { this.last = 0; this.raf = requestAnimationFrame(this.frame); } }
  private frame = (now: number) => {
    this.raf = 0; if (!this.ready || !this.img || !this.gl) return;
    this.raf = requestAnimationFrame(this.frame);
    if (document.querySelector('.story') || (mapFrozen() && this.settled)) { this.last = 0; return; }   // out of sight under the oath of office
    const gap = now - this.last, rest = still() ? 0 : PACE, calm = !this.held && Math.abs(this.speed - rest) < 0.01;
    if (this.last && calm && (rest === 0 || (coarse() && gap < 30))) { if (rest === 0 && !this.changed()) return; if (rest !== 0) return; }   // left alone: thirty frames a second on a phone
    const dt = this.last ? Math.min(0.1, gap / 1000) : 0; this.last = now;
    if (!this.held) { this.speed = rest + (this.speed - rest) * Math.exp(-dt / 0.9); this.spin += this.speed * dt; }
    if (!this.settled && dt > 0 && dt < 0.1) this.judge(dt);
    this.paint();
  };
  /** Pictures that keep coming late: draw the globe a little coarser. If that makes them no quicker, it was not the globe
   *  that held them up (a browser saving power, say), and it goes back to being sharp for good. */
  private judge(dt: number) {
    this.beat.push(dt); if (this.beat.length < 40) return;
    const mid = this.beat.sort((a, b) => a - b)[20]; this.beat = [];
    if (this.was && mid > this.was * 0.85) { this.sharp = Math.min(1, this.sharp / 0.75); this.settled = true; return; }
    if (mid < 0.045 || this.sharp < 0.5) { this.settled = this.was > 0 || this.sharp < 0.5; return; }
    this.was = mid; this.sharp *= 0.75;
  }
  private seen = '';
  private changed() { const p = this.spot(), k = p ? `${p.w}x${p.h}` : ''; if (k === this.seen) return false; this.seen = k; return true; }
  private paint() {
    const p = this.spot(), g = this.gl; if (!p || !g || !p.w) return;
    const k = Math.min(devicePixelRatio || 1, coarse() ? 1.8 : 1.5) * this.sharp, W = Math.round(p.w * k), H = Math.round(p.h * k);
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; g.viewport(0, 0, W, H); }
    const r = Math.PI / 180, lo = p.s.lon * r, la = p.s.lat * r, ro = p.s.roll * r, z = [Math.sin(lo) * Math.cos(la), Math.sin(la), Math.cos(lo) * Math.cos(la)], x0 = [Math.cos(lo), 0, -Math.sin(lo)], y0 = [z[1] * x0[2] - z[2] * x0[1], z[2] * x0[0] - z[0] * x0[2], z[0] * x0[1] - z[1] * x0[0]];
    const x = x0.map((v, i) => v * Math.cos(ro) + y0[i] * Math.sin(ro)), y = y0.map((v, i) => v * Math.cos(ro) - x0[i] * Math.sin(ro));
    g.uniformMatrix3fv(this.at.get('uTurn')!, false, [...x, ...y, ...z]); g.uniform2f(this.at.get('uMid')!, p.x * k, (p.h - p.y) * k); g.uniform1f(this.at.get('uR')!, p.r * k); g.uniform1f(this.at.get('uSpin')!, (this.spin / (2 * Math.PI)) % 1);
    g.drawArrays(g.TRIANGLES, 0, 3); this.canvas.classList.add('on');
  }
}
let globe: Globe | null = null;

/** What a press on starts nothing: these have uses of their own. */
const BUSY = 'button, a, input, select, textarea, label, summary, .card, .modal-back, .roomlist, .toasts, .install, [role=dialog]';
/** Shows the turning globe over `img` and lets a hand turn it, anywhere on `page` that is not in use. Returns the way back. */
export function turn(img: HTMLImageElement, page: HTMLElement) {
  const g = (globe ??= new Globe()); g.show(img);
  let id = -1, x0 = 0, y0 = 0, x = 0, held = false; let trail: [number, number][] = [];
  const free = (e: PointerEvent) => !(e.target as Element).closest?.(BUSY) && g.over(e.clientX, e.clientY);
  const down = (e: PointerEvent) => { if (id !== -1 || e.button > 0 || !free(e)) return; id = e.pointerId; x0 = x = e.clientX; y0 = e.clientY; held = false; trail = [[e.timeStamp, x]]; };
  const move = (e: PointerEvent) => {
    if (id === -1) { if (e.pointerType === 'mouse') page.classList.toggle('graspable', free(e)); return; }
    if (e.pointerId !== id) return;
    if (!held) { if (Math.abs(e.clientX - x0) < 5) return; if (Math.abs(e.clientY - y0) > Math.abs(e.clientX - x0) * 2 && e.pointerType !== 'mouse') return; held = true; x = e.clientX; g.grab(); page.classList.add('grasped'); try { page.setPointerCapture(id); } catch { /* gone */ } }
    g.pull(e.clientX - x); x = e.clientX; trail.push([e.timeStamp, x]); while (trail.length > 2 && e.timeStamp - trail[0][0] > 90) trail.shift();
  };
  const up = (e: PointerEvent) => {
    if (e.pointerId !== id) return; id = -1; page.classList.remove('grasped'); if (!held) return;
    const [a, b] = [trail[0], trail[trail.length - 1]], fresh = e.timeStamp - b[0] < 70; g.release(fresh && b[0] > a[0] ? ((b[1] - a[1]) / (b[0] - a[0])) * 1000 : 0);
  };
  page.addEventListener('pointerdown', down); page.addEventListener('pointermove', move); page.addEventListener('pointerup', up); page.addEventListener('pointercancel', up);
  return () => { g.hide(img); page.removeEventListener('pointerdown', down); page.removeEventListener('pointermove', move); page.removeEventListener('pointerup', up); page.removeEventListener('pointercancel', up); };
}
/** For checking from the console. */
(window as unknown as { __globe: () => unknown }).__globe = () => globe;
