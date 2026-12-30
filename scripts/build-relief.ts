// The lie of the land for the globe seen from near by (src/client/globe/terrain.ts).
//   .data/world_elevation.png – CC BY-SA 4.0 height map (Avsa, from NASA Blue Marble topography + GEBCO bathymetry)
// Output: public/assets/earth/relief.jpg, lat 78…−57 (the playable map), lon −180…180, 4096×1536:
//   red    how the ground leans to the east (128 = level)
//   green  how it leans to the north
//   blue   how far it stands above the plain around it, 0…1. Level where a town stands, so that nothing sinks or floats.
// and public/assets/earth/hills.png for the flat map: light and shade alone, laid over the colours of the nations.
// Usage: npx tsx scripts/build-relief.ts [preview.jpg]
import fs from 'node:fs';
import zlib from 'node:zlib';
import jpeg from 'jpeg-js';
import { TILES } from '../src/shared/map';

const W = 4096, H = 1536, TOP = 78, SPAN = 135, PX = W / 360;
const SRC = '.data/world_elevation.png', SEA = 0x8f / 255;
const metres = Float32Array.from({ length: 256 }, (_, v) => Math.max(0, (1 - (1 - v / 255) / (1 - SEA)) * 6400));

/** Reads the picture row by row and gathers it into the rows of the result: the mean height, and the highest point. */
function gather() {
  const buf = fs.readFileSync(SRC), w = buf.readUInt32BE(16), h = buf.readUInt32BE(20), bpp = ({ 0: 1, 2: 3, 4: 2, 6: 4 } as Record<number, number>)[buf[25]], idat: Buffer[] = [];
  for (let p = 8; p < buf.length;) { const len = buf.readUInt32BE(p); if (buf.toString('ascii', p + 4, p + 8) === 'IDAT') idat.push(buf.subarray(p + 8, p + 8 + len)); p += 12 + len; }
  const raw = zlib.inflateSync(Buffer.concat(idat), { chunkSize: 1 << 24 }), stride = w * bpp;
  let prev = new Uint8Array(stride), cur = new Uint8Array(stride), off = 0;
  const sum = new Float32Array(W * H), top = new Float32Array(W * H), n = new Uint16Array(W * H);
  for (let row = 0; row < h; row++) {
    const f = raw[off++]; cur.set(raw.subarray(off, off + stride)); off += stride;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0; let x = cur[i];
      if (f === 1) x += a; else if (f === 2) x += b; else if (f === 3) x += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); x += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      cur[i] = x & 255;
    }
    const y = Math.floor((TOP - (90 - ((row + 0.5) / h) * 180)) * (H / SPAN));
    if (y >= 0 && y < H) for (let x = 0; x < w; x++) { const k = y * W + Math.floor(((x + 0.5) / w) * W), m = metres[cur[x * bpp]]; sum[k] += m; n[k]++; if (m > top[k]) top[k] = m; }
    [prev, cur] = [cur, prev];
  }
  return sum.map((v, k) => { const mean = v / Math.max(1, n[k]); return mean + (top[k] - mean) * 0.45; });
}
const X = (x: number) => ((x % W) + W) % W, Y = (y: number) => Math.max(0, Math.min(H - 1, y));
/** Runs a window of ±r along rows, then along columns. */
function pass(a: Float32Array, r: number, mode: 'min' | 'mean') {
  let src = a;
  for (const down of [false, true]) {
    const out = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let v = mode === 'min' ? Infinity : 0;
      for (let d = -r; d <= r; d++) { const q = down ? src[Y(y + d) * W + x] : src[y * W + X(x + d)]; if (mode === 'min') v = Math.min(v, q); else v += q; }
      out[y * W + x] = mode === 'min' ? v : v / (2 * r + 1);
    }
    src = out;
  }
  return src;
}
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

console.time('height'); const high = gather(); console.timeEnd('height');
const plain = pass(pass(high, 12, 'min'), 12, 'mean'), soft = pass(high, 1, 'mean');
// where the towns stand: level ground in the middle of every territory, no wider than half of the way to its edge
const level = new Float32Array(W * H).fill(1);
for (const t of TILES) {
  if (t.kind !== 'land') continue;
  const lon = ((t.x / 6 - 169 + 540) % 360) - 180, lat = TOP - t.y / 6, thin = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  let edge = Infinity;
  for (const [, a, b] of t.path.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)) edge = Math.min(edge, Math.hypot((Number(a) - t.x) * thin, Number(b) - t.y) / 6);
  const r = Math.max(0.5, Math.min(1.35, edge * 0.62)), far = r * 1.9, cx = ((lon + 180) / 360) * W, cy = (TOP - lat) * (H / SPAN), rx = Math.ceil((far / thin) * PX), ry = Math.ceil(far * PX);
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
    if (y < 0 || y >= H) continue;
    const k = y * W + X(x); level[k] = Math.min(level[k], smooth(r, far, Math.hypot(((x + 0.5 - cx) / PX) * thin, (y + 0.5 - cy) / PX)));
  }
}
const img = Buffer.alloc(W * H * 4), lean = (m: number) => Math.round(127.5 + 127 * Math.tanh(m));
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const k = y * W + x, lat = TOP - ((y + 0.5) / H) * SPAN, thin = Math.max(0.2, Math.cos((lat * Math.PI) / 180)), calm = 0.45 + 0.55 * level[k];
  const e = (soft[y * W + X(x + 1)] - soft[y * W + X(x - 1)]) / thin, n = soft[Y(y - 1) * W + x] - soft[Y(y + 1) * W + x];
  const up = Math.max(0, soft[k] - plain[k] - 60) / 3600;
  img[k * 4] = lean((e / 900) * calm); img[k * 4 + 1] = lean((n / 900) * calm); img[k * 4 + 2] = Math.round(255 * Math.min(1, up ** 0.85) * level[k]); img[k * 4 + 3] = 255;
}
const out = jpeg.encode({ data: img, width: W, height: H }, 86).data;
fs.writeFileSync('public/assets/earth/relief.jpg', out);
console.log((out.length / 1e6).toFixed(2), 'MB');
{
  // half as wide, starting where the flat map does (169 degrees west), lit from the north-west as maps are: grey with alpha
  const w = W / 2, h = H / 2, rows = Buffer.alloc(h * (1 + w * 2)), from = Math.round((11 / 360) * w);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let e = 0, n = 0, up = 0; const X0 = ((x + from) % w) * 2;
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const k = ((y * 2 + b) * W + X(X0 + a)) * 4; e += img[k] / 127.5 - 1; n += img[k + 1] / 127.5 - 1; up += img[k + 2] / 255; }
    const light = (e - n) / 4, at = y * (1 + w * 2) + 1 + x * 2, a = Math.min(1, Math.abs(light) * 1.1) * (light > 0 ? 0.42 : 0.62) + (light < 0 ? 0 : (up / 4) * 0.12);
    rows[at] = light > 0 ? 255 : 0; rows[at + 1] = Math.round((a * 255) / 8) * 8;   // few steps, so that it packs well
  }
  const crc = (b: Buffer) => { let c = ~0; for (const v of b) { c ^= v; for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); } return ~c >>> 0; };
  const part = (name: string, body: Buffer) => { const b = Buffer.concat([Buffer.from(name), body]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(body.length); b.copy(o, 4); o.writeUInt32BE(crc(b), b.length + 4); return o; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head.set([8, 4], 8);
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', zlib.deflateSync(rows, { level: 9 })), part('IEND', Buffer.alloc(0))]);
  fs.writeFileSync('public/assets/earth/hills.png', png); console.log('hills', (png.length / 1e6).toFixed(2), 'MB');
}
if (process.argv[2]) {
  // a look at it, lit from the south-west
  const P = Buffer.alloc(W * H * 4);
  for (let k = 0; k < W * H; k++) { const l = high[k] > 0 || plain[k] > 0 ? 130 - (img[k * 4] - 127.5) * -0.6 + (img[k * 4 + 1] - 127.5) * -0.4 : 40; P[k * 4] = l; P[k * 4 + 1] = l; P[k * 4 + 2] = Math.min(255, l * 0.5 + img[k * 4 + 2]); P[k * 4 + 3] = 255; }
  fs.writeFileSync(process.argv[2], jpeg.encode({ data: P, width: W, height: H }, 80).data);
}
