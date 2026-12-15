// Cut points come from the composer's timestamps, snapped to the onsets measured in the audio.
// Background music: one track with four themes ("The Archon's Pen"), played by scene. Each scene loops its
// own section of the track; changing scene crossfades. Loops are scheduled with overlapping fades so the seam
// is never heard. Sound starts only after the player's first click (browsers block autoplay).
export type Scene = 'nation' | 'battle' | 'diplomacy' | 'ending';
const URL_ = '/assets/audio/archons-pen.m4a';
/** Sections of the track (seconds). The nation theme flows into the closing section and back to the start. */
const SECTIONS: Record<Scene, [number, number][]> = {
  nation: [[0.18, 84.1], [156, 179.5]],
  battle: [[84.05, 132.3]],
  diplomacy: [[132.3, 156]],
  ending: [[156, 179.5]],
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

let ctx: AudioContext | null = null, master: GainNode | null = null, buffer: AudioBuffer | null = null, loading: Promise<void> | null = null;
let scene: Scene | null = null, wanted: Scene = 'nation';
let voice: { gain: GainNode; srcs: AudioBufferSourceNode[]; timer?: number } | null = null;
let prefs = musicPrefs();
const listeners = new Set<() => void>();

function ensure(): Promise<void> {
  if (loading) return loading;
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = prefs.vol;
  master.connect(ctx.destination);
  loading = fetch(URL_).then((r) => r.arrayBuffer()).then((b) => ctx!.decodeAudioData(b)).then((b) => { buffer = b; }).catch(() => { loading = null; });
  return loading;
}

/** Play one pass of a section on `v`, starting at `at`; returns when the next pass should start. */
function pass(v: NonNullable<typeof voice>, [a, b]: [number, number], at: number, fadeIn: boolean) {
  const c = ctx!, src = c.createBufferSource(), g = c.createGain();
  src.buffer = buffer;
  src.connect(g); g.connect(v.gain);
  const len = Math.min(b, buffer!.duration) - a;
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
      at = pass(v, parts[i % parts.length], at, i > 0);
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
  settle = window.setTimeout(() => { if (prefs.on && buffer && scene !== wanted) startScene(wanted); }, scene ? 1200 : 0);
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

async function begin() {
  await ensure();
  if (ctx?.state === 'suspended') await ctx.resume();
  if (prefs.on && buffer && scene !== wanted) startScene(wanted);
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
(window as unknown as { __music: () => unknown }).__music = () => ({ scene, wanted, state: ctx?.state, loaded: !!buffer, sources: voice?.srcs.length ?? 0, on: prefs.on, vol: prefs.vol });
