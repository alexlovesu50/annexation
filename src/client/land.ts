// The land heard from close by. Zoomed in on the map, the song steps back and the place in the middle of the screen is
// heard: the crowd of a city, birds, leaves and crickets over open land, wind over desert and ice, waves and ships' horns at sea. Zoomed out, it
// recedes and the song comes forward again. Beds go round without a seam; birds, footsteps and the like come by chance.
import { atPeace, landOn, sound, stepBack } from './music';

/** What lies in the middle of the screen. `near`: 0 from afar, 1 close to the ground. The rest: how much of each, 0 to 1. */
export interface Look { near: number; sea: number; green: number; bare: number; town: number }
export const AFAR: Look = { near: 0, sea: 0, green: 0, bare: 0, town: 0 };
export const smooth = (x: number) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };

type Bed = 'surf' | 'grove' | 'meadow' | 'waste' | 'square';
const LOUD: Record<Bed, number> = { surf: 0.7, grove: 0.4, meadow: 0.31, waste: 0.44, square: 0.5 };
/** Seconds of itself each file carries before and after the part that goes round. */
const PAD = 0.5, LENGTH: Record<Bed, number> = { surf: 37, grove: 34, meadow: 33, waste: 31, square: 35 };
/** Single sounds: [name, where it begins, how long, how often it is picked]. */
type Call = [string, number, number, number];
const CALLS: Partial<Record<Bed, { file: string; gain: number; every: [number, number]; list: Call[] }>> = {
  surf: { file: 'ships', gain: 0.9, every: [4.5, 12], list: [['liner', 0.1, 5.992, 1.6], ['liner2', 6.212, 7.937, 1.4], ['ferry', 14.27, 6.215, 1.6], ['boat', 20.605, 4.665, 1.2], ['gull', 25.39, 4.179, 1.4], ['gull', 29.689, 3.7, 1.4]] },
  grove: { file: 'birds', gain: 0.75, every: [1.3, 5.2], list: [['tit', 0.1, 2.784, 2], ['tit', 3.004, 2.404, 2], ['blackbird', 5.528, 2.067, 3], ['blackbird', 7.714, 2.179, 3], ['blackbird', 10.014, 2.151, 3], ['robin', 12.284, 3.373, 3], ['robin', 15.777, 3.053, 3], ['warbler', 18.95, 2.858, 3], ['chiffchaff', 21.928, 2.938, 2], ['wren', 24.986, 2.821, 2], ['sparrow', 27.928, 2.363, 3], ['pigeon', 30.41, 5.181, 1.5], ['cuckoo', 35.711, 4.17, 0.6], ['finch', 40.002, 2.118, 3]] },
  square: { file: 'street', gain: 0.55, every: [2.4, 7.5], list: [['steps', 0.1, 5.628, 2], ['steps', 5.848, 5.641, 2], ['steps', 11.609, 5.705, 2], ['steps', 17.434, 5.617, 2], ['cups', 23.171, 1.671, 1.5], ['cups', 24.962, 1.802, 1.5], ['crate', 26.884, 1.868, 1.2], ['wings', 28.872, 2.383, 1], ['bell', 31.375, 2.35, 0.5], ['cart', 33.844, 4.944, 0.8]] },
};

const buffers = new Map<string, AudioBuffer | 'coming'>(), used = new Map<string, number>();
const beds = new Map<Bed, { src: AudioBufferSourceNode; gain: GainNode; level: number; idle: number }>();
let air: { far: BiquadFilterNode; gain: GainNode; near: number } | null = null;
let lately: string[] = [], next: Partial<Record<Bed, number>> = {}, heardAt = 0, clock: number | undefined, sent = false;
const greeted = new Set<Bed>();   // where the first call since arriving has been heard

/** Single sounds are the same in both ears: one is enough to keep. */
const CALLED = new Set(Object.values(CALLS).map((x) => x.file));
function single(c: AudioContext, x: AudioBuffer) { const y = c.createBuffer(1, x.length, x.sampleRate); y.copyToChannel(x.getChannelData(0), 0); return y; }
function fetchSound(c: AudioContext, file: string): AudioBuffer | null {
  const b = buffers.get(file);
  used.set(file, performance.now());
  if (b) return b === 'coming' ? null : b;
  buffers.set(file, 'coming');
  fetch(`/assets/audio/land/${file}.m4a`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then((x) => c.decodeAudioData(x))
    .then((x) => buffers.set(file, CALLED.has(file) ? single(c, x) : x)).catch(() => setTimeout(() => buffers.delete(file), 8000));   // try again a little later
  return null;
}

/** One call from somewhere around: the farther off, the softer and duller. `first`: the greeting on arrival, near enough to be
 *  noticed, and at sea always a ship's horn. False while its file is still on the way. */
function call(c: AudioContext, bed: Bed, out: AudioNode, first: boolean): boolean {
  const k = CALLS[bed]!, b = fetchSound(c, k.file);
  if (!b) return false;
  const free = k.list.filter((x) => (!lately.includes(x[0]) || x[0] === 'steps') && !(first && x[0] === 'gull'));
  let at = Math.random() * free.reduce((s, x) => s + x[3], 0);
  const one = free.find((x) => (at -= x[3]) <= 0) ?? free[0];
  lately = [...lately, one[0]].slice(-3);
  const src = c.createBufferSource(), gain = c.createGain(), dull = c.createBiquadFilter(), pan = c.createStereoPanner(), close = first ? 0.6 + 0.4 * Math.random() : Math.random() ** 1.5, now = c.currentTime, side = Math.random() * 1.7 - 0.85;
  src.buffer = b; src.playbackRate.value = 0.95 + Math.random() * 0.1;
  gain.gain.value = k.gain * (0.4 + 0.6 * close) * 2 * Math.cos((1 - Math.abs(side)) * Math.PI / 4);   // as loud as it is from both ears
  dull.type = 'lowpass'; dull.frequency.value = 2600 + 9000 * close; dull.Q.value = 0.3;
  pan.pan.setValueAtTime(side, now);
  if (one[0] === 'steps' || one[0] === 'cart' || one[0] === 'wings') pan.pan.linearRampToValueAtTime(-side * 0.8, now + one[2]);   // going by
  src.connect(dull).connect(gain).connect(pan).connect(out);
  src.start(now, one[1], one[2]);
  src.onended = () => { pan.disconnect(); src.buffer = null; };
  return true;
}

/** Called a few times a second by the map on screen; null when there is none. */
export function look(v: Look | null) {
  const s = sound(), on = !!v && !!s && landOn() && atPeace();
  heardAt = performance.now();
  const near = on && v.near > 0.03 ? v.near : 0;
  // the sea's files come ahead of the first visit, so that its first horn is not kept waiting
  if (on && !sent) { sent = true; setTimeout(() => { for (const f of ['surf', 'ships']) void fetch(`/assets/audio/land/${f}.m4a`).then((r) => r.arrayBuffer()).catch(() => {}); }, 4000); }
  if (near && v!.sea > 0 && s) fetchSound(s.ctx, 'ships');
  stepBack(near);
  if (!s || (!air && near < 0.02)) return;
  const c = s.ctx, now = c.currentTime;
  if (!air) {
    const far = c.createBiquadFilter(), gain = c.createGain();
    far.type = 'lowpass'; far.Q.value = 0.3; far.frequency.value = 500; gain.gain.value = 0;
    far.connect(gain).connect(s.out);
    air = { far, gain, near: 0 };
    clock = window.setInterval(() => { if (performance.now() - heardAt > 3000) look(null); }, 1500);
  }
  if (Math.abs(near - air.near) > 0.01 || (near === 0) !== (air.near === 0)) {   // coming down it opens up, going up it dulls and fades
    const slow = near > air.near ? 0.45 : 0.7;
    air.gain.gain.setTargetAtTime(near ** 1.3, now, slow);
    air.far.frequency.setTargetAtTime(500 * 32 ** near, now, slow);
    air.near = near;
  }
  const hush = 1 - 0.72 * (v?.town ?? 0);   // a crowd drowns out the birds
  const green = (v?.green ?? 0) * hush * (1 - 0.6 * (v?.sea ?? 0));
  const want: Record<Bed, number> = near < 0.02 || !v ? { surf: 0, grove: 0, meadow: 0, waste: 0, square: 0 } : { surf: v.sea * hush, grove: green, meadow: green, waste: v.bare * hush * (1 - v.sea) ** 2,   // beside the sea wind would only blur the waves
    square: v.town };
  for (const bed of Object.keys(want) as Bed[]) {
    const w = want[bed] < 0.04 ? 0 : want[bed] ** 0.7;
    let b = beds.get(bed);
    if (!b) {
      if (!w) continue;
      const buf = fetchSound(c, bed);
      if (!buf) continue;
      const src = c.createBufferSource(), gain = c.createGain();
      src.buffer = buf; src.loop = true; src.loopStart = PAD; src.loopEnd = PAD + LENGTH[bed]; gain.gain.value = 0;
      src.connect(gain).connect(air.far);
      src.start(now, PAD + Math.random() * (LENGTH[bed] - 1));
      beds.set(bed, b = { src, gain, level: 0, idle: 0 });
    }
    if (Math.abs(w - b.level) > 0.02 || (w === 0 && b.level > 0)) { if (near > 0.02) b.gain.gain.setTargetAtTime(w * LOUD[bed], now, 0.6); b.level = w; }
    if (w) { b.idle = 0; used.set(bed, performance.now()); }
    else if (!b.idle) b.idle = now + 6;
    else if (now > b.idle) { b.src.stop(); b.gain.disconnect(); b.src.buffer = null; beds.delete(bed); }
    if (CALLS[bed]) {
      if (w < 0.3 || near < 0.35) { next[bed] = undefined; greeted.delete(bed); }
      else if (next[bed] === undefined) { fetchSound(c, CALLS[bed]!.file); next[bed] = now + 0.4 + Math.random() * (bed === 'surf' ? 0.8 : 1.6); }
      else if (now > next[bed]!) {
        if (!call(c, bed, b.gain, !greeted.has(bed))) continue;   // still loading: as soon as it is there
        greeted.add(bed);
        const [lo, hi] = CALLS[bed]!.every; next[bed] = now + (lo + Math.random() * (hi - lo)) / Math.max(0.5, w); }
    }
  }
  // what has not been heard for a while gives its memory back
  for (const [f, t] of used) if (performance.now() - t > 40000 && !beds.has(f as Bed)) { buffers.delete(f); used.delete(f); }
}
/** For checking from the console: what is heard of the land. */
(window as unknown as { __land: () => unknown }).__land = () => ({ near: air?.near ?? 0, beds: Object.fromEntries([...beds].map(([k, b]) => [k, +b.level.toFixed(2)])), held: [...buffers].map(([k, b]) => k + (b === 'coming' ? '…' : '')), lately, watching: clock !== undefined });
