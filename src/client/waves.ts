// The swell of the sea: a few Gerstner waves, each with its own way, length and speed. One table feeds both the shader
// that draws the water (WAVES_GLSL) and the same sum worked out here, so that ships ride the very waves one sees.
// All lengths are world units (kilometres on the field; ships are drawn many times their size, and so is the sea).

export interface Wave { way: [number, number]; long: number; high: number; fast: number }
const G = 0.55;   // slow and heavy, for the size the sea is drawn at
const wave = (deg: number, long: number, high: number): Wave => ({ way: [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)], long, high, fast: Math.sqrt((G * 2 * Math.PI) / long) });
export const WAVES: Wave[] = [wave(24, 1.45, 0.0095), wave(-17, 0.86, 0.0062), wave(71, 0.53, 0.0038), wave(-58, 0.31, 0.0022)];
/** How far the crests lean over: 0 a plain sine, more makes them sharp and the troughs wide. */
export const LEAN = 1.5;
const K = WAVES.map((w) => (2 * Math.PI) / w.long);
/** How steep the sea is where every crest meets: what foam is measured against. */
export const FOLD = WAVES.reduce((a, w, i) => a + K[i] * w.high, 0) * LEAN;

const num = (x: number) => x.toFixed(6);
/** \`swell(p, t, big, off, n)\`: where the surface at rest at \`p\` has gone, and which way it faces. Gives back 0 … 1, how
 *  much it is folded together there: 1 on the sharpest crest. \`seen\` leaves out waves too short for the net of points. */
export const WAVES_GLSL = `
float swell(vec2 p, float t, float big, float seen, out vec3 off, out vec3 n) {
  off = vec3(0.0); n = vec3(0.0, 1.0, 0.0); float fold = 0.0, f, c, s, h, k;
${WAVES.map((w, i) => `  k = ${num(K[i])}; h = ${num(w.high)} * big * smoothstep(0.55, 0.25, seen / ${num(w.long)}); f = k * dot(vec2(${num(w.way[0])}, ${num(w.way[1])}), p) - ${num(w.fast)} * t; c = cos(f); s = sin(f);
  off += vec3(${num(LEAN * w.way[0])} * h * c, h * s, ${num(LEAN * w.way[1])} * h * c); n.xz -= vec2(${num(w.way[0])}, ${num(w.way[1])}) * k * h * c; n.y -= ${num(LEAN)} * k * h * s; fold += ${num(LEAN)} * k * h * s;`).join('\n')}
  n = normalize(n); return clamp(fold / ${num(FOLD)}, 0.0, 2.5);
}`;

/** Height of the water over its level at a place, as it is drawn: the crests lean, so what stands there came from a
 *  little way off, which two steps back find. \`big\`: how rough the sea is. */
export function getWaveHeight(x: number, z: number, t: number, big = 1): number {
  let px = x, pz = z, y = 0;
  for (let round = 0; round < 3; round++) {
    let ox = 0, oz = 0; y = 0;
    for (let i = 0; i < WAVES.length; i++) {
      const w = WAVES[i], f = K[i] * (w.way[0] * px + w.way[1] * pz) - w.fast * t, c = Math.cos(f) * w.high * big * LEAN;
      ox += w.way[0] * c; oz += w.way[1] * c; y += Math.sin(f) * w.high * big;
    }
    px = x - ox; pz = z - oz;
  }
  return y;
}

/** How a hull of this size lies in the water: how far it is lifted, and the slope along (\`pitch\`) and across it
 *  (\`roll\`, starboard down positive), as rise over run. \`fx, fz\`: the way it points. */
export function afloat(height: (x: number, z: number) => number, x: number, z: number, fx: number, fz: number, long: number, beam: number) {
  const a = long * 0.38, b = beam * 0.5, bow = height(x + fx * a, z + fz * a), stern = height(x - fx * a, z - fz * a), star = height(x - fz * b, z + fx * b), port = height(x + fz * b, z - fx * b);
  return { lift: (bow + stern + star + port) / 4, pitch: (bow - stern) / (2 * a), roll: (port - star) / (2 * b) };
}
