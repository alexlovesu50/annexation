// The battlefield as a planning map: the ground coloured by its kind, with contour lines and shaded hills, laid over
// the terrain. Every square is one the battle reckons with, so what is seen here is what the troops will meet.
import * as THREE from 'three';
import { Cover, type Battlefield } from '../shared/battlefield';
import { onTouch } from './globe/pace';
import { KEPT } from './revive';

export const LAND: Record<number, string> = {
  [Cover.Road]: '#f4efe2', [Cover.Open]: '#bcd98a', [Cover.Farm]: '#ecd56e', [Cover.Forest]: '#2f8a52', [Cover.Urban]: '#e58bb0',
  [Cover.Rock]: '#80593a', [Cover.Wetland]: '#46b0a8', [Cover.Desert]: '#ecc99a', [Cover.Snow]: '#e6eef6', [Cover.Water]: '#4a86d4',
};
/** Metres between two contour lines: 20, which is what counts as higher ground, unless the hills are too steep for it. */
export function contourStep(f: Battlefield) { const lo = Math.min(...f.height), hi = Math.max(...f.height); return [20, 50, 100, 200, 500].find((s) => (hi - lo) / s <= 14) ?? 1000; }

/** The sign of a kind of ground, as on paper maps, so that colour is not all there is to tell it by. */
function sign(c: CanvasRenderingContext2D, kind: number, x: number, y: number, r: number) {
  c.beginPath();
  if (kind === Cover.Forest) { c.arc(x, y - r * 0.2, r * 0.55, 0, 7); c.fill(); c.fillRect(x - r * 0.1, y, r * 0.2, r * 0.8); }
  else if (kind === Cover.Urban) c.fillRect(x - r * 0.55, y - r * 0.55, r * 1.1, r * 1.1);
  else if (kind === Cover.Rock) { c.moveTo(x - r * 0.75, y + r * 0.55); c.lineTo(x, y - r * 0.7); c.lineTo(x + r * 0.75, y + r * 0.55); c.stroke(); }
  else if (kind === Cover.Wetland) { for (const [w, h] of [[0.8, -0.35], [0.5, 0], [0.25, 0.35]]) { c.moveTo(x - r * w, y + r * h); c.lineTo(x + r * w, y + r * h); } c.stroke(); }
  else if (kind === Cover.Farm) { for (const h of [-0.4, 0, 0.4]) { c.moveTo(x - r * 0.6, y + r * h); c.lineTo(x + r * 0.6, y + r * h); } c.stroke(); }
}
const SIGNED = new Set<number>([Cover.Forest, Cover.Urban, Cover.Rock, Cover.Wetland, Cover.Farm]);

function draw(f: Battlefield) {
  const n = f.n, px = onTouch() ? 10 : 16, cv = document.createElement('canvas'); cv.width = cv.height = n * px;
  const c = cv.getContext('2d', KEPT)!;
  for (let k = 0; k < n * n; k++) { c.fillStyle = LAND[f.cover[k]] ?? '#888'; c.fillRect((k % n) * px, Math.floor(k / n) * px, px, px); }
  // hills lit from the north-west
  const small = document.createElement('canvas'); small.width = small.height = n;
  const s = small.getContext('2d', KEPT)!, im = s.createImageData(n, n), h = (i: number, j: number) => f.height[Math.max(0, Math.min(n - 1, j)) * n + Math.max(0, Math.min(n - 1, i))];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const lit = Math.max(-1, Math.min(1, ((h(i + 1, j) - h(i - 1, j) + h(i, j + 1) - h(i, j - 1)) / (2 * f.cell)) * 2.2)), q = (j * n + i) * 4;
    im.data[q] = im.data[q + 1] = im.data[q + 2] = lit > 0 ? 255 : 10; im.data[q + 3] = f.cover[j * n + i] === Cover.Water ? 0 : Math.abs(lit) * (lit > 0 ? 90 : 135);
  }
  s.putImageData(im, 0, 0); c.imageSmoothingQuality = 'high'; c.drawImage(small, 0, 0, cv.width, cv.height);
  // signs, sparse and never on the same spot in neighbouring squares
  c.fillStyle = c.strokeStyle = 'rgba(20,24,30,.42)'; c.lineWidth = px * 0.1; c.lineCap = 'round';
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const kind = f.cover[j * n + i]; if (SIGNED.has(kind) && (i + j * 2) % 4 === 0) sign(c, kind, (i + 0.5) * px, (j + 0.5) * px, px * 0.42); }
  // where one kind ends and another begins
  c.strokeStyle = 'rgba(18,22,28,.6)'; c.lineWidth = px * 0.12; c.beginPath();
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const kind = f.cover[j * n + i], x = i * px, y = j * px;
    if (i + 1 < n && f.cover[j * n + i + 1] !== kind) { c.moveTo(x + px, y); c.lineTo(x + px, y + px); }
    if (j + 1 < n && f.cover[(j + 1) * n + i] !== kind) { c.moveTo(x, y + px); c.lineTo(x + px, y + px); }
  }
  c.stroke();
  // contour lines, every fifth one heavier
  const step = contourStep(f), lo = Math.min(...f.height), hi = Math.max(...f.height);
  for (let at = Math.ceil((lo + 0.01) / step) * step; at < hi; at += step) {
    c.strokeStyle = 'rgba(92,48,20,.75)'; c.lineWidth = px * (Math.round(at / step) % 5 ? 0.11 : 0.22); c.beginPath();
    for (let j = 0; j + 1 < n; j++) for (let i = 0; i + 1 < n; i++) {
      const p = [h(i, j), h(i + 1, j), h(i + 1, j + 1), h(i, j + 1)], cuts: [number, number][] = [];
      for (let e = 0; e < 4; e++) { const a = p[e], b = p[(e + 1) % 4]; if (a < at === b < at) continue; const t = (at - a) / (b - a), [x0, y0, x1, y1] = [[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 0, 1], [0, 1, 0, 0]][e]; cuts.push([(i + 0.5 + x0 + (x1 - x0) * t) * px, (j + 0.5 + y0 + (y1 - y0) * t) * px]); }
      for (let e = 0; e + 1 < cuts.length; e += 2) { c.moveTo(...cuts[e]); c.lineTo(...cuts[e + 1]); }
    }
    c.stroke();
  }
  return cv;
}

/** The map as a sheet that lies on the ground (`land`), drawn when it is first wanted. */
export function terrainSheet(f: Battlefield, land: THREE.BufferGeometry, anisotropy: number) {
  const t = new THREE.CanvasTexture(draw(f)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = anisotropy;
  const m = new THREE.Mesh(land, new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.86, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.renderOrder = 1; m.raycast = () => {}; m.userData.unmirrored = true;
  return m;
}
