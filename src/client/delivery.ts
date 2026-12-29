/** How well a speech is spoken, judged on the speaker's own device from loudness, pitch and the sharpness of the consonants:
 *  nothing is recorded, understood or sent anywhere. Twenty samples a second. */
export interface Sample { db: number; hz?: number; edge?: number }
export const RATE = 20;
export type Part = 'diction' | 'power' | 'tone' | 'pause' | 'length';
export type Delivery = Record<Part, number> & { score: number };
const ramp = (x: number, a: number, b: number) => Math.max(0, Math.min(1, (x - a) / (b - a)));
const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / Math.max(1, x.length);
const spread = (x: number[]) => { const m = mean(x); return Math.sqrt(mean(x.map((v) => (v - m) ** 2))); };

/** The room's own noise: the quietest tenth. */
export function floorOf(s: Sample[]) { const d = s.map((x) => x.db).sort((a, b) => a - b); return Math.max(-75, d[Math.floor(d.length * 0.1)] ?? -75); }
export const speaking = (db: number, floor: number) => db > Math.max(-52, Math.min(floor, -42) + 9);

/** Syllables: the peaks of loudness that stand clear of the dips beside them. How many a second, and how deep the dips are. */
function syllables(on: boolean[], all: Sample[]) {
  let n = 0, deep = 0, up = -Infinity, low = Infinity, rising = true;
  all.forEach((x, i) => {
    if (!on[i]) { if (!rising || up > -Infinity) { up = -Infinity; low = Infinity; rising = true; } return; }
    if (rising) { if (x.db > up) up = x.db; else if (up - x.db >= 2) { n++; rising = false; low = x.db; } }
    else if (x.db < low) low = x.db; else if (x.db - low >= 2) { deep += up - low; rising = true; up = x.db; }
  });
  return { n, depth: deep / Math.max(1, n) };
}
/** null when hardly anything was heard. A strict jury: every part counts, and one weak part pulls the whole speech down. */
export function judge(all: Sample[]): Delivery | null {
  const floor = floorOf(all), on = all.map((x) => speaking(x.db, floor));
  const first = on.indexOf(true), last = on.lastIndexOf(true), voiced = all.filter((_, i) => on[i]);
  if (voiced.length < 3 * RATE) return null;
  const secs = (last - first + 1) / RATE;
  // pauses of a third of a second to two and a half: room for a sentence to land; longer ones are lost words
  let short = 0, long = 0;
  for (let i = first, run = 0; i <= last; i++) { if (!on[i]) run++; else { const t = run / RATE; if (t >= 0.35 && t <= 2.5) short++; else if (t > 2.5) long++; run = 0; } }
  const per10 = short / secs * 10;
  const loud = voiced.map((x) => x.db), semis = voiced.filter((x) => x.hz).map((x) => 12 * Math.log2(x.hz!)), edges = voiced.filter((x) => x.edge !== undefined).map((x) => x.edge!);
  const y = syllables(on, all), pace = y.n / (voiced.length / RATE);
  // clear words: the voice opens and closes on every syllable, consonants stand out from vowels, and nobody rushes
  const diction = (0.55 * ramp(y.depth, 3, 15) + 0.45 * (edges.length > RATE ? ramp(spread(edges), 2, 9) : 0.4)) * (0.4 + 0.6 * ramp(pace, 1, 2) * (1 - ramp(pace, 5, 7)));
  const power = ramp(mean(loud) - Math.max(floor, -65), 12, 34);
  const tone = 0.4 * ramp(spread(loud), 3, 11) + 0.6 * (semis.length > RATE ? ramp(spread(semis), 1.2, 5.5) : 0.3);
  const pause = Math.max(0, ramp(per10, 0, 2.2) * (1 - ramp(per10, 4, 7)) - long * 0.25);
  const length = ramp(secs, 6, 28);
  const part = { diction, power, tone, pause, length };
  return { ...part, score: Math.round(Math.exp((Object.keys(SHARE) as Part[]).reduce((a, k) => a + SHARE[k] * Math.log(Math.max(0.05, part[k])), 0)) * 100) / 100 };
}
const SHARE: Record<Part, number> = { diction: 0.3, tone: 0.25, pause: 0.2, power: 0.15, length: 0.1 };

/** One moment of sound: how loud, at what pitch, and how sharp (consonants hiss and click, vowels do not). */
export function hear(buf: Float32Array, rate: number): Sample {
  let e = 0, h = 0;
  for (let i = 0; i < buf.length; i++) { e += buf[i] * buf[i]; if (i) h += (buf[i] - buf[i - 1]) ** 2; }
  const db = 10 * Math.log10(e / buf.length + 1e-9);
  return db > -52 ? { db, hz: pitchOf(buf, rate), edge: 10 * Math.log10((h + 1e-9) / (e + 1e-9)) } : { db };
}

/** The voice's pitch by autocorrelation (70-400 Hz), or undefined when there is none. */
export function pitchOf(buf: Float32Array, rate: number): number | undefined {
  const step = Math.max(1, Math.round(rate / 12000)), n = Math.floor(buf.length / step), x = new Float32Array(n), r = rate / step;
  for (let i = 0; i < n; i++) x[i] = buf[i * step];
  let e0 = 0; for (const v of x) e0 += v * v;
  if (e0 / n < 1e-6) return undefined;
  const lo = Math.floor(r / 400), hi = Math.min(Math.floor(r / 70), Math.floor(n / 2));
  const at = (lag: number) => { let c = 0, e = 0, f = 0; for (let i = 0; i + lag < n; i++) { c += x[i] * x[i + lag]; e += x[i] * x[i]; f += x[i + lag] * x[i + lag]; } return c / Math.sqrt(e * f + 1e-12); };
  let best = 0, lag = 0;
  for (let l = lo; l <= hi; l++) { const c = at(l); if (c > best + 0.02) { best = c; lag = l; } }   // a later peak must be clearly better: the first is the note, the rest its echoes
  return best > 0.6 && lag > lo ? r / lag : undefined;
}

export interface Mic { stream: MediaStream; ctx: AudioContext; read: () => Sample; stop: () => void }
/** Opens the microphone (and the front camera when wanted). Throws what the browser throws when it is refused. */
export async function openMic(camera: boolean): Promise<Mic> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: false },
    video: camera ? { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 } } : false,
  });
  const ctx = new AudioContext(), an = ctx.createAnalyser(), buf = new Float32Array(2048);
  void ctx.resume().catch(() => {});
  an.fftSize = 2048;
  ctx.createMediaStreamSource(stream).connect(an);
  return {
    stream, ctx,
    read: () => { an.getFloatTimeDomainData(buf); return hear(buf, ctx.sampleRate); },
    stop: () => { stream.getTracks().forEach((t) => t.stop()); void ctx.close().catch(() => {}); },
  };
}

/** Share of the hall that rises to its feet for a speech of this worth (0-1). Hardly ever everyone. */
export const standing = (v: number) => Math.round(ramp(v, 0.36, 0.97) ** 1.35 * 100) / 100;
/** A hall applauding: a few polite claps for a poor speech; for a great one the sound swells as people rise, and lasts. */
export function applause(score: number, vol: number) {
  if (vol <= 0) return;
  const up = standing(score), ctx = new AudioContext(), secs = 2.2 + up * 6, rate = ctx.sampleRate, b = ctx.createBuffer(2, Math.ceil(secs * rate), rate);
  const claps = Math.round((14 + 60 * score + 420 * up) * secs);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let k = 0; k < claps; k++) {
      const t = Math.random() ** 1.1 * secs, at = Math.floor(t * rate), len = Math.floor(rate * (0.008 + Math.random() * 0.016));
      const amp = (0.05 + Math.random() * 0.16) * Math.min(1, t / (0.3 + up * 1.4) + 0.15) * Math.min(1, (secs - t) / (secs * 0.45)) ** 0.8;
      for (let i = 0; i < len && at + i < d.length; i++) d[at + i] += (Math.random() * 2 - 1) * amp * (1 - i / len) ** 2;
    }
  }
  const src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = b; band.type = 'bandpass'; band.frequency.value = 1500; band.Q.value = 0.6; g.gain.value = Math.min(1.4, vol * 2.4);
  src.connect(band).connect(g).connect(ctx.destination);
  src.onended = () => void ctx.close().catch(() => {});
  src.start();
}
