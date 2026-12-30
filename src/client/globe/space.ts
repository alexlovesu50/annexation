// What lies behind the earth: the stars where they really stand, the Milky Way, and, once the view is far enough out, the
// sun, the moon and the lines of the constellations. All of it stays round the eye, so that it never comes nearer.
import * as THREE from 'three';
import { clearPart } from '../clear';
import { say, type M } from '../guide/say';
import { getLang } from '../i18n';
import { onTouch } from './pace';

/** The sky is seen through a wider lens than the earth, WIDE times, or no figure would ever fit beside it. */
const R = 80, WIDE = 1.8, RAD = Math.PI / 180;
/** Right ascension and declination, in degrees, as a direction. */
const at = (ra: number, dec: number) => { const a = (ra + 180) * RAD, d = dec * RAD; return new THREE.Vector3(-Math.cos(d) * Math.cos(a), Math.sin(d), Math.cos(d) * Math.sin(a)); };
/** How far out the view may go: until the whole earth and some sky round it fit, on an upright phone too. */
export const farthest = (view: THREE.PerspectiveCamera) => Math.min(8, Math.max(4.5, 1 / Math.sin(Math.atan(Math.tan((view.fov * RAD) / 2) * view.aspect * 0.84))));
const smooth = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

type Star = [ra: number, dec: number, mag: number, tint?: number];
const RED = 0xffb27d, BLUE = 0xbcd2ff;
/** The figures: their stars and which of them are joined. */
const FIGURES: { name: M; stars: Star[]; lines: number[][] }[] = [
  { name: ['Orion', '오리온자리', 'Орион', '猎户座'], stars: [[88.79, 7.41, 0.5, RED], [78.63, -8.2, 0.1, BLUE], [81.28, 6.35, 1.6, BLUE], [83, -0.3, 2.2, BLUE], [84.05, -1.2, 1.7, BLUE], [85.19, -1.94, 1.8, BLUE], [86.94, -9.67, 2.1, BLUE], [83.78, 9.93, 3.4]], lines: [[7, 0, 5, 6, 1, 3, 2, 7], [0, 2], [3, 4, 5]] },
  { name: ['Big Dipper', '북두칠성', 'Большой Ковш', '北斗七星'], stars: [[165.93, 61.75, 1.8, 0xffdcae], [165.46, 56.38, 2.4], [178.46, 53.69, 2.4], [183.86, 57.03, 3.3], [193.51, 55.96, 1.8], [200.98, 54.93, 2.2], [206.89, 49.31, 1.9, BLUE]], lines: [[0, 1, 2, 3, 0], [3, 4, 5, 6]] },
  { name: ['Little Dipper', '작은곰자리', 'Малая Медведица', '小熊座'], stars: [[37.95, 89.26, 2], [263.05, 86.59, 4.3], [251.49, 82.04, 4.2], [236.01, 77.79, 4.3], [244.38, 75.76, 4.9], [230.18, 71.83, 3], [222.68, 74.16, 2.1, RED]], lines: [[0, 1, 2, 3, 4, 5, 6, 3]] },
  { name: ['Cassiopeia', '카시오페이아자리', 'Кассиопея', '仙后座'], stars: [[2.29, 59.15, 2.3], [10.13, 56.54, 2.2, 0xffd09c], [14.18, 60.72, 2.2, BLUE], [21.45, 60.24, 2.7], [28.6, 63.67, 3.4]], lines: [[0, 1, 2, 3, 4]] },
  { name: ['Cygnus', '백조자리', 'Лебедь', '天鹅座'], stars: [[310.36, 45.28, 1.25], [305.56, 40.26, 2.2], [299.08, 35.08, 3.9], [292.68, 27.96, 3.1, 0xffcf96], [296.24, 45.13, 2.9], [311.55, 33.97, 2.5]], lines: [[0, 1, 2, 3], [4, 1, 5]] },
  { name: ['Lyra', '거문고자리', 'Лира', '天琴座'], stars: [[279.23, 38.78, 0, BLUE], [281.19, 37.61, 4.3], [282.52, 33.36, 3.5], [284.74, 32.69, 3.3], [283.63, 36.9, 4.3]], lines: [[0, 1, 2, 3, 4, 1]] },
  { name: ['Aquila', '독수리자리', 'Орёл', '天鹰座'], stars: [[297.7, 8.87, 0.8], [296.56, 10.61, 2.7, RED], [298.83, 6.41, 3.7], [302.83, -0.82, 3.2], [291.37, 3.11, 3.4], [286.56, -4.88, 3.4], [286.35, 13.86, 3]], lines: [[1, 0, 2, 3], [0, 4, 5], [4, 6]] },
  { name: ['Scorpius', '전갈자리', 'Скорпион', '天蝎座'], stars: [[241.36, -19.81, 2.6], [240.08, -22.62, 2.3], [239.71, -26.11, 2.9], [245.3, -25.59, 2.9], [247.35, -26.43, 1, 0xff9a68], [248.97, -28.22, 2.8], [252.54, -34.29, 2.3], [252.97, -38.05, 3], [253.65, -42.36, 3.6], [258.04, -43.24, 3.3], [264.33, -43, 1.9], [266.9, -40.13, 3], [265.62, -39.03, 2.4], [263.4, -37.1, 1.6, BLUE]], lines: [[0, 1, 2], [1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]] },
  { name: ['Sagittarius', '궁수자리', 'Стрелец', '人马座'], stars: [[276.04, -34.38, 1.85], [275.25, -29.83, 2.7], [276.99, -25.42, 2.8], [283.82, -26.3, 2], [281.41, -26.99, 3.2], [286.74, -27.67, 3.3], [285.65, -29.88, 2.6], [271.45, -30.42, 3]], lines: [[7, 1, 0, 7], [1, 2, 4, 3, 5, 6, 4, 1], [6, 0]] },
  { name: ['Leo', '사자자리', 'Лев', '狮子座'], stars: [[152.09, 11.97, 1.4, BLUE], [151.83, 16.76, 3.5], [154.99, 19.84, 2, 0xffcf96], [154.17, 23.42, 3.4], [148.19, 26.01, 3.9], [146.46, 23.77, 3], [168.53, 20.52, 2.6], [177.26, 14.57, 2.1], [168.56, 15.43, 3.3]], lines: [[0, 1, 2, 3, 4, 5], [2, 6, 7, 8, 0], [6, 8]] },
  { name: ['Taurus', '황소자리', 'Телец', '金牛座'], stars: [[68.98, 16.51, 0.9, RED], [81.57, 28.61, 1.65, BLUE], [84.41, 21.14, 3], [67.15, 19.18, 3.5], [64.95, 15.63, 3.6], [60.17, 12.49, 3.4]], lines: [[1, 3, 4, 0, 2], [4, 5]] },
  { name: ['Gemini', '쌍둥이자리', 'Близнецы', '双子座'], stars: [[113.65, 31.89, 1.6], [116.33, 28.03, 1.1, 0xffcf96], [107.78, 30.25, 4.3], [100.98, 25.13, 3], [95.74, 22.51, 2.9], [110.03, 21.98, 3.5], [106.03, 20.57, 3.9], [99.43, 16.4, 1.9]], lines: [[4, 3, 2, 0, 1, 5, 6, 7]] },
  { name: ['Canis Major', '큰개자리', 'Большой Пёс', '大犬座'], stars: [[101.29, -16.72, -1.46, BLUE], [95.67, -17.96, 2, BLUE], [105.76, -23.83, 3], [107.1, -26.39, 1.8], [111.02, -29.3, 2.4], [104.66, -28.97, 1.5, BLUE]], lines: [[1, 0, 2, 3, 4], [3, 5]] },
  { name: ['Southern Cross', '남십자성', 'Южный Крест', '南十字座'], stars: [[186.65, -63.1, 0.8, BLUE], [191.93, -59.69, 1.25, BLUE], [187.79, -57.11, 1.6, RED], [183.79, -58.75, 2.8]], lines: [[0, 2], [1, 3]] },
  { name: ['Pegasus', '페가수스자리', 'Пегас', '飞马座'], stars: [[346.19, 15.21, 2.5], [345.94, 28.08, 2.4, RED], [2.1, 29.09, 2.1], [3.31, 15.18, 2.8], [340.37, 10.83, 3.4], [332.55, 6.2, 3.5], [326.05, 9.88, 2.4, 0xffcf96], [9.83, 30.86, 3.3], [17.43, 35.62, 2.1, RED], [30.97, 42.33, 2.1]], lines: [[0, 1, 2, 3, 0, 4, 5, 6], [2, 7, 8, 9]] },
  { name: ['Virgo', '처녀자리', 'Дева', '室女座'], stars: [[201.3, -11.16, 1, BLUE], [190.42, -1.45, 2.7], [193.9, 3.4, 3.4], [195.54, 10.96, 2.8], [177.67, 1.76, 3.6], [203.67, -0.6, 3.4]], lines: [[4, 1, 2, 3], [1, 0, 5, 2]] },
  { name: ['Boötes', '목동자리', 'Волопас', '牧夫座'], stars: [[213.92, 19.18, 0, 0xffc58a], [221.25, 27.07, 2.4], [228.88, 33.31, 3.5], [225.49, 40.39, 3.5], [218.02, 38.31, 3], [217.96, 30.37, 3.6], [208.67, 18.4, 2.7]], lines: [[6, 0, 1, 2, 3, 4, 5, 0]] },
];
/** Bright ones outside them, and the Pleiades. */
const LONE: Star[] = [[95.99, -52.7, -0.7], [24.43, -57.24, 0.5, BLUE], [344.41, -29.62, 1.2], [79.17, 46, 0.1, 0xffe2b0], [114.83, 5.22, 0.3], [219.9, -60.83, -0.3, 0xffe9c4], [210.96, -60.37, 0.6, BLUE],
  [56.87, 24.1, 2.9, BLUE], [56.2, 24.37, 3.9, BLUE], [57.29, 24.05, 3.6, BLUE], [56.46, 24.37, 4, BLUE], [56.58, 23.95, 4.1, BLUE], [56.3, 24.47, 4.3, BLUE]];

const POLE = at(192.86, 27.13), HEART = at(266.4, -28.94);   // of the galaxy
const QUAD = 'varying vec2 at; void main(){ at = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const NOISE = `
  float h3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float cloud(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { s += a * n3(p); p = p * 2.07 + 11.3; a *= 0.52; } return s; }`;
const back = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const;

export class Space {
  readonly group = new THREE.Group();
  private vault = new THREE.Group();     // what stands still among the stars
  private ahead = new THREE.Vector3();
  private open = { value: 0 };           // 0 near the ground, 1 all the way out
  private milk: THREE.WebGLRenderTarget | null = null;
  private band: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private lines: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private names: THREE.Sprite[] = []; private lang = '';
  private sun: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private moon: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private trail: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private sunAt = new THREE.Vector3(); private moonAt = new THREE.Vector3(); private right = new THREE.Vector3(); private top = new THREE.Vector3();
  private placed = false; private looked = 0; private r = 20; private along = -1; private spot = { x: -0.7, y: 0.6 };
  /** On the way out the globe turns under the fingers (and at the start it flies to one's own land): so long the sun waits in its
   *  corner. From the first turn of the globe at a steady height it belongs to the sky. */
  private held = true; private was = { far: -1, f: new THREE.Vector3() };
  private fall = { next: 12, t: 9 };
  /** The turn: the moon goes through its phases with it. */
  turn = 1;

  constructor() {
    this.band = new THREE.Mesh(new THREE.SphereGeometry(R * 1.05, 48, 32), new THREE.ShaderMaterial({
      ...back, side: THREE.BackSide, uniforms: { sky: { value: null }, open: this.open },
      vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D sky; uniform float open; varying vec3 p;
        void main() { vec3 d = normalize(p); vec2 uv = vec2(atan(d.z, d.x) / 6.2831853 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.1415927 + 0.5);
          vec3 c = textureLod(sky, uv, 0.0).rgb * mix(0.3, 1.0, open);
          c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;   // no steps in the dark
          gl_FragColor = vec4(max(c, 0.0), 1.0); }`,
    }));
    this.points = this.stars();
    const pos: number[] = [];
    for (const f of FIGURES) for (const l of f.lines) for (let i = 1; i < l.length; i++) {
      const a = at(f.stars[l[i - 1]][0], f.stars[l[i - 1]][1]), b = at(f.stars[l[i]][0], f.stars[l[i]][1]), gap = Math.min(0.3, 0.012 / a.distanceTo(b));   // a line stops short of its stars
      for (const k of [gap, 1 - gap]) pos.push(...a.clone().lerp(b, k).setLength(R).toArray());
    }
    this.lines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)), new THREE.LineBasicMaterial({ transparent: true, depthWrite: false, color: 0x8fb4e8, opacity: 0, toneMapped: false }));
    const plane = new THREE.PlaneGeometry(2, 2);
    // the sun: a white disc in a soft glow that thins out evenly on every side
    this.sun = new THREE.Mesh(plane, new THREE.ShaderMaterial({ ...back, uniforms: { open: this.open }, vertexShader: QUAD, fragmentShader: `uniform float open; varying vec2 at;
      void main() { float r = length(at) * 9.0; if (r > 9.0) discard;
        float disc = 1.0 - smoothstep(0.94, 1.03, r), edge = pow(1.0 - r / 9.0, 2.0);
        vec3 glow = vec3(1.0, 0.86, 0.62) * 0.95 * exp(-max(r - 0.9, 0.0) * 1.5) + vec3(1.0, 0.66, 0.36) * 0.34 * exp(-r * 0.62) + vec3(0.42, 0.5, 0.8) * 0.06 * exp(-r * 0.25);
        gl_FragColor = vec4((vec3(1.0, 0.985, 0.94) * disc + glow * edge) * open, 1.0); }` }));
    this.moon = new THREE.Mesh(plane, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { open: this.open, face: { value: null }, sun: { value: new THREE.Vector3(0, 0, 1) } }, vertexShader: QUAD, fragmentShader: `uniform sampler2D face; uniform vec3 sun; uniform float open; varying vec2 at;
      void main() { vec2 p = at * 1.35; float r = length(p); float px = fwidth(r);
        float body = 1.0 - smoothstep(1.0 - px * 1.5, 1.0, r); vec3 n = vec3(p, sqrt(max(0.0, 1.0 - r * r)));
        vec2 uv = p * 0.5 + 0.5; const float e = 1.0 / 256.0; vec4 f = texture2D(face, uv);
        vec2 slope = vec2(texture2D(face, uv + vec2(e, 0.0)).g - texture2D(face, uv - vec2(e, 0.0)).g, texture2D(face, uv + vec2(0.0, e)).g - texture2D(face, uv - vec2(0.0, e)).g);
        float l = dot(normalize(n - vec3(slope * 1.9, 0.0)), sun), day = smoothstep(-0.03, 0.5, l) * (0.55 + 0.45 * max(l, 0.0));
        vec3 c = vec3(1.0, 0.97, 0.91) * f.r * day * 1.12 + vec3(0.03, 0.042, 0.066) * f.r;   // the dark side has a little light from the earth
        float halo = exp(-max(r - 1.0, 0.0) * 9.0) * smoothstep(1.35, 1.0, r) * 0.1 * (1.0 - body) * max(0.2, sun.z);
        gl_FragColor = vec4(mix(vec3(0.75, 0.84, 1.0), c, body), max(body, halo) * open); }` }));
    this.trail = new THREE.Mesh(plane, new THREE.ShaderMaterial({ ...back, uniforms: { t: { value: 1 }, open: this.open }, vertexShader: QUAD, fragmentShader: `uniform float t, open; varying vec2 at;
      void main() { float x = at.x * 0.5 + 0.5, head = t * 1.25, d = head - x; if (d < 0.0) discard;
        gl_FragColor = vec4(vec3(0.86, 0.93, 1.0) * exp(-d * 6.0) * smoothstep(1.0, 0.0, abs(at.y)) * sin(min(t, 1.0) * 3.1416) * open, 1.0); }` }));
    this.vault.add(this.band, this.points, this.lines); this.vault.matrixAutoUpdate = false; this.group.add(this.vault, this.sun, this.moon, this.trail);
    [this.band, this.points, this.lines, this.sun, this.moon, this.trail].forEach((o, i) => { o.renderOrder = -30 + i; o.frustumCulled = false; });
    this.trail.visible = false;
  }

  private stars() {
    const pos: number[] = [], look: number[] = [], c = new THREE.Color(), put = (v: THREE.Vector3, size: number, light: number) => { pos.push(...v.toArray().map((x) => x * R)); look.push(c.r, c.g, c.b, size, light); };
    // most of the faint ones gather along the Milky Way
    const v = new THREE.Vector3(), n = onTouch() ? 5000 : 13000;
    for (let i = 0; i < n; i++) {
      v.randomDirection(); const milky = i % 5 < 3; if (milky) v.addScaledVector(POLE, -v.dot(POLE) * (0.7 + Math.random() * 0.28)).normalize();
      const m = Math.pow(Math.random(), milky ? 12 : 6); c.setHSL(Math.random() < 0.25 ? 0.08 : 0.6, 0.15 + Math.random() * 0.4, 0.82);
      put(v, (milky ? 1.35 : 1.6) + m * 2.4, 0.24 + Math.random() * 0.36 + m * 0.4);
    }
    for (const [ra, dec, mag, tint] of [...FIGURES.flatMap((f) => f.stars), ...LONE]) { c.setHex(tint ?? 0xeef3ff, THREE.LinearSRGBColorSpace); put(at(ra, dec), Math.max(3.4, 8.4 - mag * 1.2), Math.min(1.25, 1.3 - mag * 0.1)); }
    const g = new THREE.BufferGeometry(), b = new THREE.InterleavedBuffer(new Float32Array(look), 5);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('tint', new THREE.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute('look', new THREE.InterleavedBufferAttribute(b, 2, 3));
    return new THREE.Points(g, new THREE.ShaderMaterial({ ...back, uniforms: { px: { value: 1 }, open: this.open },
      vertexShader: 'attribute vec3 tint; attribute vec2 look; uniform float px, open; varying vec3 c; void main(){ c = tint * look.y * mix(0.8, 1.0, open); gl_PointSize = look.x * px * 1.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec3 c; void main(){ float r = length(gl_PointCoord * 2.0 - 1.0); gl_FragColor = vec4(c * (exp(-r * r * 7.0) + 0.16 * max(0.0, 1.0 - r) * (1.0 - r)) * smoothstep(1.0, 0.8, r), 1.0); }' }));
  }

  /** All that takes time, before the first picture. */
  ready(r: THREE.WebGLRenderer) { this.paint(r); this.write(); }

  /** Paint the Milky Way once, on the graphics card; again when that was lost. */
  paint(r: THREE.WebGLRenderer) {
    const w = onTouch() ? 1536 : 3072, m = new THREE.ShaderMaterial({ uniforms: { pole: { value: POLE }, heart: { value: HEART } }, vertexShader: 'varying vec2 at; void main(){ at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `
      uniform vec3 pole, heart; varying vec2 at; ${NOISE}
      vec3 dir(float ra, float dec) { float a = radians(ra + 180.0), d = radians(dec); return vec3(-cos(d) * cos(a), sin(d), cos(d) * sin(a)); }
      float puff(vec3 d, vec3 c, float s) { return exp(-(1.0 - dot(d, c)) / (s * s)); }
      void main() {
        float a = (at.x - 0.5) * 6.2831853, e = (at.y - 0.5) * 3.1415927; vec3 d = vec3(cos(e) * cos(a), sin(e), cos(e) * sin(a));
        vec3 w = d + (vec3(cloud(d * 2.6), cloud(d * 2.6 + 7.0), cloud(d * 2.6 + 19.0)) - 0.5) * 0.22;
        float b = dot(w, pole), in1 = max(0.0, dot(d, heart)), core = pow(in1, 6.0);
        float wide = 0.085 + 0.09 * core, band = exp(-b * b / (wide * wide)), veil = exp(-b * b / 0.09);
        float lumps = smoothstep(0.28, 0.78, cloud(d * 7.0 + 3.0)), fine = cloud(d * 34.0);
        float dust = smoothstep(0.44, 0.66, cloud(w * vec3(6.0) + 41.0)) * exp(-pow(b / (0.06 + 0.05 * core), 2.0)) * (0.45 + 0.55 * smoothstep(-0.3, 0.7, dot(d, heart)));
        float light = band * (0.28 + 0.72 * lumps) * (0.55 + 0.9 * fine) * (0.42 + 1.05 * core + 0.25 * in1) * (1.0 - 0.86 * dust) + veil * 0.05;
        vec3 c = mix(vec3(0.50, 0.62, 0.92), vec3(1.0, 0.80, 0.58), clamp(core * 1.1 + dust * 0.3, 0.0, 1.0)) * light * 0.5;
        c += vec3(0.95, 0.35, 0.45) * band * smoothstep(0.62, 0.8, cloud(d * 15.0 + 80.0)) * 0.05;   // glowing gas
        c += vec3(0.62, 0.70, 0.95) * (puff(d, dir(80.9, -69.8), 0.055) * (0.4 + fine) * 0.2 + puff(d, dir(13.2, -72.8), 0.032) * 0.15);   // the clouds of Magellan
        c += vec3(0.95, 0.88, 0.80) * puff(d, dir(10.7, 41.3), 0.013) * 0.22 + vec3(0.95, 0.55, 0.75) * puff(d, dir(83.8, -5.4), 0.009) * 0.3;   // Andromeda, the nebula in Orion
        gl_FragColor = vec4(c, 1.0);
      }` });
    this.milk?.dispose();
    this.milk = new THREE.WebGLRenderTarget(w, w / 2, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping });
    const stage = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), was = r.getRenderTarget(); quad.frustumCulled = false; stage.add(quad);
    r.setRenderTarget(this.milk); r.render(stage, new THREE.Camera()); r.setRenderTarget(was);
    quad.geometry.dispose(); m.dispose(); this.band.material.uniforms.sky.value = this.milk.texture;
    this.moon.material.uniforms.face.value ??= moonFace();
  }

  private write() {
    this.lang = getLang(); for (const n of this.names) { n.material.map?.dispose(); n.material.dispose(); this.group.remove(n); }
    this.names = FIGURES.map((f) => {
      const text = say(f.name), cv = document.createElement('canvas'), c = cv.getContext('2d')!, font = '500 26px Pretendard, Inter, "Noto Sans KR", "Noto Sans SC", sans-serif'; c.font = font;
      cv.width = Math.ceil(c.measureText(text).width) + 12; cv.height = 38; c.font = font; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#a9c4ea'; c.fillText(text, cv.width / 2, 20);
      const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace;
      const n = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0, toneMapped: false })), mid = new THREE.Vector3();
      for (const s of f.stars) mid.add(at(s[0], s[1]));
      const low = f.stars.reduce((a, s) => (s[1] < a[1] ? s : a)), m = mid.normalize(), dec = Math.asin(m.y) / RAD;   // under the figure
      const down = Math.min(dec, low[1]) - 2.4; n.position.copy(at((Math.atan2(m.z, -m.x) / RAD) - 180, Math.max(-86, down))).multiplyScalar(R);
      n.userData = { wide: cv.width / 38, at: n.position.clone() }; n.renderOrder = -26; n.frustumCulled = false; this.group.add(n); return n;
    });
  }

  /** Where the light on the earth comes from when the sun can be seen: from its side, yet never from behind the earth, or the
   *  map would lie in the dark. `dir` is what it is near the ground. */
  light(view: THREE.PerspectiveCamera, far: number, dir: THREE.Vector3) {
    const o = smooth(far); if (!this.placed || o <= 0) return;
    const to = view.position.clone().normalize(), z = this.sunAt.dot(to), side = this.sunAt.clone().addScaledVector(to, -z);
    dir.lerp(side.multiplyScalar(0.95).addScaledVector(to, 0.8 + Math.max(0, z) * 0.6).normalize(), o).normalize();
  }

  /** Before each frame. `far`: the way out, 0 to 1. */
  draw(view: THREE.PerspectiveCamera, host: HTMLElement, far: number, dt: number, px: number) {
    const o = this.open.value = smooth(far), g = this.group; g.position.copy(view.position);
    this.points.material.uniforms.px.value = px;
    const f = view.getWorldDirection(this.ahead), w = WIDE - 1;   // drawn out along the line of sight, all angles shrink alike
    this.vault.matrix.set(1 + w * f.x * f.x, w * f.x * f.y, w * f.x * f.z, 0, w * f.x * f.y, 1 + w * f.y * f.y, w * f.y * f.z, 0, w * f.x * f.z, w * f.y * f.z, 1 + w * f.z * f.z, 0, 0, 0, 0, 1); this.vault.matrixWorldNeedsUpdate = true;
    const figures = smooth((far - 0.35) / 0.5); this.lines.visible = figures > 0.01; this.lines.material.opacity = figures * 0.36;
    if (figures > 0.01 && this.lang !== getLang()) this.write();
    const up = Math.tan((view.fov * RAD) / 2), h = host.clientHeight || 1, unit = (2 * up * R) / h;   // the size of a pixel out there
    for (const n of this.names) {
      const p = n.userData.at as THREE.Vector3, deep = p.dot(f); n.visible = this.lines.visible && deep > R * 0.3; if (!n.visible) continue;
      n.position.copy(p).addScaledVector(f, w * deep); n.material.opacity = figures * 0.62; const tall = 17 * unit * (WIDE * deep / R); n.scale.set(n.userData.wide * tall, tall, 1);
    }
    if (o <= 0.01) { this.sun.visible = this.moon.visible = this.trail.visible = this.placed = false; this.held = true; return; }

    // sun and moon stand among the stars and move with them. Whenever one comes out into space, the sun is in the upper
    // corner on the side the light comes from (on a phone in the other one, for the map's own button is there); the moon runs round the sky with the turns, and its phase is what the sun makes of it
    const right = this.right.setFromMatrixColumn(view.matrixWorld, 0), top = this.top.setFromMatrixColumn(view.matrixWorld, 1), now = performance.now();
    const was = this.was; if (o < 0.05) this.held = true;
    if (o > 0.6 && Math.abs(far - was.far) < 1e-4 && was.f.dot(f) < 1 - 1e-7) this.held = false;
    was.far = far; was.f.copy(f);
    if (!this.placed || now - this.looked > 400) {
      this.looked = now; const { box, clear } = clearPart(host), W = clear.r - clear.l, H = clear.b - clear.t; this.r = Math.max(13, Math.min(40, Math.min(W, H) * 0.045));
      this.spot = { x: ((W < 520 ? clear.r - W * 0.15 : clear.l + Math.max(this.r * 2.1, W * 0.17)) / box.width) * 2 - 1, y: 1 - ((clear.t + Math.max(this.r * 2, H * 0.24)) / box.height) * 2 };
    }
    if (!this.placed || this.held) { this.sunAt.copy(f).addScaledVector(right, this.spot.x * up * view.aspect * WIDE).addScaledVector(top, this.spot.y * up * WIDE).normalize(); this.placed = true; }
    const goal = 60 + (this.turn * 40) % 240; this.along = this.along < 0 ? goal : this.along + (goal - this.along) * (1 - Math.exp(-dt / 1.5));
    const dec = Math.asin(this.sunAt.y) + 0.16 * Math.sin(this.along * RAD), ra = Math.atan2(this.sunAt.z, this.sunAt.x) + this.along * RAD, m = this.moonAt.set(Math.cos(dec) * Math.cos(ra), Math.sin(dec), Math.cos(dec) * Math.sin(ra));
    const stand = (o: THREE.Object3D, p: THREE.Vector3, r: number) => {
      const deep = p.dot(f); o.visible = deep > 0.3; if (!o.visible) return;
      o.position.copy(p).addScaledVector(f, w * deep).multiplyScalar(R * 0.98); o.quaternion.copy(view.quaternion); o.scale.setScalar(r * unit * WIDE * deep * 0.98);
    };
    stand(this.sun, this.sunAt, this.r * 0.62 * 9); stand(this.moon, m, this.r * 1.35);
    this.moon.material.uniforms.sun.value.set(this.sunAt.dot(right), this.sunAt.dot(top), -this.sunAt.dot(m)).normalize();
    const put = (q: THREE.Object3D, x: number, y: number, r: number) => {
      q.position.set(x * up * view.aspect, y * up, -1).multiplyScalar(R * 0.98).applyQuaternion(view.quaternion); q.quaternion.copy(view.quaternion); q.scale.setScalar(r * unit);
    };

    // now and then a shooting star
    const fall = this.fall; fall.next -= far > 0.7 ? dt : 0; fall.t += dt / 0.95;
    if (fall.next <= 0) {
      fall.next = 16 + Math.random() * 22; fall.t = 0;
      const x = (Math.random() * 1.5 - 0.85), y = 0.35 + Math.random() * 0.5, l = 70 + Math.random() * 90, tilt = -0.35 - Math.random() * 0.5;
      put(this.trail, x, y, 1); this.trail.scale.set(l * unit, 1.3 * unit, 1); this.trail.rotateZ(Math.random() < 0.5 ? tilt : Math.PI - tilt);
    }
    this.trail.visible = fall.t < 1.1; this.trail.material.uniforms.t.value = Math.min(1.1, fall.t);
  }

  dispose() {
    this.milk?.dispose(); this.moon.material.uniforms.face.value?.dispose();
    for (const n of this.names) { n.material.map?.dispose(); n.material.dispose(); }
    for (const m of [this.band, this.points, this.lines, this.sun, this.moon, this.trail]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
  }
}

/** The face of the moon as it is seen from here: red says how bright the ground is, green how high. */
function moonFace() {
  const N = 256, light = new Float32Array(N * N).fill(0.8), high = new Float32Array(N * N).fill(0.5);
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const lat = Array.from({ length: 33 * 33 }, rnd), grid = (x: number, y: number, n: number) => { const X = (x / N) * n, Y = (y / N) * n, i = X | 0, j = Y | 0, f = X - i, g = Y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), q = (a: number, b: number) => lat[(b % 33) * 33 + (a % 33)]; return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v; };
  // the dark plains, in their places: x, y from the middle, width, height, depth
  const SEAS = [[-0.28, 0.52, 0.3, 0.26, 1], [0.27, 0.45, 0.19, 0.17, 1], [0.48, 0.14, 0.24, 0.17, 1], [0.82, 0.29, 0.1, 0.13, 1], [0.72, -0.08, 0.13, 0.2, 0.85], [0.5, -0.26, 0.1, 0.11, 0.8], [-0.66, 0.22, 0.26, 0.42, 0.85], [-0.3, -0.33, 0.21, 0.19, 0.75], [-0.6, -0.4, 0.12, 0.13, 0.9], [-0.05, 0.8, 0.5, 0.05, 0.6], [-0.38, 0.05, 0.22, 0.16, 0.6], [0.02, 0.2, 0.12, 0.08, 0.5]];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const n1 = grid(i, j, 6), n2 = grid(i, j, 14), n3 = grid(i, j, 32), x = (i / N) * 2 - 1 + (n1 - 0.5) * 0.12 + (n2 - 0.5) * 0.09, y = (j / N) * 2 - 1 + (n2 - 0.5) * 0.12 + (n3 - 0.5) * 0.05; let d = 0;
    for (const [a, b, w, h, k] of SEAS) { const q = ((x - a) / w) ** 2 + ((y - b) / h) ** 2; d = Math.max(d, k * (1 - smooth((q - 0.55) / 0.8))); }
    light[j * N + i] = (0.86 - d * 0.42) * (0.88 + 0.14 * n2 + 0.1 * n3); high[j * N + i] += (n3 - 0.5) * 0.1 * (1 - d * 0.8) - d * 0.05;
  }
  const crater = (cx: number, cy: number, r: number, deep: number, bright: number) => {
    for (let j = Math.max(0, (cy - r * 1.6) | 0); j < Math.min(N, cy + r * 1.6); j++) for (let i = Math.max(0, (cx - r * 1.6) | 0); i < Math.min(N, cx + r * 1.6); i++) {
      const d = Math.hypot(i - cx, j - cy) / r; if (d > 1.6) continue;
      high[j * N + i] += d < 1 ? deep * (d * d * 1.5 - 1) : deep * 0.5 * (1 - (d - 1) / 0.6); light[j * N + i] += bright * (d < 1 ? 0.6 : 1 - (d - 1) / 0.6);
    }
  };
  for (let i = 0; i < 420; i++) { const a = rnd() * 6.283, q = Math.sqrt(rnd()) * 0.98, y = Math.sin(a) * q, r = 1.2 + rnd() ** 5 * 11; if (y > 0 && rnd() < 0.45) continue; crater((Math.cos(a) * q + 1) * N / 2, (y + 1) * N / 2, r, 0.1 + rnd() * 0.12, 0.03); }
  // young bright ones with their pale surroundings: Tycho, Copernicus, Kepler, Aristarchus
  for (const [x, y, r, w] of [[-0.14, -0.68, 5, 46], [-0.33, 0.17, 5, 22], [-0.61, 0.14, 2.6, 13], [-0.68, 0.4, 2.6, 10]]) {
    const cx = (x + 1) * N / 2, cy = (y + 1) * N / 2; crater(cx, cy, r, 0.2, 0.12);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const d = Math.hypot(i - cx, j - cy) / w; if (d < 1) light[j * N + i] += (1 - d) ** 2 * 0.16 * (0.5 + grid(i, j, 32)); }
  }
  const out = new Uint8Array(N * N * 4); for (let i = 0; i < N * N; i++) { out[i * 4] = Math.max(0, Math.min(1, light[i])) * 255; out[i * 4 + 1] = Math.max(0, Math.min(1, high[i])) * 255; out[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(out, N, N); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
