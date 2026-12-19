// Background music: public-domain orchestral recordings (see public/assets/CREDITS.md), one file per scene.
// Each scene loops its own sections; changing scene crossfades. Loops are scheduled with overlapping fades so
// the seam is never heard. Sound starts only after the player's first click (browsers block autoplay).
export type Scene = 'nation' | 'battle' | 'diplomacy' | 'ending';
const FILE: Record<Scene, string> = {
  nation: '/assets/audio/nation.m4a',       // Dvořák, Symphony No. 9 "From the New World", IV (opening and coda)
  battle: '/assets/audio/battle.m4a',       // Holst, The Planets, I. Mars, the Bringer of War
  diplomacy: '/assets/audio/diplomacy.m4a', // Dvořák, Symphony No. 9, II. Largo
  ending: '/assets/audio/ending.m4a',       // Beethoven, Symphony No. 5, IV
};
/** Sections of each file (seconds), measured on the encoded files. */
const SECTIONS: Record<Scene, [number, number][]> = {
  nation: [[1.05, 104.06], [105.02, 272.06]],
  battle: [[1.02, 101.08], [102.02, 252.06]],
  diplomacy: [[1.05, 151.06]],
  ending: [[1.04, 96.06]],
};
const FADE = 1.6;        // seconds of overlap at each seam
const XFADE = 2.2;       // scene change (battle cuts in faster)
const AHEAD = 150;       // seconds of music kept scheduled

const KEY = 'annex.music';
interface Prefs { on: boolean; vol: number }
export function musicPrefs(): Prefs {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? ''); if (typeof v.on === 'boolean' && typeof v.vol === 'number') return v; } catch { /* first time */ }
  return { on: true, vol: 0.45 };
}

let ctx: AudioContext | null = null, master: GainNode | null = null;
const buffers = new Map<Scene, AudioBuffer>(), loads = new Map<Scene, Promise<AudioBuffer | null>>();
let scene: Scene | null = null, wanted: Scene = 'nation';
let voice: { gain: GainNode; srcs: AudioBufferSourceNode[]; timer?: number } | null = null;
let prefs = musicPrefs();
const listeners = new Set<() => void>();

function ensure() {
  if (ctx) return;
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = prefs.vol;
  master.connect(ctx.destination);
}
/** Load one scene's file (once); null if it fails, so a later call tries again. */
function load(sc: Scene): Promise<AudioBuffer | null> {
  let p = loads.get(sc);
  if (!p) {
    p = fetch(FILE[sc]).then((r) => r.arrayBuffer()).then((b) => ctx!.decodeAudioData(b))
      .then((b) => { buffers.set(sc, b); return b; })
      .catch(() => { loads.delete(sc); return null; });
    loads.set(sc, p);
  }
  return p;
}

/** Play one pass of a section on `v`, starting at `at`; returns when the next pass should start. */
function pass(v: NonNullable<typeof voice>, buffer: AudioBuffer, [a, b]: [number, number], at: number, fadeIn: boolean) {
  const c = ctx!, src = c.createBufferSource(), g = c.createGain();
  src.buffer = buffer;
  src.connect(g); g.connect(v.gain);
  const len = Math.min(b, buffer.duration) - a;
  g.gain.setValueAtTime(fadeIn ? 0 : 1, at);
  if (fadeIn) g.gain.linearRampToValueAtTime(1, at + FADE);
  g.gain.setValueAtTime(1, at + len - FADE);
  g.gain.linearRampToValueAtTime(0, at + len);
  src.start(at, a, len);
  v.srcs.push(src);
  src.onended = () => { v.srcs = v.srcs.filter((x) => x !== src); };
  return at + len - FADE;
}

function startScene(next: Scene) {
  const buffer = buffers.get(next);
  if (!ctx || !buffer || !master) return;
  const c = ctx, now = c.currentTime;
  // fade out what is playing
  if (voice) {
    const old = voice;
    clearTimeout(old.timer);
    old.gain.gain.cancelScheduledValues(now);
    old.gain.gain.setValueAtTime(old.gain.gain.value, now);
    old.gain.gain.linearRampToValueAtTime(0, now + XFADE);
    setTimeout(() => { for (const x of old.srcs) try { x.stop(); } catch { /* done */ } old.gain.disconnect(); }, (XFADE + 0.2) * 1000);
  }
  const v = { gain: c.createGain(), srcs: [] as AudioBufferSourceNode[], timer: undefined as number | undefined };
  v.gain.gain.setValueAtTime(0, now);
  v.gain.gain.linearRampToValueAtTime(1, now + (next === 'battle' ? 0.6 : XFADE));
  v.gain.connect(master);
  voice = v; scene = next;
  const parts = SECTIONS[next];
  let i = 0, at = now + 0.05;
  // Keep passes queued on the audio clock well ahead: background tabs and phones throttle timers to about
  // once a minute, so a timer that fires just before each seam would leave silence.
  const step = () => {
    if (voice !== v) return;
    while (at < c.currentTime + AHEAD) {
      at = pass(v, buffer, parts[i % parts.length], at, i > 0);
      i++;
      if (next === 'ending' && i >= parts.length) return;   // the ending plays once
    }
    v.timer = window.setTimeout(step, Math.max(1000, (at - c.currentTime - AHEAD / 2) * 1000));
  };
  step();
}

/** The scene the game is in now; music follows it (after a short settle, so brief flickers do not switch). */
let settle: number | undefined;
export function setScene(next: Scene) {
  wanted = next;
  clearTimeout(settle);
  settle = window.setTimeout(() => { if (prefs.on && ctx) void play(wanted); }, scene ? 1200 : 0);
}

export function setMusic(p: Partial<Prefs>) {
  prefs = { ...prefs, ...p };
  localStorage.setItem(KEY, JSON.stringify(prefs));
  if (master && ctx) master.gain.setTargetAtTime(prefs.vol, ctx.currentTime, 0.1);
  if (!prefs.on && voice && ctx) { const v = voice; voice = null; scene = null; clearTimeout(v.timer); v.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.3); setTimeout(() => { for (const x of v.srcs) try { x.stop(); } catch { /* done */ } }, 1500); }
  if (prefs.on) void begin();
  listeners.forEach((f) => f());
}
export const onMusic = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

/** Load the scene's music if needed and switch to it, unless the scene changed again meanwhile. */
async function play(sc: Scene) {
  if (!(await load(sc)) || sc !== wanted || !prefs.on || scene === sc) return;
  startScene(sc);
}
async function begin() {
  ensure();
  if (ctx?.state === 'suspended') await ctx.resume();
  await play(wanted);
  // fetch the other scenes' music in the background, so changing scene is instant
  for (const sc of Object.keys(FILE) as Scene[]) void load(sc);
}
/** Start on the first click or key press anywhere (browsers allow sound only after one). */
export function armMusic() {
  const go = () => { window.removeEventListener('pointerdown', go); window.removeEventListener('keydown', go); if (prefs.on) void begin(); };
  window.addEventListener('pointerdown', go);
  window.addEventListener('keydown', go);
  // Phones and some browsers suspend the audio when the screen locks or the tab is hidden; wake it up again.
  const wake = () => { if (ctx && ctx.state !== 'running' && prefs.on && document.visibilityState === 'visible') void ctx.resume(); };
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('pointerdown', wake);
}
/** For checking from the console: what is playing. */
(window as unknown as { __music: () => unknown }).__music = () => ({ scene, wanted, state: ctx?.state, loaded: [...buffers.keys()], sources: voice?.srcs.length ?? 0, on: prefs.on, vol: prefs.vol });
