// The valley behind the home screen: ray-marched hills, fields, woods, a river, a village and a castle.
// Baked by bake.cjs into public/assets/home/*.webp; the game itself only shows the pictures.
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D uLand, uWood;   // the height of the land and where the trees stand, worked out once beforehand
uniform vec2 uRes, uOff;
uniform float uFov, uYaw, uPitch, uDusk, uShiftX;
uniform vec3 uSun;
out vec4 o;

float hash(ivec2 p) { uvec2 q = uvec2(p) * uvec2(1597334673u, 3812015801u); uint n = (q.x ^ q.y) * 1597334673u; n ^= n >> 15; n *= 2246822519u; n ^= n >> 13; return float(n >> 8) / 16777215.; }
float hash3(ivec3 p) { return hash(ivec2(p.x + p.z * 1619, p.y + p.z * 31337)); }
float n2(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * f * (f * (f * 6. - 15.) + 10.); ivec2 k = ivec2(i);
  return mix(mix(hash(k), hash(k + ivec2(1, 0)), f.x), mix(hash(k + ivec2(0, 1)), hash(k + ivec2(1, 1)), f.x), f.y); }
float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); ivec3 k = ivec3(i);
  return mix(mix(mix(hash3(k), hash3(k + ivec3(1, 0, 0)), f.x), mix(hash3(k + ivec3(0, 1, 0)), hash3(k + ivec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash3(k + ivec3(0, 0, 1)), hash3(k + ivec3(1, 0, 1)), f.x), mix(hash3(k + ivec3(0, 1, 1)), hash3(k + ivec3(1, 1, 1)), f.x), f.y), f.z); }
const mat2 R = mat2(.8, .6, -.6, .8);
float fbm2(vec2 p, int n) { float a = .5, s = 0.; for (int i = 0; i < n; i++) { s += a * n2(p); p = R * p * 2.03 + 11.7; a *= .5; } return s; }
float fbm3(vec3 p, int n) { float a = .5, s = 0.; for (int i = 0; i < n; i++) { s += a * n3(p); p.xz = R * p.xz; p = p * 2.03 + 5.1; a *= .5; } return s; }

// ---- the lie of the land ----
const vec3 CASTLE = vec3(84., 0., 335.);
const vec2 VILLAGE = vec2(-48., 238.);
const vec3 BRIDGE = vec3(24., 3.4, 149.);
float river(float z) { return -45. + (68. + .06 * z) * sin((z - 60.) * .0125 / (1. + max(z - 300., 0.) * .0011)); }
float road(float z) { return 9. + 21. * smoothstep(0., 110., z) - 60. * smoothstep(125., 240., z) - 5. * sin(z * .06) * smoothstep(100., 40., z); }
float landRaw(vec2 p) {
  float far = smoothstep(500., 1500., p.y);
  float open = mix(.34, 1., max(smoothstep(330., 760., p.y), smoothstep(130., 330., abs(p.x))));      // the valley lies open in front
  float h = 6. + open * (46. * (n2(p * .0052 + 3.1) - .28) + 15. * (n2(p * .0137 + 9.2) - .5));
  h += far * 95. * n2(p * .0021 + 1.7);
  float d = abs(p.x - river(p.y));
  h = mix(mix(-2.4, 2.3, smoothstep(5., 19., d)), max(h, 2.3), smoothstep(17., 100. + .02 * p.y, d));
  h += 38. * exp(-dot(p - vec2(4., -14.), p - vec2(4., -14.)) / 3000.) * smoothstep(2., 34., d + 60. * smoothstep(50., 10., p.y));   // the hill one stands on
  h += 12. * smoothstep(60., 170., abs(p.x)) * exp(-p.y * p.y / 22000.);                  // its shoulders
  vec2 c = p - CASTLE.xz; float k = length(c * vec2(1., .9));
  h = mix(h, 47. + 3. * n2(p * .05), pow(smoothstep(112., 30., k), 1.25));
  float v = length((p - VILLAGE) * vec2(.8, 1.)); h = mix(h, 6.5, .85 * smoothstep(85., 25., v) * smoothstep(8., 26., d));
  float m = smoothstep(1500., 4300., p.y + .25 * abs(p.x));
  if (m > 0.) { vec2 q = p * .00062 + 4.3; float r = 0., a = .5, w = 1.; for (int i = 0; i < 6; i++) { float n = 1. - abs(2. * n2(q) - 1.); n *= n * w; w = clamp(n * 1.8, 0., 1.); r += a * n; a *= .46; q = R * q * 2.05 + 3.; } h += m * 1350. * r * (.55 + .75 * n2(p * .0004 + 8.)); }
  return h;
}
const vec4 AREA = vec4(-1200., 100., 2400., 2400.);   // what the height picture covers: x, z, width, depth
#ifdef PLAN
float land(vec2 p) { return landRaw(p); }
#else
float land(vec2 p) { vec2 u = (p - AREA.xy) / AREA.zw; return min(u.x, u.y) > .001 && max(u.x, u.y) < .999 ? textureLod(uLand, u, 0.).r : landRaw(p); }
#endif
float ground(vec2 p) { return land(p) + .5 * (fbm2(p * .22, 3) - .45); }

// ---- fields: cells with hedges between them ----
vec3 cell(vec2 p) {   // nearest cell's hash, second hash, distance to the border
  p = p / 74.; p += .16 * vec2(n2(p * 1.7), n2(p * 1.7 + 9.)); ivec2 b = ivec2(floor(p)); vec2 f = fract(p); float d = 9.; ivec2 id; vec2 near;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { ivec2 g = ivec2(i, j); vec2 r = vec2(g) + .16 + .68 * vec2(hash(b + g), hash(b + g + 57)) - f; float e = dot(r, r); if (e < d) { d = e; id = b + g; near = r; } }
  float e = 9.; for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) { ivec2 g = ivec2(i, j); vec2 r = vec2(g) + .16 + .68 * vec2(hash(b + g), hash(b + g + 57)) - f; if (dot(r - near, r - near) > 1e-4) e = min(e, dot(.5 * (near + r), normalize(r - near))); }
  return vec3(hash(id + 13), hash(id + 91), e * 74.);
}
float farmland(vec2 p) { return smoothstep(95., 150., p.y) * smoothstep(1900., 1500., p.y) * smoothstep(118., 92., land(p)); }
float woods(vec2 p) { return smoothstep(.555, .62, n2(p * .0105 + 17.) * .8 + .2 * n2(p * .05)); }
float wooded(vec2 p) {   // how likely a tree stands here
  float d = abs(p.x - river(p.y)); if (d < 19. || p.y < 24.) return 0.;
  float v = length((p - VILLAGE) * vec2(.8, 1.)), c = length(p - CASTLE.xz);
  if (length(p - BRIDGE.xz) < 27.) return 0.;
  if (c < 41. || abs(p.x - road(p.y)) < 5.5 && p.y < 300.) return 0.;
  float w = .97 * woods(p);
  w = max(w, .7 * smoothstep(95., 45., c) );
  w = max(w, .34 * smoothstep(34., 22., d));
  if (p.y > 120.) w = max(w, .8 * smoothstep(6.5, 2.5, cell(p).z) * step(.35, hash(ivec2(floor(p / 40.)))));
  w = max(w, .015);
  if (v < 62.) w = min(w, .13);
  if (p.y < 105.) w *= smoothstep(18., 48., abs(p.x - 4.));
  return w * smoothstep(620., 380., land(p));
}

// ---- things that stand on it ----
float box(vec3 p, vec3 b) { vec3 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.); }
float cyl(vec3 p, float r, float h) { vec2 d = vec2(length(p.xz) - r, abs(p.y - h * .5) - h * .5); return min(max(d.x, d.y), 0.) + length(max(d, 0.)); }
float cone(vec3 p, float r, float h) { vec2 q = vec2(length(p.xz), p.y); vec2 n = normalize(vec2(h, r)); return max(dot(q - vec2(r, 0.), n), -p.y); }
float gable(vec3 p, vec3 b, float rise) { vec2 n = normalize(vec2(rise, b.x + .35)); return max(max(dot(vec2(abs(p.x) - b.x - .35, p.y), n), -p.y), abs(p.z) - b.z - .35); }
vec2 mn(vec2 a, vec2 b) { return a.x < b.x ? a : b; }
vec2 house(vec3 p, vec3 b, float rise) { return mn(vec2(box(p - vec3(0., b.y * .5 - 1., 0.), vec3(b.x, b.y * .5 + 1., b.z)), 3.), vec2(gable(p - vec3(0., b.y, 0.), b, rise), 4.)); }
vec2 village(vec3 p) {
  vec2 q = p.xz - VILLAGE; float far = length(q) - 62.; if (far > 8.) return vec2(far, 0.); if (p.y > 45.) return vec2(p.y - 40., 0.);
  vec2 r = vec2(1e3, 0.); vec2 g = q / 15.; ivec2 c0 = ivec2(floor(g));
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    ivec2 c = c0 + ivec2(i, j); float a = hash(c + 400), b = hash(c + 733); vec2 w = (vec2(c) + .5 + .34 * (vec2(a, b) - .5)) * 15.;
    vec2 at = VILLAGE + w; if (length(w) > 50. || length(w) < 11. || a < .2 || abs(at.x - river(at.y)) < 17.) continue;
    float an = floor(b * 4.) * .7854 + .5 * a; vec3 l = p - vec3(at.x, land(at), at.y); l.xz = mat2(cos(an), -sin(an), sin(an), cos(an)) * l.xz;
    r = mn(r, house(l, vec3(2.7 + a, 3.1 + 1.6 * step(.6, b), 4. + 2. * b), 3.3)); r = mn(r, vec2(box(l - vec3(1.3, 7. + b, 1.6), vec3(.45, 1.5, .45)), 5.)); }
  vec3 l = p - vec3(VILLAGE.x, land(VILLAGE), VILLAGE.y); l.xz = mat2(.9, -.436, .436, .9) * l.xz;       // the church
  vec2 ch = house(l, vec3(3.6, 7., 8.), 5.); ch = mn(ch, vec2(box(l - vec3(0., 7., -9.5), vec3(2.3, 9., 2.3)), 3.)); vec3 s = l - vec3(0., 16., -9.5); ch = mn(ch, vec2(max(dot(vec2(max(abs(s.x), abs(s.z)) - 2.6, s.y), normalize(vec2(11., 2.6))), -s.y), 6.));
  return mn(r, ch);
}
vec2 tower(vec3 p, float r, float h, float roof) {
  float top = cyl(p - vec3(0., h - 2.2, 0.), r + .55, 2.6); float b = min(cyl(p + vec3(0., 6., 0.), r, h + 6.), top);
  return mn(vec2(b, 5.), vec2(cone(p - vec3(0., h + .4, 0.), r + 1.1, roof), 6.));
}
vec2 castle(vec3 p) {
  float base = 47.; vec3 q = p - vec3(CASTLE.x, base, CASTLE.z); float far = length(q - vec3(0., 18., 0.)) - 52.; if (far > 8.) return vec2(far, 0.);
  q.xz = mat2(.86, -.51, .51, .86) * q.xz;
  float w2 = max(abs(q.x) - 23., abs(q.z) - 19.); float wall = max(max(w2, -(w2 + 2.4)), max(q.y - 11. - .9 * step(.5, fract((q.x + q.z) * .42)), -q.y - 7.));
  vec2 r = vec2(wall * .8, 5.);
  vec3 c = vec3(abs(q.x) - 23., q.y, abs(q.z) - 19.); r = mn(r, tower(c, 4.1, 16., 8.5));
  r = mn(r, tower(q - vec3(6., 0., 4.), 5.4, 37., 14.));
  r = mn(r, tower(q - vec3(-9., 0., 7.), 3.4, 28., 11.));
  r = mn(r, tower(q - vec3(13.5, 0., -4.), 2.9, 25., 9.));
  vec2 k = house(q - vec3(-1., 0., 5.), vec3(8., 19., 11.), 8.); k.y = k.y < 3.5 ? 5. : 6.; r = mn(r, k);
  k = house((q - vec3(-13., 0., -7.)).zyx, vec3(5., 12., 8.), 5.5); k.y = k.y < 3.5 ? 5. : 6.; r = mn(r, k);
  vec3 g = q - vec3(0., 0., -20.); r = mn(r, vec2(box(g - vec3(0., 4., 0.), vec3(5., 11., 3.6)), 5.)); if (box(g - vec3(0., 3., -3.), vec3(2.2, 3.4, 2.)) < .05) r.y = 9.;
  return r;
}
vec2 sheep(vec3 p) {
  vec2 r = vec2(1e3, 0.); if (p.z < 80. || p.z > 215. || p.x < -75. || p.x > 110.) return vec2(3., 0.);
  for (int i = 0; i < 13; i++) { float a = hash(ivec2(i, 5)), b = hash(ivec2(i, 77)), c = hash(ivec2(i, 131)); vec2 at = i < 9 ? vec2(48. + 26. * a, 122. + 34. * b) : vec2(-52. + 20. * a, 150. + 22. * b);
    if (length(p.xz - at) > 3.) { r.x = min(r.x, length(p.xz - at) - 1.6); continue; }
    vec3 l = p - vec3(at.x, ground(at), at.y); l.xz = mat2(cos(c * 6.3), -sin(c * 6.3), sin(c * 6.3), cos(c * 6.3)) * l.xz; l /= 1.35;
    vec3 e = vec3(.92, .52, .48); vec3 k = l - vec3(0., .92, 0.); float d = (length(k / e) - 1.) * .48 - .07 * n3(l * 7.); r = mn(r, vec2(d, 7.));
    r = mn(r, vec2(length((l - vec3(1.02, .92 - .45 * step(.4, b), 0.)) * vec3(1., 1.25, 1.5)) - .25, 8.)); vec3 f = vec3(abs(l.x) - .5, l.y - .25, abs(l.z) - .22); r = mn(r, vec2(box(f, vec3(.06, .3, .06)), 8.)); }
  return r;
}
vec4 gTree; // hash, height within the crown, kind
float trees(vec3 p) {
  float r = 1e3; if (p.z > 2300.) return r; const float S = 7.6; ivec2 c0 = ivec2(floor(p.xz / S));
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    ivec2 c = c0 + ivec2(i, j); float a = hash(c), b = hash(c + 211), k = hash(c + 907); vec2 at = (vec2(c) + .5 + .55 * (vec2(a, b) - .5)) * S;
    vec4 wd = texelFetch(uWood, c + ivec2(170, 10), 0); if (wd.g < .5) continue;
    float y = wd.r, kind = hash(c + 1303) + smoothstep(60., 190., y) * .7; float H = 6.2 + 4.6 * b; vec3 l = p - vec3(at.x, y, at.y), rad; float mid;
    if (kind > .93) { H *= 1.35; float d = cone(l - vec3(0., .9, 0.), 2.5, H) * .8; d -= .5 * (fbm3(p * 1.3, 2) - .3) ; if (d < r) { r = d; gTree = vec4(a, l.y / H, 1., b); } continue; }
    if (kind > .87) { rad = vec3(1.25, H * .72, 1.25); mid = H * .72; } else { rad = vec3(2.9 + 1.2 * a, H * .43, 2.9 + 1.2 * a); mid = H * .6; }
    vec3 q = l - vec3(0., mid, 0.); float d = (length(q / rad) - 1.) * min(rad.x, rad.y) * .82;
    if (d < 2.4) d -= 2.6 * (fbm3(p * vec3(.42) + a * 9., 2) - .36) + .75 * (fbm3(p * 1.7, 2) - .36);
    if (d < r) { r = d; gTree = vec4(a, clamp(l.y / H, 0., 1.), 0., b); }
    float tr = max(length(l.xz) - .28, l.y - mid); if (tr < r) { r = tr; gTree = vec4(a, 0., 2., b); }
  }
  return r;
}
vec2 map(vec3 p) {   // distance, what: 1 ground 2 tree 3 plaster 4 tiles 5 stone 6 slate 7 wool 8 dark 9 gate
  float g = ground(p.xz); vec2 r = vec2((p.y - g) * .62, 1.);
  { vec3 b = p - BRIDGE; if (length(b) < 34.) { b.xz = mat2(.89, -.46, .46, .89) * b.xz; float hump = 1.7 * (1. - b.z * b.z / 420.); float d = box(b - vec3(0., hump - 2.8, 0.), vec3(2.2, 3.1, 21.)); d = max(d, 3.6 - length(vec2(abs(abs(b.z) - 4.6) - 4.6, b.y + 3.5) * vec2(1., .95))); d = max(d, -box(b - vec3(0., hump + 1.3, 0.), vec3(1.75, 1.05, 30.))); r = mn(r, vec2(d * .85, 5.)); } }
  if (p.y - g < 19.) r = mn(r, vec2(trees(p) * .72, 2.)); else r.x = min(r.x, p.y - g - 15.);
  r = mn(r, village(p)); r = mn(r, castle(p)); if (p.y - g < 5.) r = mn(r, sheep(p));
  return r;
}
vec3 normal(vec3 p, float e) { vec2 k = vec2(1., -1.); return normalize(k.xyy * map(p + k.xyy * e).x + k.yyx * map(p + k.yyx * e).x + k.yxy * map(p + k.yxy * e).x + k.xxx * map(p + k.xxx * e).x); }

// ---- light and air ----
vec3 sunCol() { return mix(vec3(3.35, 2.72, 1.92), vec3(3.3, 1.55, .72), uDusk); }
vec3 skyBase(vec3 d) {
  float y = max(d.y, 0.), s = max(dot(d, uSun), 0.);
  vec3 day = mix(vec3(.74, .85, .93), vec3(.13, .36, .76), 1. - exp(-y * 4.6)); day = mix(day, vec3(1.02, .90, .70), .55 * exp(-y * 9.) * (.35 + .65 * s));
  vec3 eve = mix(vec3(1.02, .60, .38), vec3(.20, .27, .50), 1. - exp(-y * 4.6)); eve = mix(eve, vec3(1.25, .62, .28), .7 * exp(-y * 7.) * pow(s, 2.));
  return mix(day, eve, uDusk) + sunCol() * (.05 * pow(s, 8.) + .10 * pow(s, 60.));
}
float cloudD(vec3 p) { float h = (p.y - 1150.) / 900.; if (h < 0. || h > 1.) return 0.;
  float cov = n2(p.xz * .00023 + 5.3) * .75 + .25 * n2(p.xz * .0009 + 2.); float d = fbm3(p * .00125 + vec3(3., 0., 1.), 5) + .62 * (cov - .5);
  float shape = smoothstep(0., .10, h) * smoothstep(1., .25, h); return clamp((d * shape - .60) * 5.2, 0., 1.); }
vec4 clouds(vec3 ro, vec3 rd, float j) {
  if (rd.y < .012) return vec4(0., 0., 0., 1.); float a = (1150. - ro.y) / rd.y, b = min((2050. - ro.y) / rd.y, a + 9000.); if (a > 26000.) return vec4(0., 0., 0., 1.);
  float T = 1.; vec3 c = vec3(0.); float n = 72., st = (b - a) / n, t = a + st * j; float mu = dot(rd, uSun); float ph = .55 + .9 * pow(max(mu, 0.), 5.);
  vec3 amb = mix(vec3(.62, .72, .88), vec3(.48, .42, .56), uDusk);
  for (float i = 0.; i < n && T > .02; i++, t += st) { vec3 p = ro + rd * t; float d = cloudD(p); if (d <= 0.) continue;
    float l = 0.; for (float k = 1.; k < 6.; k++) l += cloudD(p + uSun * 55. * k * (1. + .3 * k)); float lit = exp(-l * .85) * .85 + .15 * exp(-l * .2);
    float h = (p.y - 1150.) / 900.; vec3 e = sunCol() * lit * ph * .52 + amb * (.42 + .75 * h); float x = exp(-d * st * .0062); c += T * (1. - x) * e; T *= x; }
  float fade = exp(-a * .000075); return vec4(c * fade, mix(1., T, fade)); }
vec3 sky(vec3 ro, vec3 rd, float j) { vec3 c = skyBase(rd); vec4 k = clouds(ro, rd, j); return c * k.w + k.rgb; }
vec3 air(vec3 c, vec3 rd, float t, float y) {
  float f = 1. - exp(-t * .000150); vec3 k = skyBase(normalize(vec3(rd.x, .035, rd.z))); k = mix(k, mix(vec3(.40, .58, .84), vec3(.44, .37, .54), uDusk), .68);
  c = mix(c, k, f); float m = (1. - exp(-t * .0011)) * exp(-max(y - 3., 0.) * .055) * .5 * smoothstep(120., 500., t); return mix(c, mix(vec3(.93, .93, .88), vec3(1., .72, .52), uDusk), m); }
float shadow(vec3 p, float far) { float s = 1., t = .25; for (int i = 0; i < 90 && t < far; i++) { vec3 q = p + uSun * t; float d = map(q).x; s = min(s, 11. * d / t + .04); if (s < .03) break; t += clamp(d, .22, 14.); } s = clamp(s, 0., 1.);
  return s * s * (3. - 2. * s); }
float ao(vec3 p, vec3 n) { float a = 0., w = 1.; for (float i = 1.; i < 6.; i++) { float h = .28 * i * i * .55; a += w * max(h - map(p + n * h).x, 0.); w *= .55; } return clamp(1. - .55 * a, 0., 1.); }

vec3 groundCol(vec3 p, vec3 n, float t) {
  float big = n2(p.xz * .03), fine = fbm2(p.xz * 1.1, 4); vec3 grass = mix(vec3(.082, .135, .030), vec3(.200, .225, .062), clamp(big * .6 + fine * .75 - .12, 0., 1.));
  vec3 c = grass; float f = farmland(p.xz);
  if (f > 0. && p.z > 95.) { vec3 k = cell(p.xz); vec3 a = grass;
    float an = k.y * 6.283, rows = .5 + .5 * sin(dot(p.xz, vec2(cos(an), sin(an))) * 2.6); rows = mix(.5, rows, exp(-t * .0035));
    if (k.x < .20) a = mix(vec3(.46, .33, .10), vec3(.56, .42, .15), rows); else if (k.x < .34) a = mix(vec3(.19, .27, .05), vec3(.29, .37, .08), rows); else if (k.x < .42) a = mix(vec3(.17, .105, .06), vec3(.24, .155, .09), rows);
    else if (k.x < .50) a = mix(vec3(.11, .17, .05), vec3(.33, .23, .50), rows * .85); else if (k.x < .66) a = vec3(.26, .32, .075); else a = grass * mix(vec3(.85, .95, .9), vec3(1.2, 1.12, 1.), k.y);
    a *= .8 + .45 * fine; c = mix(c, a, f * smoothstep(1., 4., k.z) * (1. - woods(p.xz))); }
  float r = abs(p.x - road(p.z)); float rd = smoothstep(2.6, 1.5, r + 1.1 * (fine - .5)) * smoothstep(300., 285., p.z); c = mix(c, vec3(.42, .31, .19) * (.75 + .5 * fine), rd * (1. - .45 * smoothstep(.55, .1, r)));
  float d = abs(p.x - river(p.z)); c = mix(c, vec3(.34, .29, .19) * (.7 + .6 * fine), smoothstep(1.35, .3, p.y) * smoothstep(40., 12., d));
  float v = length((p.xz - VILLAGE) * vec2(.8, 1.)); c = mix(c, vec3(.36, .29, .19), .5 * smoothstep(48., 20., v) * smoothstep(.35, .6, fine));
  float w = woods(p.xz) * smoothstep(80., 140., p.z); c = mix(c, vec3(.05, .075, .02), .75 * w);
  if (p.y > 120.) { float h = p.y + 90. * (fbm2(p.xz * .004, 4) - .5); vec3 fo = mix(vec3(.045, .085, .035), vec3(.09, .13, .045), fbm2(p.xz * .02, 4)); vec3 al = vec3(.17, .20, .08), ro = mix(vec3(.075, .080, .092), vec3(.170, .162, .155), fbm2(p.xz * .01 + p.y * .01, 5));
    vec3 m = mix(fo, al, smoothstep(330., 470., h)); m = mix(m, ro, max(smoothstep(520., 660., h), smoothstep(.80, .62, n.y))); m = mix(m, vec3(.74, .79, .88), smoothstep(560., 760., h) * smoothstep(.46, .70, n.y)); c = mix(c, m, smoothstep(120., 190., p.y)); }
  if (p.z < 130.) { float s = n2(p.xz * 3.1 + 40.), q = n2(p.xz * .16 + 3.); float fl = smoothstep(.83, .87, s) * smoothstep(.35, .7, q) * (1. - rd); vec3 k = hash(ivec2(floor(p.xz * 3.1 + 40.5))) < .5 ? vec3(.80, .77, .66) : (n2(p.xz * .3) < .5 ? vec3(.72, .13, .07) : vec3(.80, .60, .10)); c = mix(c, k, fl * .85); }
  return c;
}
vec3 shade(vec3 ro, vec3 rd, float t, float id) {
  vec3 p = ro + rd * t; vec4 tr = gTree; float e = max(.03, t * .0009); vec3 n = normal(p, e); vec3 c; float sss = 0., glow = 0., occ = 1.;
  if (id < 1.5) { c = groundCol(p, n, t); sss = .22; }
  else if (id < 2.5) { trees(p); tr = gTree; vec3 a = mix(vec3(.060, .105, .022), vec3(.150, .185, .036), tr.x); a = mix(a, vec3(.215, .175, .035), smoothstep(.93, 1., tr.w)); if (tr.z > .5) a = vec3(.040, .080, .034) * (.8 + .5 * tr.x); if (tr.z > 1.5) a = vec3(.12, .085, .055);
    a *= .50 + 1.05 * fbm3(p * 3.1, 3); c = a; occ = mix(.42, 1., smoothstep(.1, .85, tr.y)); sss = .55; }
  else if (id < 3.5) { c = vec3(.66, .58, .45) * (.8 + .35 * fbm3(p * 1.4, 3)); vec2 u = vec2(p.x * .62 + p.z * .78, p.y); vec2 w = abs(fract(u / vec2(2.3, 2.7)) - .5) * vec2(2.3, 2.7); if (max(w.x - .36, w.y - .5) < 0. && abs(n.y) < .3) { c = vec3(.05, .045, .04); glow = step(.35, hash(ivec2(floor(u / vec2(2.3, 2.7))) + 77)); } else if (abs(n.y) < .3 && max(w.x - .5, w.y - .62) < 0.) c = vec3(.26, .17, .10); }
  else if (id < 4.5) c = mix(vec3(.42, .155, .075), vec3(.56, .25, .12), fbm3(p * 1.1, 3)) * (.78 + .35 * sin(p.y * 13.) * .5 + .1);
  else if (id < 5.5) { c = mix(vec3(.50, .45, .37), vec3(.66, .60, .49), fbm3(p * .55, 4)); vec2 u = vec2(atan(n.z, n.x) * 4.2, p.y); vec3 q = p - CASTLE, m = n; q.xz = mat2(.86, -.51, .51, .86) * q.xz; m.xz = mat2(.86, -.51, .51, .86) * m.xz; float along = abs(m.x) > abs(m.z) ? q.z : q.x; if (max(abs(m.x), abs(m.z)) > .97) u.x = along; u.x += .7 * mod(floor(u.y / .9), 2.); vec2 b = abs(fract(u / vec2(1.5, .9)) - .5); c *= 1. - .17 * smoothstep(.43, .49, max(b.x, b.y)) * exp(-t * .0016); c *= .82 + .18 * smoothstep(0., 12., p.y - 46.);
    vec2 g = vec2(abs(along - (q.y > 26. ? 6. * step(abs(m.x), abs(m.z)) + 4. * step(abs(m.z), abs(m.x)) : floor(along / 4.4 + .5) * 4.4)), fract((p.y - 47.) / 6.5) * 6.5 - 3.4); if (max(abs(m.x), abs(m.z)) > .955 && g.x < .42 && abs(g.y) < 1. && p.y > 59.5) { c = vec3(.04); glow = step(.35, hash(ivec2(int(floor(along / 4.4)), int(floor((p.y - 47.) / 6.5))))); } }
  else if (id < 6.5) c = mix(vec3(.115, .165, .235), vec3(.18, .24, .32), fbm3(p * .9, 3)) * (.85 + .2 * sin(p.y * 9.));
  else if (id < 7.5) { c = vec3(.80, .74, .63) * (.7 + .4 * n3(p * 9.)); sss = .4; } else if (id < 8.5) c = vec3(.07, .06, .055); else c = vec3(.05, .035, .025);
  if (dot(n, rd) > 0.) n = normalize(n - rd * dot(n, rd) * 1.02);
  float sh = t < 1800. ? shadow(p + n * e * 3., 260.) : 1.; sh *= .45 + .55 * smoothstep(.60, .44, n2(p.xz * .0016 + uSun.xz * p.y * .001 + 6.4) * .7 + .3 * n2(p.xz * .006));   // clouds passing over the land
  float nl = max(dot(n, uSun), 0.), a = (t < 900. ? ao(p, n) : .9) * occ;
  float wrap = max((dot(n, uSun) + .55) / 1.55, 0.), back = pow(max(dot(rd, uSun), 0.), 3.);
  vec3 amb = mix(vec3(.44, .60, .88), vec3(.42, .40, .58), uDusk);
  vec3 L = sunCol() * sh * mix(nl, wrap, sss) + amb * a * (.52 + .40 * n.y) + sunCol() * .10 * a * vec3(.8, .9, .5) * max(.45 - .55 * n.y, 0.);
  L += sunCol() * sh * sss * back * .7; c *= L; c += glow * uDusk * vec3(4.6, 2.2, .62);
  return c;
}
vec2 march(vec3 ro, vec3 rd, float far) {
  float t = .4; vec2 h; float id = 0.; for (int i = 0; i < 620; i++) { vec3 p = ro + rd * t; if (p.y > 1250. && rd.y > 0.) break; h = map(p); if (h.x < .0011 * t * .55 + .002) { id = h.y; break; } t += clamp(h.x, .015 + t * .00035, 60. + t * .02); if (t > far) break; }
  return vec2(t, id);
}
#ifdef PLAN
void main() { if (uRes.x > 1000.) { o = vec4(landRaw(AREA.xy + (gl_FragCoord.xy) / uRes * AREA.zw)); return; }
  ivec2 c = ivec2(gl_FragCoord.xy) - ivec2(170, 10); float a = hash(c), b = hash(c + 211), k = hash(c + 907); vec2 at = (vec2(c) + .5 + .55 * (vec2(a, b) - .5)) * 7.6; o = vec4(landRaw(at), k > wooded(at) ? 0. : 1., 0., 1.); }
#else
void main() {
  vec2 px = gl_FragCoord.xy + uOff; vec2 uv = (2. * px - uRes) / uRes.y; float j = hash(ivec2(px));
  vec3 ro = vec3(uShiftX, 0., -6.); ro.y = ground(ro.xz) + 9.5; float cy = cos(uYaw), sy = sin(uYaw), cp = cos(uPitch), sp = sin(uPitch);
  vec3 rd = normalize(vec3(uv * tan(uFov * .5), 1.)); rd.yz = mat2(cp, -sp, sp, cp) * rd.yz; rd.xz = mat2(cy, -sy, sy, cy) * rd.xz;
  vec2 h = march(ro, rd, 9000.); vec3 c; float tw = rd.y < 0. ? -(ro.y - .0) / rd.y : 1e9;
  if (tw < h.x || (tw < 9000. && h.y < .5)) {   // the river
    vec3 p = ro + rd * tw; float f = exp(-tw * .004); vec3 n = normalize(vec3((n2(p.xz * vec2(.9, 1.6)) - .5) * .10 * f + (n2(p.xz * .22) - .5) * .02, 1., (n2(p.xz * vec2(.8, 1.9) + 30.) - .5) * .14 * f)); vec3 r = reflect(rd, n); r.y = abs(r.y);
    vec2 k = march(p + vec3(0., .05, 0.), r, 900.); vec3 q = k.y > .5 && k.x < 900. ? shade(p, r, k.x, k.y) : sky(p, r, .5);
    float fr = .04 + .96 * pow(1. - max(dot(-rd, n), 0.), 5.); float dep = clamp(-ground(p.xz) * .6, 0., 1.); vec3 bed = mix(vec3(.20, .20, .12), vec3(.035, .085, .085), dep); c = mix(bed, q, clamp(fr + .22, 0., 1.)); c = air(c, rd, tw, 0.);
  } else if (h.y > .5) c = air(shade(ro, rd, h.x, h.y), rd, h.x, (ro + rd * h.x).y);
  else c = sky(ro, rd, j);
  c *= mix(.95, 1.02, uDusk); { float l = dot(c, vec3(.25, .65, .10)); c = max(mix(vec3(l), c, 1.10), 0.); } c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14); c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
  o = vec4(c, 1.);
}
#endif
