// Draws the app icons (PNG) for the installable web app: a night-side globe with a lit orange
// territory, a hex grid and an orbiting satellite. No image libraries: a tiny rasteriser + zlib.
// Run: npx tsx scripts/gen-icons.ts   → public/icons/*.png
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

function crc32(buf: Buffer) {
  let c = ~0;
  for (const b of buf) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
  return ~c >>> 0;
}
function png(w: number, h: number, rgba: Uint8Array) {
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; Buffer.from(rgba.buffer, y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1); }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

type RGB = [number, number, number];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp = (x: number) => Math.max(0, Math.min(1, x));

/** Colour at a point in unit space (-1..1), before anti-aliasing. `pad` shrinks the art for maskable icons. */
function shade(x: number, y: number, pad: number): RGB {
  const bgTop: RGB = [14, 22, 40], bgBot: RGB = [6, 10, 20];
  let col = mix(bgTop, bgBot, (y + 1) / 2);
  const s = 1 - pad;           // art scale
  const gx = x / s, gy = y / s;
  const R = 0.66;
  const r = Math.hypot(gx, gy);
  // atmosphere glow
  if (r > R && r < R + 0.16) col = mix(col, [70, 150, 255], 0.55 * (1 - (r - R) / 0.16) ** 2);
  if (r <= R) {
    const z = Math.sqrt(R * R - r * r) / R;
    const nx = gx / R, ny = gy / R;
    const light = clamp(0.25 + 0.75 * (-0.55 * nx - 0.45 * ny + 0.7 * z));
    // lat/lon on the sphere (rotated a little)
    const lat = Math.asin(-ny), lon = Math.atan2(nx, z) + 0.35;
    let c: RGB = mix([12, 34, 70], [30, 90, 160], light); // ocean
    // continent blob: a lit orange "nation"
    const land = Math.sin(lon * 2.1 + 0.4) * Math.cos(lat * 2.6 - 0.3) + 0.35 * Math.sin(lon * 5.3) * Math.cos(lat * 4.1);
    if (land > 0.42) c = mix([150, 60, 25], [245, 130, 50], light);
    else if (land > 0.18) c = mix([28, 70, 40], [70, 140, 80], light);
    // hex-ish graticule
    const g = Math.min(Math.abs(Math.sin(lat * 6)), Math.abs(Math.sin(lon * 6)));
    if (g < 0.05) c = mix(c, [190, 220, 255], 0.35 * light);
    // rim darkening
    col = mix(c, [4, 8, 16], (1 - z) ** 3 * 0.8);
  }
  // orbit ring (ellipse) in front of / behind the globe
  const ex = gx / 0.95, ey = (gy + 0.05 * gx) / 0.3;
  const er = Math.hypot(ex, ey);
  const front = ey > 0 || r > R;
  if (Math.abs(er - 1) < 0.035 && front) col = mix(col, [120, 230, 245], 0.85);
  // satellite on the ring
  const sx = 0.95 * Math.cos(-0.7), sy = 0.3 * Math.sin(-0.7) - 0.05 * sx;
  const sxp = gx - sx, syp = gy - sy;
  if (Math.abs(sxp) < 0.05 && Math.abs(syp) < 0.05) col = [240, 245, 250];
  else if (Math.abs(syp) < 0.022 && Math.abs(sxp) < 0.16) col = [90, 200, 235];
  return col;
}

function render(size: number, pad: number) {
  const out = new Uint8Array(size * size * 4), SS = 3;
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    let acc: RGB = [0, 0, 0];
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const c = shade(((px + (sx + 0.5) / SS) / size) * 2 - 1, ((py + (sy + 0.5) / SS) / size) * 2 - 1, pad);
      acc = [acc[0] + c[0], acc[1] + c[1], acc[2] + c[2]];
    }
    const i = (py * size + px) * 4;
    out[i] = acc[0] / SS / SS; out[i + 1] = acc[1] / SS / SS; out[i + 2] = acc[2] / SS / SS; out[i + 3] = 255;
  }
  return png(size, size, out);
}

mkdirSync('public/icons', { recursive: true });
for (const [name, size, pad] of [['icon-192', 192, 0.04], ['icon-512', 512, 0.04], ['maskable-512', 512, 0.2], ['apple-touch-icon', 180, 0.06], ['favicon-32', 32, 0]] as const) {
  writeFileSync(`public/icons/${name}.png`, render(size, pad));
  console.log(name);
}
