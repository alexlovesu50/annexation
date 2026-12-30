// A song read a few seconds at a time. Unpacked whole, three minutes of music fill 70 MB of a phone's memory, and a game
// has two of them; so the packed file (3 MB) is kept, and ten seconds are unpacked when their turn comes.
// The songs are MP4 files. Each stretch of packets is put into a small MP4 of its own, which the browser unpacks as ever.

/** Where the packets of the file lie, and what a small file made of some of them needs to say. */
export interface Index { rate: number; per: number; sizes: number[]; at: number[]; kind: Uint8Array }
const u32 = (...v: number[]) => { const b = new Uint8Array(v.length * 4), d = new DataView(b.buffer); v.forEach((x, i) => d.setUint32(i * 4, x)); return b; };
const u16 = (...v: number[]) => new Uint8Array(v.flatMap((x) => [(x >> 8) & 255, x & 255]));
const text = (t: string) => Uint8Array.from(t, (x) => x.charCodeAt(0));
const cat = (...p: Uint8Array[]) => { const b = new Uint8Array(p.reduce((s, x) => s + x.length, 0)); let o = 0; for (const x of p) { b.set(x, o); o += x.length; } return b; };
const box = (t: string, ...p: Uint8Array[]) => { const d = cat(...p); return cat(u32(d.length + 8), text(t), d); };

export function readIndex(file: Uint8Array): Index | null {
  const d = new DataView(file.buffer, file.byteOffset, file.byteLength), found: Record<string, [number, number]> = {};
  const walk = (a: number, end: number) => {
    while (a + 8 <= end) {
      const n = d.getUint32(a), t = String.fromCharCode(...file.subarray(a + 4, a + 8));
      if (n < 8 || a + n > end) return;
      found[t] ??= [a + 8, a + n];
      if (['moov', 'trak', 'mdia', 'minf', 'stbl'].includes(t)) walk(a + 8, a + n);
      a += n;
    }
  };
  walk(0, file.length);
  const { mdhd, stsd, stsz, stsc, stco, stts } = found;
  if (!mdhd || !stsd || !stsz || !stsc || !stco || !stts) return null;
  const one = d.getUint32(stsz[0] + 4), n = d.getUint32(stsz[0] + 8), sizes = Array.from({ length: n }, (_, i) => one || d.getUint32(stsz[0] + 12 + i * 4));
  const runs = Array.from({ length: d.getUint32(stsc[0] + 4) }, (_, i) => [d.getUint32(stsc[0] + 8 + i * 12), d.getUint32(stsc[0] + 12 + i * 12)]);
  const at: number[] = [], chunks = d.getUint32(stco[0] + 4);
  for (let c = 0, run = 0; c < chunks; c++) {
    while (run + 1 < runs.length && runs[run + 1][0] <= c + 1) run++;
    let o = d.getUint32(stco[0] + 8 + c * 4);
    for (let k = 0; k < runs[run][1] && at.length < n; k++) { at.push(o); o += sizes[at.length - 1]; }
  }
  if (at.length !== n || !n) return null;
  return { rate: d.getUint32(mdhd[0] + (file[mdhd[0]] ? 20 : 12)), per: d.getUint32(stts[0] + 12), sizes, at, kind: file.slice(stsd[0] - 8, stsd[1]) };
}
/** A small MP4 holding packets `a` up to `b`. */
export function cutOut(file: Uint8Array, x: Index, a: number, b: number): Uint8Array {
  const n = b - a, dur = n * x.per, unit = u32(65536, 0, 0, 0, 65536, 0, 0, 0, 0x40000000), sizes = x.sizes.slice(a, b);
  const moov = (off: number) => box('moov', box('mvhd', u32(0, 0, 0, x.rate, dur, 65536), u16(256, 0), u32(0, 0), unit, u32(0, 0, 0, 0, 0, 0, 2)),
    box('trak', box('tkhd', u32(7, 0, 0, 1, 0, dur, 0, 0), u16(0, 0, 256, 0), unit, u32(0, 0)),
      box('mdia', box('mdhd', u32(0, 0, 0, x.rate, dur), u16(0x55c4, 0)), box('hdlr', u32(0, 0), text('soun'), u32(0, 0, 0), text('Sound\0')),
        box('minf', box('smhd', u32(0, 0)), box('dinf', box('dref', u32(0, 1), box('url ', u32(1)))),
          box('stbl', x.kind, box('stts', u32(0, 1, n, x.per)), box('stsc', u32(0, 1, 1, n, 1)), box('stsz', u32(0, 0, n, ...sizes)), box('stco', u32(0, 1, off)))))));
  const head = box('ftyp', text('M4A '), u32(512), text('M4A mp42isom')), size = moov(0).length;
  return cat(head, moov(head.length + size + 8), box('mdat', ...sizes.map((s, i) => file.subarray(x.at[a + i], x.at[a + i] + s))));
}

/** Seconds in a piece; how long it goes on under the start of the next; and the run-up a decoder needs to find its voice. */
export const PIECE = 10, SEAM = 0.02;
const RUN_UP = 0.25;
/** `from` and `to`: the seconds of the song it covers. `lead`: where `from` lies in the buffer. */
export interface Piece { buffer: AudioBuffer; from: number; to: number; lead: number; /** where the song ends */ last: number }
export interface Reel { piece: (at: number) => Promise<Piece> }

export function reel(c: BaseAudioContext, packed: ArrayBuffer): Reel {
  const file = new Uint8Array(packed), x = readIndex(file);
  let whole: Promise<Piece> | null = null;
  // a file or a browser that will not have it in pieces: all of it at once, as before
  const all = () => (whole ??= c.decodeAudioData(packed.slice(0)).then((buffer) => ({ buffer, from: 0, to: buffer.duration, lead: 0, last: buffer.duration })));
  return {
    async piece(at) {
      if (!x || whole) return all();
      const s = x.per / x.rate, n = x.sizes.length, k = Math.max(0, Math.floor(Math.min(at, n * s - 0.05) / PIECE + 1e-6)), from = k * PIECE;
      const a = Math.max(0, Math.floor((from - RUN_UP) / s)), b = Math.min(n, Math.ceil((from + PIECE + SEAM) / s) + 1);
      try {
        const buffer = await c.decodeAudioData(cutOut(file, x, a, b).buffer as ArrayBuffer), missing = (b - a) * s - buffer.duration;   // some decoders drop the first few milliseconds
        if (missing > 0.09 || missing < -0.05) return all();
        return { buffer, from, to: Math.min(from + PIECE, n * s), lead: from - a * s - Math.max(0, missing), last: n * s };
      } catch { return all(); }
    },
  };
}
