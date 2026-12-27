// Background music: eight orchestral pieces written for the game (score and player in assets-src/audio/score, see
// public/assets/CREDITS.md). Running the nation, war and the negotiating table have two pieces each, which take
// turns; the end of a game has one for the winner and one for everyone else. Each file ends with the ring of the
// hall, which sounds on over the next piece, so there is no seam. Sound starts only after the player's first click
// (browsers block autoplay).
export type Scene = 'nation' | 'battle' | 'diplomacy' | 'ending' | 'defeat';
/** `length`: seconds of music, without the ring after it: when the next piece starts. */
interface Track { file: string; length: number }
const TRACKS: Record<Scene, Track[]> = {
  nation: [{ file: 'archon-nation', length: 213.552 }, { file: 'open-country', length: 149.557 }],
  battle: [{ file: 'archon-battle', length: 100 }, { file: 'iron-tide', length: 109.642 }],
  diplomacy: [{ file: 'archon-diplomacy', length: 140.048 }, { file: 'long-table', length: 153.517 }],
  ending: [{ file: 'archon-ending', length: 91.039 }],
  defeat: [{ file: 'elegy', length: 114.649 }],
};
const LOOPS: Scene[] = ['nation', 'battle', 'diplomacy'];   // the two endings play once
const XFADE = 2.2;       // scene change (battle cuts in faster)
const AHEAD = 150;       // seconds of music kept scheduled

const KEY = 'annex.music';
interface Prefs { on: boolean; vol: number }
export function musicPrefs(): Prefs {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? ''); if (typeof v.on === 'boolean' && typeof v.vol === 'number') return v; } catch { /* first time */ }
  return { on: true, vol: 0.45 };
}

interface Pass { src: AudioBufferSourceNode; file: string; piece: number; began: number }
interface Voice { gain: GainNode; passes: Pass[]; timer?: number }
let ctx: AudioContext | null = null, master: GainNode | null = null;
const buffers = new Map<string, AudioBuffer>(), loads = new Map<string, Promise<AudioBuffer | null>>();
let scene: Scene | null = null, wanted: Scene = 'nation';
let voice: Voice | null = null;
let prefs = musicPrefs();
const listeners = new Set<() => void>();

function ensure() {
  if (ctx) return;
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = prefs.vol;
  master.connect(ctx.destination);
}
/** Load one piece (once); null if it fails, so a later call tries again. */
function load(file: string): Promise<AudioBuffer | null> {
  let p = loads.get(file);
  if (!p) {
    p = fetch(`/assets/audio/${file}.m4a`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then((b) => ctx!.decodeAudioData(b))
      .then((b) => { buffers.set(file, b); return b; })
      .catch(() => { loads.delete(file); return null; });
    loads.set(file, p);
  }
  return p;
}

/** Which piece a scene goes on with, and from where: running the nation picks up after a battle where it was left. */
const place = new Map<Scene, { piece: number; from: number }>();
const track = (sc: Scene, piece: number) => TRACKS[sc][piece % TRACKS[sc].length];
const due = (sc: Scene) => track(sc, place.get(sc)?.piece ?? 0).file;

/** A piece takes 40 to 80 MB once decoded: keep only what is playing or queued and what each other scene would start with. */
function prune() {
  const keep = new Set([due(wanted), ...(voice?.passes ?? []).map((x) => x.file), ...LOOPS.filter((sc) => sc !== scene).map(due)]);
  for (const f of buffers.keys()) if (!keep.has(f)) { buffers.delete(f); loads.delete(f); }
}

/** Fade out what is playing and remember the place. */
function leave() {
  if (!ctx || !voice || !scene) return;
  const old = voice, now = ctx.currentTime;
  const cur = [...old.passes].reverse().find((x) => x.began <= now) ?? old.passes[0];
  if (cur && scene === 'battle') place.set(scene, { piece: cur.piece + 1, from: 0 });   // the next battle has the other piece
  else if (cur && LOOPS.includes(scene)) place.set(scene, { piece: cur.piece, from: Math.min(Math.max(0, now - cur.began), track(scene, cur.piece).length - 1) });
  voice = null; scene = null;
  clearTimeout(old.timer);
  old.gain.gain.cancelScheduledValues(now);
  old.gain.gain.setValueAtTime(old.gain.gain.value, now);
  old.gain.gain.linearRampToValueAtTime(0, now + XFADE);
  setTimeout(() => { for (const x of old.passes) try { x.src.stop(); } catch { /* done */ } old.gain.disconnect(); prune(); if (all) loadAllMusic(); }, (XFADE + 0.2) * 1000);
}

function startScene(next: Scene, buffer: AudioBuffer) {
  if (!ctx || !master) return;
  const c = ctx, now = c.currentTime;
  leave();
  let { piece, from } = place.get(next) ?? { piece: 0, from: 0 };
  let at = now + 0.05, last = buffer, lastPiece = piece;
  const v: Voice = { gain: c.createGain(), passes: [] };
  v.gain.gain.setValueAtTime(0, now);
  v.gain.gain.linearRampToValueAtTime(1, now + (from > 0 ? XFADE : 0.4));
  v.gain.connect(master);
  voice = v; scene = next;
  /** Queue one piece from `from` seconds on, starting at `at`. */
  const queue = (b: AudioBuffer, n: number) => {
    const src = c.createBufferSource(), t = track(next, n), pass: Pass = { src, file: t.file, piece: n, began: at - from };
    src.buffer = b;
    src.connect(v.gain);
    src.start(at, from);
    v.passes.push(pass);
    src.onended = () => { v.passes = v.passes.filter((x) => x !== pass); src.buffer = null; prune(); };
    at += t.length - from; from = 0; last = b; lastPiece = n;
  };
  // Keep pieces queued on the audio clock well ahead: background tabs and phones throttle timers to about
  // once a minute, so a timer that fires just before each seam would leave silence.
  const step = async () => {
    while (voice === v && LOOPS.includes(next) && at < c.currentTime + AHEAD) {
      const b = await load(track(next, piece + 1).file);
      if (voice !== v) return;
      at = Math.max(at, c.currentTime + 0.05);
      if (b) queue(b, ++piece); else queue(last, lastPiece);   // no connection: once more what we have
    }
    if (voice === v) v.timer = window.setTimeout(() => void step(), Math.max(1000, (at - c.currentTime - AHEAD / 2) * 1000));
  };
  queue(buffer, piece);
  void step();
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
  if (!prefs.on) leave(); else void begin();
  listeners.forEach((f) => f());
}
/** Silence while the player speaks into the microphone; the choice in the settings is left alone. */
export function hush(on: boolean) { if (master && ctx) master.gain.setTargetAtTime(on ? 0 : prefs.vol, ctx.currentTime, on ? 0.15 : 0.6); }
export const onMusic = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

/** Load the scene's music if needed and switch to it, unless the scene changed again meanwhile. */
async function play(sc: Scene) {
  if (scene === sc) return;
  const b = await load(due(sc));
  if (!b || sc !== wanted || !prefs.on || scene === sc) return;
  startScene(sc, b);
}
async function begin() {
  ensure();
  // not awaited: until the browser allows sound the promise stays open; what is queued meanwhile starts when it does
  if (ctx && ctx.state !== 'running' && !document.hidden) void ctx.resume().catch(() => {});
  await play(wanted);
  if (all) loadAllMusic();
}
/** In a game: fetch what the other scenes would start with in the background, so changing scene is instant. */
let all = false;
export function loadAllMusic() {
  all = true;
  if (ctx && prefs.on) for (const sc of LOOPS) if (sc !== scene) void load(due(sc));
}
/** Start with the player's first tap, click or key, and pick up again whenever the sound was stopped or failed to load.
 *  Browsers allow sound on a mouse press, but on a touch screen only once the finger is lifted: so both are heard. */
let armed = false;
export function armMusic() {
  if (armed) return;
  armed = true;
  const wake = () => { if (!document.hidden && prefs.on && (!voice || ctx?.state !== 'running')) void begin(); };
  for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(e, wake, { capture: true, passive: true });
  // Whoever leaves the game (Home, Back, another app or tab, a locked screen) leaves the music too: it stops at once and
  // goes on from the same bar when they come back. The audio clock stands still meanwhile, so nothing queued is lost.
  const still = () => { if (ctx) void ctx.suspend().catch(() => {}); }, back = () => { if (ctx && !document.hidden) wake(); };
  document.addEventListener('visibilitychange', () => (document.hidden ? still() : back()));
  window.addEventListener('pagehide', still);
  window.addEventListener('pageshow', back);
  document.addEventListener('freeze', still);
}
/** For checking from the console: what is playing and queued. */
(window as unknown as { __music: () => unknown }).__music = () => ({ scene, wanted, state: ctx?.state, loaded: [...buffers.keys()], queue: voice?.passes.map((x) => [x.file, +(x.began - (ctx?.currentTime ?? 0)).toFixed(1)]) ?? [], sources: voice?.passes.length ?? 0, on: prefs.on, vol: prefs.vol });
