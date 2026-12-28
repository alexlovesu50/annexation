// Background music: the game's own songs, and nothing else. "The Dawn of Our Reign" is the title: the home screen, the
// waiting room and a victory. "The Living Realm" is the game itself, and "Ah ah ah" its battles. Each scene may get a song of
// its own here later; scenes that share one play it on without a break. Sound starts only after the player's first click
// (browsers block autoplay).
export type Scene = 'home' | 'nation' | 'battle' | 'diplomacy' | 'ending' | 'defeat';
/** `length`: when the song starts over, in seconds (its last ring and a breath included). `gain`: brings songs to one loudness. */
interface Song { file: string; length: number; gain: number }
const DAWN: Song = { file: 'dawn-of-our-reign', length: 135.4, gain: 0.68 }, REALM: Song = { file: 'living-realm-2', length: 176.6, gain: 0.66 };
const CLASH: Song = { file: 'ah-ah-ah', length: 190.2, gain: 0.68 };
const SONGS: Record<Scene, Song> = { home: DAWN, nation: REALM, battle: CLASH, diplomacy: REALM, ending: DAWN, defeat: REALM };
/** The scenes a game moves between: their songs are kept ready while it is played. */
const PLAY: Scene[] = ['nation', 'battle', 'diplomacy'];
const XFADE = 2.2;       // from one song to another
const AHEAD = 150;       // seconds of music kept scheduled

const KEY = 'annex.music';
interface Prefs { on: boolean; vol: number }
export function musicPrefs(): Prefs {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? ''); if (typeof v.on === 'boolean' && typeof v.vol === 'number') return { on: v.on, vol: v.vol }; } catch { /* first time */ }
  return { on: true, vol: 0.45 };
}

interface Pass { src: AudioBufferSourceNode; began: number }
interface Voice { song: Song; gain: GainNode; passes: Pass[]; timer?: number }
let ctx: AudioContext | null = null, master: GainNode | null = null;
const buffers = new Map<string, AudioBuffer>(), loads = new Map<string, Promise<AudioBuffer | null>>();
let voice: Voice | null = null;
let prefs = musicPrefs();
let wanted = SONGS.home;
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

/** Where each song was left, so running the nation picks up after a battle. */
const place = new Map<string, number>();

/** A song takes 40 to 80 MB once decoded: keep only what is playing or wanted and, in a game, what its scenes need. */
function prune() {
  const keep = new Set([wanted.file, voice?.song.file, ...(all ? PLAY.map((x) => SONGS[x].file) : [])]);
  for (const f of buffers.keys()) if (!keep.has(f)) { buffers.delete(f); loads.delete(f); }
}

/** Fade out what is playing and remember the place. */
function leave() {
  if (!ctx || !voice) return;
  const old = voice, now = ctx.currentTime;
  const cur = [...old.passes].reverse().find((x) => x.began <= now);
  if (cur && wanted !== SONGS.home) place.set(old.song.file, Math.min(now - cur.began, old.song.length - 1));
  voice = null;
  clearTimeout(old.timer);
  old.gain.gain.cancelScheduledValues(now);
  old.gain.gain.setValueAtTime(old.gain.gain.value, now);
  old.gain.gain.linearRampToValueAtTime(0, now + XFADE);
  setTimeout(() => { for (const x of old.passes) try { x.src.stop(); } catch { /* done */ } old.gain.disconnect(); prune(); if (all) loadAllMusic(); }, (XFADE + 0.2) * 1000);
}

function start(song: Song, buffer: AudioBuffer) {
  if (!ctx || !master) return;
  const c = ctx, now = c.currentTime;
  leave();
  let from = place.get(song.file) ?? 0, at = now + 0.05;
  const v: Voice = { song, gain: c.createGain(), passes: [] };
  v.gain.gain.setValueAtTime(0, now);
  v.gain.gain.linearRampToValueAtTime(song.gain, now + (from > 0 ? XFADE : 0.4));
  v.gain.connect(master);
  voice = v;
  // Keep the song queued on the audio clock well ahead: background tabs and phones throttle timers to about
  // once a minute, so a timer that fires just before each seam would leave silence.
  const step = () => {
    if (voice !== v) return;
    while (at < c.currentTime + AHEAD) {
      const src = c.createBufferSource(), pass: Pass = { src, began: at - from };
      src.buffer = buffer;
      src.connect(v.gain);
      src.start(at, from);
      v.passes.push(pass);
      src.onended = () => { v.passes = v.passes.filter((x) => x !== pass); src.buffer = null; };
      at += song.length - from; from = 0;
    }
    v.timer = window.setTimeout(step, Math.max(1000, (at - c.currentTime - AHEAD / 2) * 1000));
  };
  step();
}

/** The scene the game is in now; music follows it (after a short settle, so brief flickers do not switch). */
let settle: number | undefined;
export function setScene(next: Scene) {
  if (next === 'home') { place.clear(); all = false; }   // whichever game is entered next opens with its song from the start
  wanted = SONGS[next];
  clearTimeout(settle);
  settle = window.setTimeout(() => { if (prefs.on && ctx) void play(wanted); }, voice ? 1200 : 0);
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

/** Load the song if needed and switch to it, unless another is wanted by then. */
async function play(song: Song) {
  if (voice?.song === song) return;
  const b = await load(song.file);
  if (!b || song !== wanted || !prefs.on || voice?.song === song) return;
  start(song, b);
}
async function begin() {
  ensure();
  // not awaited: until the browser allows sound the promise stays open; what is queued meanwhile starts when it does
  if (ctx && ctx.state !== 'running' && !document.hidden) void ctx.resume().catch(() => {});
  await play(wanted);
  if (all) loadAllMusic();
}
/** In a game: fetch the songs of its other scenes in the background, so changing scene is instant. */
let all = false;
export function loadAllMusic() {
  all = true;
  if (ctx && prefs.on) for (const sc of PLAY) void load(SONGS[sc].file);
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
(window as unknown as { __music: () => unknown }).__music = () => ({ song: voice?.song.file, wanted: wanted.file, state: ctx?.state, loaded: [...buffers.keys()], queue: voice?.passes.map((x) => +(x.began - (ctx?.currentTime ?? 0)).toFixed(1)) ?? [], on: prefs.on, vol: prefs.vol });
