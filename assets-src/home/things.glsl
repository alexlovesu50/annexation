// Three things of a knight, modelled as distance fields and ray-marched: OBJ 0 crossed lances, 1 a helm laid on a cushion, 2 a victory banner.
#define PI 3.14159265
uniform vec2 uRes; uniform vec2 uJit; out vec4 outC;
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float ell(vec3 p, vec3 r) { float a = length(p / r), b = length(p / (r * r)); return a * (a - 1.) / b; }
float cyl(vec3 p, float r, float y0, float y1) { vec2 d = vec2(length(p.xz) - r, abs(p.y - .5 * (y0 + y1)) - .5 * (y1 - y0)); return min(max(d.x, d.y), 0.) + length(max(d, 0.)); }
float ring(vec3 p, float y, float R, float r) { return length(vec2(length(p.xz) - R, p.y - y)) - r; }
float cone(vec3 p, float r0, float r1, float y0, float y1) { float t = clamp((p.y - y0) / (y1 - y0), 0., 1.); float d = (length(p.xz) - mix(r0, r1, t)) * .93; return max(d, abs(p.y - .5 * (y0 + y1)) - .5 * (y1 - y0)); }
float rbox(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - r; }
vec2 U(vec2 a, float d, float m) { return d < a.x ? vec2(d, m) : a; }
// a spearhead with four faces, from y0, widest at ym, to the point y1
float blade(vec3 p, float a, float b, float y0, float ym, float y1) { vec3 q = vec3(abs(p.x), p.y, abs(p.z)); vec3 n1 = normalize(vec3(1. / a, 1. / (y1 - ym), 1. / b)), n0 = normalize(vec3(1. / a, -1. / (ym - y0), 1. / b)); return max(dot(q - vec3(0, y1, 0), n1), dot(q - vec3(0, y0, 0), n0)); }
// nearest point of a bend A-B-C: distance and how far along
vec2 bez(vec3 p, vec3 A, vec3 B, vec3 C) { float bt = 0., bd = 1e9; for (int i = 0; i <= 10; i++) { float t = float(i) / 10.; vec3 q = mix(mix(A, B, t), mix(B, C, t), t) - p; float d = dot(q, q); if (d < bd) { bd = d; bt = t; } } float w = .05; for (int i = 0; i < 5; i++) { for (int s = -1; s < 2; s += 2) { float t = clamp(bt + float(s) * w, 0., 1.); vec3 q = mix(mix(A, B, t), mix(B, C, t), t) - p; float d = dot(q, q); if (d < bd) { bd = d; bt = t; } } w *= .5; } return vec2(sqrt(bd), bt); }
// 1 steel 2 gold 3 wood 4 pennon 5 lining 6 plume 7 velvet 8 banner 9 enamel
#if OBJ == 0
vec2 lance(vec3 p) {
  vec2 h = vec2(cyl(p, .046, -1.02, .60), 3.);
  h = U(h, blade(p, .150, .050, .60, .76, 1.10) - .006, 1.);
  float g = cone(p, .060, .078, .50, .60); g = min(g, cone(p, .078, .040, .60, .68)); g = min(g, ring(p, .60, .066, .024)); g = min(g, ring(p, .50, .052, .017)); g = min(g, ring(p, .12, .048, .014)); g = min(g, cone(p, .030, .064, -1.10, -.98)); g = min(g, ring(p, -.97, .056, .017)); h = U(h, g, 2.);
  float L = .66, x = p.x / L, y = p.y - .31, k = clamp(x, 0., 1.), z = p.z - (.075 * sin(k * 7.4 + y * 2. - .5) * smoothstep(0., .5, k) + .03 * sin(k * 15. + y * 7.) * k);
  float hh = .180 * (1. - .30 * k), o = abs(y - .03 * k) - hh; o = max(o, p.x - L + max(0., .26 - 1.55 * abs(y - .03 * k))); o = max(o, -p.x - .02);
  float c = max(abs(z) - .009, o * .8) * .62; h = U(h, c, 4.); return h; }
vec2 map(vec3 p) { float a = .465; vec3 q = p - vec3(0, -.02, .062); q.xy *= rot(a); vec2 h = lance(q); q = vec3(-p.x, p.y + .02, p.z + .062); q.xy *= rot(a); vec2 g = lance(q); if (g.x < h.x) h = g;
  vec3 b = (p - vec3(0, -.02, .125)).xzy; h = U(h, max(ell(b, vec3(.150, .070, .150)), -b.y - .03), 2.); h = U(h, ring(b, .032, .118, .020), 2.); h = U(h, ell(b - vec3(0, .035, 0), vec3(.094, .058, .094)), 9.); return h; }
#elif OBJ == 1
vec3 hs(vec3 p) { p -= vec3(-.02, -.02, 0); p.xy *= rot(.10); p.xz *= rot(-.70); return p; }
float skull(vec3 p) { float d = ell(p - vec3(0, .13, -.02), vec3(.385, .440, .455)); float n = length((p.xz - vec2(0, -.01)) / vec2(1., 1.16)); float w = mix(.300, .345, smoothstep(-.10, -.46, p.y)) ; float c = max((n - w) * .86, abs(p.y + .20) - .245); return smin(d, c, .12); }
vec2 map(vec3 P) {
  vec3 p = hs(P); vec2 h = vec2(1e9, 0.);
  float s = skull(p), sh = max(s, -(s + .026)); sh = max(sh, p.y - 2.); sh = max(sh, -(p.y + .435));
  float ax = abs(p.x), op = rbox(p - vec3(0, .090, .42), vec3(.285, .165, .36), .09); sh = smax(sh, -op, .012);
  h = U(h, sh, s < -.014 ? 5. : 1.);
  h = U(h, max(s + .030, -op * .0 - (s + .036)), 5.);
  // gold: lip of the opening, foot of the helm, comb
  float lip = length(vec2(max(s, -s) - .0, op)) - .017; h = U(h, max(lip, -p.z + .02), 2.);
  h = U(h, max(abs(s - .010) - .016, abs(p.y + .405) - .030), 2.); h = U(h, max(abs(s - .006) - .012, abs(p.y + .335) - .009), 2.);
  float comb = max(max(s - .052, ax - .020), -p.y + .16); comb = max(comb, p.z - .30); h = U(h, comb - .006, 2.);
  for (int i = 0; i < 5; i++) { float a = 1.75 + float(i) * .38; vec3 c = vec3(.348 * sin(a), -.255, .395 * cos(a)); h = U(h, length(vec3(ax, p.yz) - c) - .020, 2.); }
  // the visor, thrown open: a pointed shell turned up on its pins
  vec3 v = p - vec3(0, .115, -.02); v.yz *= rot(.92); float nose = .20 * exp(-v.x * v.x * 22. - (v.y + .02) * (v.y + .02) * 34.); float vd = ell(vec3(v.xy, v.z - nose * smoothstep(.2, .45, v.z)), vec3(.428, .285, .500)) * .80; float vs = max(vd, -(vd + .022)); vs = smax(vs, -v.z + .05, .01);
  float slit = max(abs(v.y - .085) - .016, abs(abs(v.x) - .150) - .115); vs = max(vs, -slit); for (int i = 0; i < 4; i++) vs = max(vs, -(length(vec2(abs(v.x) - .060 - .055 * float(i), v.y + .060 - .010 * float(i))) - .014));
  h = U(h, vs, vd < -.016 ? 5. : 1.); h = U(h, length(vec2(vd + .008, v.z - .055)) - .017, 2.);
  vec3 pin = vec3(ax - .405, p.y - .115, p.z + .02); h = U(h, ell(pin, vec3(.045, .070, .070)), 2.);
  // plume
  vec2 b = bez(p, vec3(0, .54, -.02), vec3(0, 1.10, -.22), vec3(0, .30, -.92)); float t = b.y, r = .035 + .150 * pow(sin(PI * clamp(t * .86 + .06, 0., 1.)), .8); vec3 bp = mix(mix(vec3(0, .54, -.02), vec3(0, 1.10, -.22), t), mix(vec3(0, 1.10, -.22), vec3(0, .30, -.92), t), t); float an = atan(p.x, p.y - bp.y + (p.z - bp.z) * -.5);
  float st = sin(an * 9. + t * 26.) * .010 + sin(an * 17. - t * 41.) * .006; h = U(h, (b.x - r - st * smoothstep(0., .25, t)) * .62, 6.); h = U(h, cone(p - vec3(0, 0, -.02), .050, .036, .50, .62), 2.);
  // cushion
  vec3 c = P - vec3(0, -.70, 0); c.xz *= rot(.30); vec2 e = abs(c.xz) / .60; float pinch = (1. - .50 * pow(min(e.x, 1.2), 3.) * 1.) * (1. - .50 * pow(min(e.y, 1.2), 3.)); float dip = .060 * exp(-dot(c.xz, c.xz) * 7.);
  float cu = max(rbox(vec3(c.x, 0., c.z), vec3(.60 - .055 * (1. - e.y * e.y), 1., .60 - .055 * (1. - e.x * e.x)), .07), 0.); float top = .235 * pinch - dip; float q = length(vec2(cu, max(abs(c.y) - top + .05, 0.))) - .05; q = min(q, 0.) + max(q, 0.); h = U(h, q * .60, 7.);
  float edge = rbox(vec3(c.x, 0., c.z), vec3(.60 - .055 * (1. - e.y * e.y), 1., .60 - .055 * (1. - e.x * e.x)), .07); h = U(h, (length(vec2(edge - .045, c.y)) - .024 - .004 * sin((c.x + c.z) * 90. + atan(c.y, edge) * 2.)) * .8, 2.);
  vec3 a = vec3(abs(c.x), c.y, abs(c.z)) - vec3(.625, -.01, .625); h = U(h, length(a) - .050, 2.); h = U(h, cone(a, .062 + .005 * sin(atan(a.x, a.z) * 12.), .026, -.21, -.02), 2.); return h; }
#else
float vesica(vec2 p, float w, float l) { p = abs(p); float r = (l * l + w * w) / (2. * w), d = r - w; return (p.y * d > (p.x + d) * 0. + l * d) ? length(p - vec2(0, l)) : length(p + vec2(d, 0)) - r; }
float laurel(vec2 p) { p.x = abs(p.x); float R = .235, a = atan(p.x, -p.y), d = abs(length(p) - R) - .009; if (a > 2.62) d = max(d, length(p - R * vec2(sin(2.62), -cos(2.62))) - .009); float best = 1e9; for (int i = 0; i < 9; i++) { float t = .20 + float(i) * .295; vec2 c = R * vec2(sin(t), -cos(t)), tan_ = vec2(cos(t), sin(t)), n = vec2(sin(t), -cos(t)); for (int s = -1; s < 2; s += 2) { if (i == 8 && s == 1) continue; vec2 dir = normalize(tan_ + n * .75 * float(s)), q = p - c - dir * .058; best = min(best, vesica(vec2(dot(q, vec2(dir.y, -dir.x)), dot(q, dir)), .026, .066)); } } return min(d, best); }
float star(vec2 p, float r) { const vec2 k1 = vec2(.809016994, -.587785252), k2 = vec2(-.809016994, -.587785252); p.x = abs(p.x); p -= 2. * max(dot(k1, p), 0.) * k1; p -= 2. * max(dot(k2, p), 0.) * k2; p.x = abs(p.x); p.y -= r; vec2 ba = .42 * vec2(-k1.y, k1.x) - vec2(0, 1); float h = clamp(dot(p, ba) / dot(ba, ba), 0., r); return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y); }
float fold(vec2 p) { float d = clamp((.52 - p.y) / 1.2, 0., 1.); return (.030 + .055 * d) * sin(p.x * 7.2 + p.y * 2.6 + .6) + .05 * d * sin(p.y * 6. + p.x * 1.5) + .012 * sin(p.x * 21.) * (1. - d); }
float outline(vec2 p) { float d = clamp((.52 - p.y) / 1.2, 0., 1.), sway = .035 * sin(p.y * 4.) * d; p.x -= sway; float o = abs(p.x) - .560 + .02 * d; o = max(o, p.y - .53); float cut = -.76 + .34 * (1. - smoothstep(0., .56, abs(p.x))) ; return max(o, (cut - p.y) * .84); }
vec2 map(vec3 p) {
  p.xy *= rot(-.045); vec2 h = vec2(cyl(p - vec3(0, 0, -.075), .036, -1.2, .74), 3.);
  float g = ring(p - vec3(0, 0, -.075), .66, .040, .020); g = min(g, length(p - vec3(0, .735, -.075)) - .058); g = min(g, ring(p - vec3(0, 0, -.075), .735, .056, .012)); h = U(h, g, 2.); h = U(h, blade(p - vec3(0, 0, -.075), .088, .036, .76, .835, 1.0) - .005, 2.);
  vec3 b = (p - vec3(0, .565, -.01)).yxz; h = U(h, cyl(b, .031, -.665, .665), 3.); vec3 c = vec3(b.x, abs(b.y), b.z); h = U(h, min(length(c - vec3(0, .705, 0)) - .054, ring(c, .640, .034, .017)), 2.); h = U(h, max(length(b.xz) - .052, abs(b.y) - .055), 2.);
  float k = abs(mod(p.x + .112, .224) - .112); if (abs(p.x) < .56) h = U(h, max(abs(length(vec2(p.y - .550, p.z + .01)) - .046) - .009, k - .036) * .8, 2.);
  float z = p.z - .012 - fold(p.xy), o = outline(p.xy), th = .011; vec2 e = p.xy - vec2(.0, .065);
  float em = min(laurel(e / 1.22) * 1.22, star(e - vec2(0, .0), .150)); float up = .020 * smoothstep(.004, -.022, em);
  float cl = max(abs(z) - th - up * step(0., z), o) * .60; h = U(h, cl, 8.);
  float fr = max(abs(z) - .017 - .004 * sin(p.x * 150.), max(o - .055, -o + .0)); fr = max(fr, p.y - .40 + step(.50, abs(p.x)) * 9.); h = U(h, fr * .55, 2.); return h; }
#endif
vec3 nor(vec3 p) { vec2 e = vec2(1, -1) * .0009; return normalize(e.xyy * map(p + e.xyy).x + e.yyx * map(p + e.yyx).x + e.yxy * map(p + e.yxy).x + e.xxx * map(p + e.xxx).x); }
vec2 march(vec3 o, vec3 d, float t, float tm, int n) { for (int i = 0; i < n; i++) { vec2 h = map(o + d * t); if (h.x < .0006) return vec2(t, h.y); t += h.x * .85; if (t > tm) break; } return vec2(-1.); }
const vec3 L = vec3(-.518, .642, .565);
// bright sky above, warm meadow below, a dark band of woods between: the same surroundings the shields mirror
vec3 env(vec3 r, float rough) { float t = r.y * .9 - r.x * .22 + r.z * .10, w = rough * .5; float up = smoothstep(-.02 - w, .55 + w, t), dn = smoothstep(-.02 + w, -.7 - w, t); vec3 c = vec3(.085, .10, .085) + up * vec3(.86, 1.0, 1.20) + dn * vec3(.34, .31, .14); c += vec3(1.25, 1.12, .90) * smoothstep(.55 - w, .85, t) * (1. - .5 * smoothstep(.95, 1.2, t)); float s = max(0., dot(r, L)); return c + vec3(1., .93, .78) * (pow(s, mix(260., 18., rough)) * mix(7., .9, rough)); }
void base(vec3 p, vec3 n, float m, out vec3 c, out float metal, out float rough, out float sheen) {
  metal = 0.; rough = .6; sheen = 0.; c = vec3(.5);
  if (m < 1.5) { float w = noise(p.xy * 8.) * .6 + noise(p.yz * 26.) * .4; c = mix(vec3(.47, .48, .50), vec3(.64, .66, .69), w); metal = 1.; rough = .18 + .16 * (1. - w); }
  else if (m < 2.5) { float w = noise(p.xy * 9. + 3.) * .6 + noise(p.yz * 23.) * .4; c = mix(vec3(.72, .43, .15), vec3(.94, .62, .24), w); metal = 1.; rough = .24 + .16 * (1. - w); }
  else if (m < 3.5) { vec3 q = p;
#if OBJ == 0
    q.x *= n.z > -2. ? 1. : 1.; q.xy *= rot(p.z > 0. ? .465 : -.465);
#endif
    float g = noise(vec2(q.x * 60. + q.z * 30., q.y * 5.)); c = mix(vec3(.27, .115, .040), vec3(.50, .25, .095), g) * (.85 + .3 * noise(vec2(q.x * 160., q.y * 14.))); rough = .42; }
#if OBJ == 0
  else if (m < 4.5) { vec3 q = p; q = p.x > 0. ? p - vec3(0, -.02, .062) : vec3(-p.x, p.y + .02, p.z + .062); q.xy *= rot(.465); float k = clamp(q.x / .66, 0., 1.), y = abs(q.y - .31 - .03 * k), hh = .180 * (1. - .30 * k), e = min(hh - y, .66 - max(0., .26 - 1.55 * y) - q.x); c = BLUE * (.9 + .2 * noise(q.xy * 120.)); if (e < .034) { c = vec3(.86, .52, .13); metal = .55; rough = .40; } sheen = .35; rough = max(rough, .40); }
#endif
  else if (m < 5.5) { c = vec3(.030, .010, .010); rough = .9; }
#if OBJ == 1
  else if (m < 6.5) { vec3 q = hs(p); c = mix(PLUME * .72, PLUME, noise(vec2(q.x * 22. + q.y * 7., q.z * 24.))); sheen = .7; rough = .7; }
#endif
  else if (m < 7.5) { c = BLUE * (.85 + .3 * noise(p.xz * 40.)); sheen = 1.; rough = .8; }
#if OBJ == 2
  else if (m < 8.5) { p.xy *= rot(-.045); float o = outline(p.xy); vec2 e = p.xy - vec2(.0, .065); float em = min(laurel(e / 1.22) * 1.22, star(e, .150)); float wv = .93 + .07 * noise(p.xy * vec2(130., 130.)); c = FIELD * wv; rough = .55; sheen = .35; if (o > -.105) c = EDGE * wv; if (abs(o + .105) < .013) { c = vec3(.95, .60, .18); metal = .7; rough = .35; } if (em < .0) { c = vec3(1., .60, .16); metal = .92; rough = .28; } }
#endif
  else { c = BLUE; rough = .06; }
}
vec3 shade(vec3 p, vec3 rd, float m, bool deep) {
  vec3 n = nor(p); if (dot(n, rd) > 0.) n = normalize(n - 1.05 * dot(n, rd) * rd); vec3 c; float metal, rough, sheen; base(p, n, m, c, metal, rough, sheen);
  if (m < 1.5 || (m > 1.5 && m < 2.5)) { n = normalize(n + .022 * (vec3(noise(p.xy * 17.), noise(p.yz * 17. + 9.), noise(p.zx * 17. + 4.)) - .5)); }
  float ao = 1., s = 1.; for (int i = 1; i < 6; i++) { float d = float(i) * .034; ao -= max(0., d - map(p + n * d).x) * (2.6 / float(i)); } ao = clamp(ao, .10, 1.);
  float sh = 1., t = .02; for (int i = 0; i < 36; i++) { float h = map(p + n * .006 + L * t).x; sh = min(sh, 9. * h / t); t += clamp(h, .010, .12); if (sh < .01 || t > 2.2) break; } sh = clamp(sh, 0., 1.);
  float nl = max(0., dot(n, L)), nv = max(.02, -dot(n, rd)); vec3 r = reflect(rd, n), hv = normalize(L - rd); float nh = max(0., dot(n, hv)), fr = pow(1. - nv, 5.);
  vec3 amb = mix(vec3(.20, .19, .11), vec3(.50, .60, .78), n.y * .5 + .5) * ao; vec3 dif = c * (amb + vec3(2.5, 2.25, 1.85) * nl * sh);
  vec3 F = mix(vec3(.04), c, metal); F += (1. - F) * fr * (1. - rough * .7); vec3 e = env(r, rough) * mix(1., ao, .75);
  if (deep && metal > .5) { vec2 h = march(p + n * .012, r, .01, 2.2, 46); if (h.x > 0.) { vec3 q = p + n * .012 + r * h.x, cc; float a, b, d; base(q, -r, h.y, cc, a, b, d); vec3 qn = nor(q); e = mix(cc * (.25 + 1.5 * max(0., dot(qn, L))) , e, a * .30 + (h.y > 6.5 && h.y < 7.5 ? .70 : .38)) ; } }
  float sp = pow(nh, mix(420., 26., rough)) * mix(5., .45, rough) * sh * nl; vec3 o = dif * (1. - metal) + F * (e + sp * vec3(1., .94, .82));
  o += sheen * c * pow(1. - nv, 2.5) * 1.6 * (.3 + .7 * ao); if (m > 8.5) o += env(r, .02) * .18; return o; }
void main() {
  vec2 uv = (gl_FragCoord.xy + uJit - .5 * uRes) / uRes.y * 2.; 
#if OBJ == 1
  uv = uv * 1.13 - vec2(0, .20);   // the label covers the foot of the picture: the cushion stands above it
#endif
  vec3 ro = vec3(0, 0, 6.4), rd = normalize(vec3(uv * ZOOM, -6.4));
#if OBJ == 1
  float a = -.20; ro.yz *= rot(a); rd.yz *= rot(a);
#elif OBJ == 2
  float a = .16; ro.xz *= rot(a); rd.xz *= rot(a);
#else
  float a = -.07; ro.yz *= rot(a); rd.yz *= rot(a);
#endif
  vec2 h = march(ro, rd, 4.6, 8.4, 220); if (h.x < 0.) { outC = vec4(0); return; }
  vec3 c = shade(ro + rd * h.x, rd, h.y, true) * .80; c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); outC = vec4(pow(clamp(c, 0., 1.), vec3(1. / 2.2)), 1.); }
