precision highp float; precision highp int;
// The Earth from orbit at daybreak: the game's own day and night pictures of the ground, clouds, sea and air lit by a
// low sun. The air is worked out properly (single scattering, Rayleigh and Mie), so the colours of dawn come by themselves.
uniform sampler2D uDay, uNight; uniform vec2 uRes, uOff, uMid; uniform float uR, uDist; uniform vec3 uSun, uWind; uniform mat3 uTurn; // globe -> earth-fixed axes
out vec4 o;
const float PI = 3.14159265, TOP = 1.028, HR = .0046, HM = .0016;      // air about three times as deep as it is, so it can be seen
const vec3 BR = vec3(5.8, 13.5, 33.1) * 1.9, BO = vec3(.65, 1.88, .085) * 4.; const float BM = 14.;
float h3(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
const mat3 M = mat3(0, .8, .6, -.8, .36, -.48, -.6, -.48, .64);
float fbm(vec3 p, int n) { float a = .5, s = 0.; for (int i = 0; i < n; i++) { s += a * n3(p); p = M * p * 2.03 + 3.1; a *= .52; } return s; }
vec2 uvOf(vec3 e) { return vec2(atan(e.x, e.z) / (2. * PI) + .5, .5 - asin(clamp(e.y, -1., 1.)) / PI); }   // e: x east of Greenwich at z, y north
vec4 cub(float v) { vec4 n = vec4(1, 2, 3, 4) - v, s = n * n * n; float x = s.x, y = s.y - 4. * s.x, z = s.z - 4. * s.y + 6. * s.x; return vec4(x, y, z, 6. - x - y - z) / 6.; }
vec3 soft(sampler2D t, vec2 uv) { vec2 S = vec2(textureSize(t, 0)), p = uv * S - .5, f = fract(p); p -= f; vec4 a = cub(f.x), b = cub(f.y), c = p.xxyy + vec2(-.5, 1.5).xyxy, s = vec4(a.xz + a.yw, b.xz + b.yw), q = (c + vec4(a.yw, b.yw) / s) / S.xxyy; float x = s.x / (s.x + s.y), y = s.z / (s.z + s.w);
  return mix(mix(textureLod(t, q.yw, 0.).rgb, textureLod(t, q.xw, 0.).rgb, x), mix(textureLod(t, q.yz, 0.).rgb, textureLod(t, q.xz, 0.).rgb, x), y); }
vec2 ball(vec3 p, vec3 d, float r) { float b = dot(p, d), c = dot(p, p) - r * r, h = b * b - c; if (h < 0.) return vec2(1e9, -1e9); h = sqrt(h); return vec2(-b - h, -b + h); }
// weather: bands and whorls of cloud, stirred by the wind
float cloud(vec3 e, int n) {
  vec3 q = e * 2.7 + uWind; vec3 w = vec3(fbm(q, 4), fbm(q + 5.2, 4), fbm(q + 9.7, 4)) - .5; q += w * 1.7 + vec3(0, e.y * 1.2, 0);
  vec3 f = e + w * .16; float big = fbm(q * vec3(1., 1.6, 1.), 5), mid = fbm(f * 17. + 2., 5), fine = fbm(f * 70., n), puff = fbm(f * 210. + 5., n - 2);
  float lat = abs(e.y), belt = .05 * cos(e.y * 11.) + .07 * smoothstep(.45, .85, lat) - .03 * smoothstep(.12, .34, lat) * (1. - smoothstep(.42, .6, lat));
  float d = big * .80 + mid * .36 + fine * .20 + puff * .12 - .765 + belt, veil = smoothstep(.40, .75, fbm(f * vec3(9., 22., 9.) + w * 5., 5)) * smoothstep(.42, .62, big) * .30;
  return clamp(smoothstep(.0, .26, d) + veil * (1. - smoothstep(0., .26, d)), 0., 1.); }
vec3 sunlight(vec3 p) {   // what is left of the sun's light at a point of the air
  vec2 g = ball(p, uSun, .9995); if (g.x > 0. && g.x < 1e8) return vec3(0); float L = ball(p, uSun, TOP).y, s = L / 24.; vec3 t = vec3(0);
  for (int i = 0; i < 24; i++) { float h = length(p + uSun * (float(i) + .5) * s) - 1.; t += vec3(exp(-h / HR), exp(-h / HM), max(0., 1. - abs(h - .011) / .006)) * s; }
  return exp(-(BR * t.x + BM * 1.1 * t.y + BO * t.z)); }
vec3 look(vec2 px) {
  vec2 v = (px - uMid) / uR; vec3 ro = vec3(0, 0, uDist), rd = normalize(vec3(v / sqrt(uDist * uDist - 1.), -1.));
  vec2 a = ball(ro, rd, TOP), g = ball(ro, rd, 1.); bool hit = g.x < 1e8; vec3 col = vec3(0);
  if (hit) {
    vec3 n = ro + rd * g.x, e = uTurn * n; vec2 uv = uvOf(e); vec3 day = pow(soft(uDay, uv), vec3(2.2)); vec3 nt = pow(max(soft(uNight, uv) - .055, 0.) / .945, vec3(2.2));
    float sea = smoothstep(.02, .10, (day.b - day.r * 1.08) / (day.r + day.g + day.b + .02)), mu = dot(n, uSun), fr = pow(1. - max(dot(n, -rd), 0.), 5.);
    float H = dot(soft(uDay, uv), vec3(.4)); vec2 du = vec2(1. / 3840., 0.), dv = vec2(0., 1. / 1920.);   // slopes read from the picture, as relief under a low sun
    vec3 E = normalize(vec3(e.z, 0., -e.x)), Nn = cross(e, E); float gx = dot(soft(uDay, uv + du) - soft(uDay, uv - du), vec3(.4)), gy = dot(soft(uDay, uv - dv) - soft(uDay, uv + dv), vec3(.4));
    vec3 ne = normalize(e - (E * gx + Nn * gy) * 1.5 * (1. - sea)); vec3 sE = uTurn * uSun; float lit = max(dot(ne, sE), 0.) * smoothstep(-.02, .06, mu);
    vec3 S = sunlight(n * 1.0003) * 20.; float grain = fbm(e * 520., 4); day *= mix(1., .72 + .56 * grain, .55 * (1. - sea)); day = mix(day, vec3(.006, .028, .070) + day * .4, sea);
    float sh = cloud(normalize(e + sE * .008), 5) ; vec3 sky = vec3(.10, .17, .32) * (smoothstep(-.12, .35, mu) * .55 + .0);
    col = day * (S * lit * (1. - .72 * sh) / PI * 1.15 + sky * 1.5);
    vec3 hv = normalize(uSun - rd), wn = normalize(n + (vec3(n3(e * 900.), n3(e * 900. + 7.), n3(e * 900. + 3.)) - .5) * .16); float gl = pow(max(dot(wn, hv), 0.), 90.) * .075 + pow(max(dot(n, hv), 0.), 14.) * .012; col += S * gl * sea * (1. - sh * .8) * smoothstep(0., .1, mu) * (.25 + fr * 1.2);
    float nl = dot(nt, vec3(.4, .4, .2)); float dark = 1. - smoothstep(-.10, .045, mu); float tw = .55 + .9 * smoothstep(.35, .7, n3(e * 1500.)); col += (nl * vec3(1.25, .88, .58) * 3.1 * tw + nl * nl * vec3(1.1, .92, .74) * 5.) * dark; col += (day * .5 + vec3(.004, .008, .018)) * vec3(.035, .065, .16) * dark;
    vec3 nc = ro + rd * ball(ro, rd, 1.005).x, ec = uTurn * nc; float c = cloud(ec, 7), cu = cloud(normalize(ec + sE * .010), 6), m2 = dot(nc, uSun); vec3 Sc = sunlight(nc) * 20.;
    float dens = smoothstep(.02, .85, c), side = clamp(1. + (c - cu) * 1.8, .35, 1.5); vec3 cc = Sc * (max(m2, 0.) * .85 + .035 * smoothstep(-.06, .05, m2)) / PI * .62 * side + vec3(.10, .16, .30) * smoothstep(-.12, .35, m2) * .7 + vec3(.0050, .0075, .0130);
    cc += nl * vec3(1.2, .85, .55) * .5 * dark; col = mix(col, cc, dens * .93);
  }
  if (a.x < 1e8) {   // the air in front
    float t0 = max(a.x, 0.), t1 = hit ? g.x : a.y, s = (t1 - t0) / 56.; vec3 od = vec3(0), sum = vec3(0), mie = vec3(0);
    for (int i = 0; i < 56; i++) { vec3 p = ro + rd * (t0 + (float(i) + .5) * s); float h = max(length(p) - 1., 0.); vec3 d = vec3(exp(-h / HR), exp(-h / HM), max(0., 1. - abs(h - .011) / .006)) * s; od += d;
      vec3 T = exp(-(BR * od.x + BM * 1.1 * od.y + BO * od.z)) * sunlight(p); sum += T * d.x; mie += T * d.y; }
    float mu = dot(rd, uSun), G = .76, pr = 3. / (16. * PI) * (1. + mu * mu), pm = 3. / (8. * PI) * (1. - G * G) * (1. + mu * mu) / ((2. + G * G) * pow(1. + G * G - 2. * G * mu, 1.5));
    col = col * exp(-(BR * od.x + BM * 1.1 * od.y + BO * od.z)) + 20. * (sum * BR * pr + mie * BM * pm);
    float h = hit ? 1. : exp(-(length(cross(ro, rd)) - 1.) / .0065); col += vec3(.035, .085, .20) * h * (hit ? pow(1. - max(dot(ro + rd * g.x, -rd), 0.), 3.2) : 1.);   // the faint blue rim the game's own globe has on its night side
  }
  if (!hit) { vec2 q = px / 1.; float s = 0.; vec3 tint = vec3(1); for (int k = 0; k < 2; k++) { float cell = k == 0 ? 34. : 13.; vec2 c = floor(q / cell); vec3 r = vec3(h3(vec3(c, 1. + float(k))), h3(vec3(c, 2.)), h3(vec3(c, 3. + float(k)))); if (r.z > (k == 0 ? .80 : .88)) { vec2 p = (c + .15 + .7 * r.xy) * cell; float b = pow(h3(vec3(c, 9.)), 5.); s += exp(-dot(q - p, q - p) / (k == 0 ? .55 + b * 1.1 : .34)) * (k == 0 ? .10 + 1.5 * b * b : .13); tint = mix(vec3(1., .86, .72), vec3(.74, .86, 1.), h3(vec3(c, 5.))); } }
    col += s * tint * (a.x < 1e8 ? smoothstep(1.004, TOP, length(cross(ro, rd))) : 1.); col += vec3(.0022, .0032, .0062) * (1. + .8 * fbm(vec3(px / uRes.y * 3., 2.), 4)); }
  return col; }
void main() { vec2 p = gl_FragCoord.xy + uOff; vec3 s = vec3(0); for (int i = 0; i < AA; i++) for (int j = 0; j < AA; j++) s += look(p - .5 + (vec2(i, j) + .5) / float(AA)); o = vec4(s / float(AA * AA), 1); }
