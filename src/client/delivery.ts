/** How well a speech is spoken, judged on the speaker's own device from loudness and pitch alone: nothing is recorded,
 *  understood or sent anywhere. Twenty samples a second. */
export interface Sample { db: number; hz?: number }
export const RATE = 20;
export interface Delivery { power: number; tone: number; pause: number; length: number; score: number }
const ramp = (x: number, a: number, b: number) => Math.max(0, Math.min(1, (x - a) / (b - a)));
const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / Math.max(1, x.length);
const spread = (x: number[]) => { const m = mean(x); return Math.sqrt(mean(x.map((v) => (v - m) ** 2))); };

/** The room's own noise: the quietest tenth. */
export function floorOf(s: Sample[]) { const d = s.map((x) => x.db).sort((a, b) => a - b); return Math.max(-75, d[Math.floor(d.length * 0.1)] ?? -75); }
export const speaking = (db: number, floor: number) => db > Math.max(-52, Math.min(floor, -42) + 9);

/** null when hardly anything was heard. */
export function judge(all: Sample[]): Delivery | null {
  const floor = floorOf(all), on = all.map((x) => speaking(x.db, floor));
  const first = on.indexOf(true), last = on.lastIndexOf(true), voiced = all.filter((_, i) => on[i]);
  if (voiced.length < 3 * RATE) return null;
  const secs = (last - first + 1) / RATE;
  // pauses of a third of a second to two and a half: room for a sentence to land; longer ones are lost words
  let short = 0, long = 0;
  for (let i = first, run = 0; i <= last; i++) { if (!on[i]) run++; else { const t = run / RATE; if (t >= 0.35 && t <= 2.5) short++; else if (t > 2.5) long++; run = 0; } }
  const per10 = short / secs * 10;
  const loud = voiced.map((x) => x.db), semis = voiced.filter((x) => x.hz).map((x) => 12 * Math.log2(x.hz!));
  const power = ramp(mean(loud) - Math.max(floor, -65), 9, 26);
  const tone = 0.5 * ramp(spread(loud), 2, 6) + 0.5 * (semis.length > RATE ? ramp(spread(semis), 1, 3.2) : 0.4);
  const pause = Math.max(0, ramp(per10, 0, 1) * (1 - ramp(per10, 4.5, 8)) - long * 0.2);
  const length = ramp(secs, 5, 18);
  const score = Math.round((0.3 * power + 0.3 * tone + 0.2 * pause + 0.2 * length) * 100) / 100;
  return { power, tone, pause, length, score };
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
    read: () => {
      an.getFloatTimeDomainData(buf);
      let e = 0; for (const v of buf) e += v * v;
      const db = 10 * Math.log10(e / buf.length + 1e-9);
      return { db, hz: db > -52 ? pitchOf(buf, ctx.sampleRate) : undefined };
    },
    stop: () => { stream.getTracks().forEach((t) => t.stop()); void ctx.close().catch(() => {}); },
  };
}

/** A hall applauding: many small claps, more and longer the better the speech. */
export function applause(score: number, vol: number) {
  if (vol <= 0) return;
  const ctx = new AudioContext(), secs = 1.6 + score * 3, rate = ctx.sampleRate, b = ctx.createBuffer(2, Math.ceil(secs * rate), rate);
  const claps = Math.round((60 + 900 * score * score) * secs / 3);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let k = 0; k < claps; k++) {
      const t = Math.random() ** 1.25 * secs, at = Math.floor(t * rate), len = Math.floor(rate * (0.008 + Math.random() * 0.016));
      const amp = (0.05 + Math.random() * 0.16) * Math.min(1, t * 5 + 0.2) * (1 - t / secs) ** 0.7;
      for (let i = 0; i < len && at + i < d.length; i++) d[at + i] += (Math.random() * 2 - 1) * amp * (1 - i / len) ** 2;
    }
  }
  const src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = b; band.type = 'bandpass'; band.frequency.value = 1500; band.Q.value = 0.6; g.gain.value = Math.min(1.4, vol * 2.4);
  src.connect(band).connect(g).connect(ctx.destination);
  src.onended = () => void ctx.close().catch(() => {});
  src.start();
}
