// Background music: four orchestral pieces written for the game on the themes of "The Archon's Pen" (score and
// player in assets-src/audio/score, see public/assets/CREDITS.md), one file per scene. Each file ends with the
// ring of the hall, which sounds on over the next pass, so the loop has no seam. Sound starts only after the
// player's first click (browsers block autoplay).
export type Scene = 'nation' | 'battle' | 'diplomacy' | 'ending';
const FILE: Record<Scene, string> = {
  nation: '/assets/audio/archon-nation.m4a',
  battle: '/assets/audio/archon-battle.m4a',
  diplomacy: '/assets/audio/archon-diplomacy.m4a',
  ending: '/assets/audio/archon-ending.m4a',
};
/** Length of the music in seconds, without the ring after it: when the next pass starts. */
const LENGTH: Record<Scene, number> = { nation: 213.552, battle: 100, diplomacy: 140.048, ending: 91.039 };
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
let voice: { gain: GainNode; srcs: AudioBufferSourceNode[]; began: number; timer?: number } | null = null;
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
    p = fetch(FILE[sc]).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then((b) => ctx!.decodeAudioData(b))
      .then((b) => { buffers.set(sc, b); return b; })
      .catch(() => { loads.delete(sc); return null; });
    loads.set(sc, p);
  }
  return p;
}

/** Play one pass from `from` seconds into the piece, starting at `at`; returns when the next pass should start. */
function pass(v: NonNullable<typeof voice>, buffer: AudioBuffer, sc: Scene, at: number, from: number) {
  const src = ctx!.createBufferSource();
  src.buffer = buffer;
  src.connect(v.gain);
  src.start(at, from);
  v.srcs.push(src);
  src.onended = () => { v.srcs = v.srcs.filter((x) => x !== src); };
  return at + LENGTH[sc] - from;
}

/** Where a piece was left, so running the nation goes on after a battle instead of from the top. */
const left = new Map<Scene, number>();
function startScene(next: Scene) {
  const buffer = buffers.get(next);
  if (!ctx || !buffer || !master) return;
  const c = ctx, now = c.currentTime;
  // fade out what is playing
  if (voice) {
    const old = voice;
    if (scene === 'nation' || scene === 'diplomacy') left.set(scene, Math.max(0, now - old.began) % LENGTH[scene]);
    clearTimeout(old.timer);
    old.gain.gain.cancelScheduledValues(now);
    old.gain.gain.setValueAtTime(old.gain.gain.value, now);
    old.gain.gain.linearRampToValueAtTime(0, now + XFADE);
    setTimeout(() => { for (const x of old.srcs) try { x.stop(); } catch { /* done */ } old.gain.disconnect(); }, (XFADE + 0.2) * 1000);
  }
  let from = left.get(next) ?? 0, at = now + 0.05, first = true;
  const v = { gain: c.createGain(), srcs: [] as AudioBufferSourceNode[], began: at - from, timer: undefined as number | undefined };
  v.gain.gain.setValueAtTime(0, now);
  v.gain.gain.linearRampToValueAtTime(1, now + (from > 0 ? XFADE : 0.4));
  v.gain.connect(master);
  voice = v; scene = next;
  // Keep passes queued on the audio clock well ahead: background tabs and phones throttle timers to about
  // once a minute, so a timer that fires just before each seam would leave silence.
  const step = () => {
    if (voice !== v) return;
    while (at < c.currentTime + AHEAD) {
      if (next === 'ending' && !first) return;   // the ending plays once
      at = pass(v, buffer, next, at, from);
      from = 0; first = false;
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
  // not awaited: until the browser allows sound the promise stays open; what is queued meanwhile starts when it does
  if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => {});
  await play(wanted);
  if (all) loadAllMusic();
}
/** In a game: fetch the other scenes' music in the background, so changing scene is instant. */
let all = false;
export function loadAllMusic() {
  all = true;
  if (ctx && prefs.on) for (const sc of Object.keys(FILE) as Scene[]) void load(sc);
}
/** Start with the player's first tap, click or key, and pick up again whenever the sound was stopped or failed to load.
 *  Browsers allow sound on a mouse press, but on a touch screen only once the finger is lifted: so both are heard. */
let armed = false;
export function armMusic() {
  if (armed) return;
  armed = true;
  const wake = () => { if (prefs.on && (!voice || ctx?.state !== 'running')) void begin(); };
  for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(e, wake, { capture: true, passive: true });
  // Phones and some browsers suspend the audio when the screen locks or the tab is hidden; wake it up again.
  document.addEventListener('visibilitychange', () => { if (ctx && document.visibilityState === 'visible') wake(); });
}
/** For checking from the console: what is playing. */
(window as unknown as { __music: () => unknown }).__music = () => ({ scene, wanted, state: ctx?.state, loaded: [...buffers.keys()], sources: voice?.srcs.length ?? 0, on: prefs.on, vol: prefs.vol });
