// Background music: the game's own songs, and nothing else. "Triumph of Civilization" is the game's theme: one version on the
// home screen and in the waiting room, the other at a victory. "Quietly, the World Unfolds" lies under the game itself, and
// "Ah ah ah" under its battles. Each scene may get a song of its own here; scenes that share one play it on without a break.
// It is tried as soon as the app opens. A browser that wants a tap first gets one on the opening title (Intro.tsx).
import { SEAM, reel, type Piece, type Reel } from './song';
export type Scene = 'home' | 'nation' | 'battle' | 'diplomacy' | 'ending' | 'defeat';
/** `length`: when the song starts over, in seconds (its last ring and a breath included). `gain`: brings songs to one loudness;
 *  those of the game itself play at half of that, so they lie under it, a battle a touch above the rest. */
interface Song { file: string; length: number; gain: number }
const TITLE: Song = { file: 'triumph-title', length: 125.6, gain: 0.73 }, WORLD: Song = { file: 'quietly-the-world-unfolds', length: 172.4, gain: 0.3 };
const CLASH: Song = { file: 'ah-ah-ah', length: 190.2, gain: 0.37 }, TRIUMPH: Song = { file: 'triumph-of-civilization', length: 122.6, gain: 0.74 };
const SONGS: Record<Scene, Song> = { home: TITLE, nation: WORLD, battle: CLASH, diplomacy: WORLD, ending: TRIUMPH, defeat: WORLD };
/** The scenes a game moves between: their songs are kept ready while it is played. */
const PLAY: Scene[] = ['nation', 'battle', 'diplomacy'];
/** Going from one song to another, in seconds. The old one takes `out` to recede: it dulls as if a door closed on it and rings
 *  on in the hall. `gap` after that began, the new one comes nearer over `come`: muffled first, then clear. */
interface Move { out: number; gap: number; come: number }
const FIRST: Move = { out: 0, gap: 0.05, come: 2.4 }, DAWN: Move = { out: 0, gap: 0.05, come: 6.5 }, HUSHED: Move = { out: 1.2, gap: 0, come: 0 };
function move(from: Song | undefined, to: Song): Move {
  if (!from) return to === SONGS.home ? DAWN : FIRST;   // the title rises slowly out of silence
  if (to === SONGS.battle) return { out: 2, gap: 0.7, come: 1.6 };        // drawn into it
  if (from === SONGS.battle) return { out: 5, gap: 2.2, come: 5 };        // the smoke clears slowly
  if (to === SONGS.ending) return { out: 2.6, gap: 1.7, come: 0.9 };      // a breath, then the triumph
  return { out: 4, gap: 1.8, come: 4 };
}
const FAR = 380, NEAR = 19000;   // Hz let through: behind the door, and in the room
const curve = (f: (x: number) => number) => Float32Array.from({ length: 65 }, (_, i) => f(i / 64));
const RISE = curve((x) => Math.sin((x * Math.PI) / 2)), SWELL = curve((x) => Math.sin((x * Math.PI) / 2) ** 2.2), FALL = curve((x) => Math.cos((x * Math.PI) / 2));   // equal power
const AHEAD = 22;        // seconds of music kept scheduled: two or three pieces of ten

const KEY = 'annex.music';
/** `land`: the sounds of the land (land.ts); left alone it goes with the music. */
interface Prefs { on: boolean; vol: number; land?: boolean }
export function musicPrefs(): Prefs {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? ''); if (typeof v.on === 'boolean' && typeof v.vol === 'number') return { on: v.on, vol: v.vol, land: typeof v.land === 'boolean' ? v.land : undefined }; } catch { /* first time */ }
  return { on: true, vol: 0.45 };
}

/** `rounds`: when the song began, each time over. */
interface Voice { song: Song; near: GainNode; door: BiquadFilterNode; far: GainNode; rounds: number[]; playing: Set<AudioBufferSourceNode>; end: number; more: () => void; timer?: number }
let ctx: AudioContext | null = null, master: GainNode | null = null, songs: GainNode | null = null, hall: ConvolverNode | null = null, quiet = false;
const level = () => (quiet ? 0 : prefs.vol);
const reels = new Map<string, Reel>(), loads = new Map<string, Promise<Reel | null>>();
let voice: Voice | null = null;
let prefs = musicPrefs();
let wanted = SONGS.home;
const listeners = new Set<() => void>();

function ensure() {
  if (ctx) return;
  ctx = new AudioContext();
  ctx.addEventListener('statechange', () => listeners.forEach((f) => f()));
  master = ctx.createGain();
  master.gain.value = level();
  master.connect(ctx.destination);
  songs = ctx.createGain();   // all music goes through here, so it can step back behind the sounds of the land
  songs.connect(master);
  // the hall a song rings on in as it is left behind: two and a half seconds of dying, darkening echo
  const n = Math.round(ctx.sampleRate * 2.6), echo = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = echo.getChannelData(ch); let soft = 0;
    for (let i = 0; i < n; i++) { const t = i / n; soft += (Math.random() * 2 - 1 - soft) * (0.5 - 0.42 * t); d[i] = soft * Math.min(1, i / 900) * (1 - t) ** 3.2; }
  }
  hall = ctx.createConvolver(); hall.buffer = echo; hall.connect(songs);
}
/** Opening the sound device holds everything up for a moment: done while nothing is going on, not under the first tap. */
export function readyMusic() { if (prefs.on || landOn()) ensure(); }
/** Load one song (once); null if it fails, so a later call tries again. */
function load(file: string): Promise<Reel | null> {
  let p = loads.get(file);
  if (!p) {
    p = fetch(`/assets/audio/${file}.m4a`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then((b) => { const r = reel(ctx!, b); reels.set(file, r); return r; })
      .catch(() => { loads.delete(file); return null; });
    loads.set(file, p);
  }
  return p;
}

/** Where each song was left, so running the nation picks up after a battle. */
const place = new Map<string, number>();

/** Keep only what is playing or wanted and, in a game, what its scenes need. */
function prune() {
  const keep = new Set([wanted.file, voice?.song.file, ...(all ? PLAY.map((x) => SONGS[x].file) : [])]);
  for (const f of reels.keys()) if (!keep.has(f)) { reels.delete(f); loads.delete(f); }
}

/** Let what is playing recede, and remember the place. */
function leave(m: Move) {
  if (!ctx || !voice) return;
  const old = voice, now = ctx.currentTime;
  const cur = [...old.rounds].reverse().find((x) => x <= now);
  if (cur !== undefined && wanted !== SONGS.home) place.set(old.song.file, Math.min(now - cur, old.song.length - 1));
  voice = null;
  clearTimeout(old.timer);
  const f = old.door.frequency, open = Math.max(FAR, Math.min(NEAR, f.value));
  f.cancelScheduledValues(now);
  f.setValueAtTime(open, now);
  f.exponentialRampToValueAtTime(FAR, now + m.out);
  old.far.gain.setValueCurveAtTime(FALL, now, m.out);
  if (hall) {
    const send = ctx.createGain();   // most echo in the middle of the way out
    send.gain.setValueAtTime(0, now);
    send.gain.linearRampToValueAtTime(0.5, now + m.out * 0.4);
    send.gain.linearRampToValueAtTime(0, now + m.out);
    old.near.connect(send).connect(hall);
  }
  setTimeout(() => { for (const x of old.playing) try { x.stop(); } catch { /* done */ } old.near.disconnect(); old.door.disconnect(); old.far.disconnect(); prune(); if (all) loadAllMusic(); }, (m.out + 0.3) * 1000);
}

function start(song: Song, tape: Reel, first: Piece, from: number) {
  if (!ctx || !songs) return;
  const c = ctx, now = c.currentTime;
  const m = move(voice?.song, song);
  leave(m);
  const at = now + m.gap;
  const v: Voice = { song, near: c.createGain(), door: c.createBiquadFilter(), far: c.createGain(), rounds: [at - from], playing: new Set(), end: at, more: () => {} };
  v.near.gain.setValueAtTime(0, now);
  v.near.gain.setValueCurveAtTime((m === DAWN ? SWELL : RISE).map((x) => x * song.gain), at, m.come);
  v.door.type = 'lowpass'; v.door.Q.value = 0.4;
  v.door.frequency.setValueAtTime(FAR * 1.6, now);
  v.door.frequency.setValueAtTime(FAR * 1.6, at);
  v.door.frequency.exponentialRampToValueAtTime(NEAR, at + m.come);
  v.near.connect(v.door).connect(v.far).connect(songs);
  voice = v;
  // The song goes on piece by piece, each laid over the last breath of the one before. A few are always queued on the audio
  // clock, so a busy moment leaves no hole.
  const lay = (p: Piece, t: number) => {
    const src = c.createBufferSource(), edge = c.createGain(), when = Math.max(v.end, c.currentTime), late = when - v.end, end = when + p.to - t - late;
    v.end = end;
    if (end - when < SEAM * 2) return;
    src.buffer = p.buffer; src.connect(edge).connect(v.near);
    edge.gain.setValueAtTime(0, when); edge.gain.linearRampToValueAtTime(1, when + SEAM);
    edge.gain.setValueAtTime(1, end); edge.gain.linearRampToValueAtTime(0, end + SEAM);
    const at = p.lead + t + late - p.from, wait = Math.max(0, -at);   // the very first piece may begin a few milliseconds in
    src.start(when + wait, at + wait, end - when + SEAM - wait);
    v.playing.add(src);
    src.onended = () => { v.playing.delete(src); edge.disconnect(); src.buffer = null; };
  };
  lay(first, from);
  let busy = false;
  v.more = () => {
    if (busy || voice !== v) return;
    clearTimeout(v.timer);
    if (v.end > c.currentTime + AHEAD - 10) { v.timer = window.setTimeout(v.more, 3000); return; }
    busy = true;
    let t = v.end - v.rounds.at(-1)!;
    if (t > last - 0.05) { v.rounds = [...v.rounds.slice(-1), v.rounds.at(-1)! + song.length]; v.end = v.rounds.at(-1)!; t = 0; }   // over again
    tape.piece(t + 0.001).then((p) => { last = p.last; if (voice === v) lay(p, t); return 50; }, () => 3000).then((rest) => { busy = false; if (voice === v) v.timer = window.setTimeout(v.more, rest); });
  };
  let last = first.last;
  v.more();
}

/** The scene the game is in now; music follows it (after a short settle, so brief flickers do not switch). */
let settle: number | undefined;
export function setScene(next: Scene) {
  if (next === 'home') { place.clear(); all = false; }   // whichever game is entered next opens with its song from the start
  wanted = SONGS[next];
  clearTimeout(settle);
  settle = window.setTimeout(() => { if (prefs.on && ctx) void play(wanted); }, voice ? 600 : 0);
}

export function setMusic(p: Partial<Prefs>) {
  prefs = { ...prefs, ...p };
  localStorage.setItem(KEY, JSON.stringify(prefs));
  if (master && ctx) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.1);
  if (!prefs.on) leave(HUSHED); else void begin();
  listeners.forEach((f) => f());
}
/** Silence while the player speaks into the microphone; the choice in the settings is left alone. */
export function hush(on: boolean) { quiet = on; if (master && ctx) master.gain.setTargetAtTime(level(), ctx.currentTime, on ? 0.15 : 0.6); }
export const onMusic = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

/** For the sounds of the land: the running sound engine and where to send them; null before the first tap. */
export const sound = () => (ctx && master && ctx.state === 'running' ? { ctx, out: master } : null);
export const landOn = () => prefs.land ?? prefs.on;
/** The land is heard while the nation is run, not under a battle or an ending. */
export const atPeace = () => wanted === SONGS.nation;
let back = 0;
/** The song steps back, to half at `k` = 1, and comes forward again. */
export function stepBack(k: number) {
  if (!ctx || !songs || (Math.abs(k - back) < 0.01 && (k === 0) === (back === 0))) return;
  songs.gain.setTargetAtTime(1 - 0.5 * k, ctx.currentTime, k > back ? 0.5 : 0.9);
  back = k;
}

/** On the way out of a game, which loads the page anew: the music recedes first. Resolves when it has. */
export function farewell(): Promise<void> {
  if (ctx?.state !== 'running') return Promise.resolve();
  if (master) master.gain.setTargetAtTime(0, ctx.currentTime + 0.35, 0.16);   // the sounds of the land with it
  if (!voice) return Promise.resolve();
  leave({ out: 0.9, gap: 0, come: 0 });
  return new Promise((done) => setTimeout(done, 850));
}
/** A picture that brings its own sound (the trailer): while it runs the songs are silent. `at`: the second it is at, told again
 *  and again while it runs; the sound goes there when the two have drifted apart. `once`: a stretch of the file by itself. */
let reeling = false;
export interface Soundtrack { at: (t: number) => void; once: (from: number, secs: number, gain: number, side?: number) => void; stop: () => void }
export function soundtrack(file: string, length: number): Soundtrack {
  let tape: AudioBuffer | null = null, room: GainNode | null = null, part: { src: AudioBufferSourceNode; gain: GainNode; zero: number } | null = null, over = false;
  reeling = true; leave(HUSHED);
  if (prefs.on) {
    ensure(); if (ctx!.state !== 'running' && !document.hidden) void ctx!.resume().catch(() => {});
    room = ctx!.createGain(); room.gain.value = TITLE.gain; room.connect(master!);
    void fetch(`/assets/audio/${file}.m4a`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then((b) => ctx!.decodeAudioData(b)).then((b) => { if (!over) tape = b; }).catch(() => { /* it goes on without a sound */ });
  }
  const cut = (secs: number) => { if (!part || !ctx) return; const { src, gain } = part, now = ctx.currentTime; part = null; gain.gain.cancelScheduledValues(now); gain.gain.setValueAtTime(1, now); gain.gain.linearRampToValueAtTime(0, now + secs); src.stop(now + secs + 0.02); src.onended = () => gain.disconnect(); };
  return {
    at(t) {
      if (!tape || !room || !ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      if (part && Math.abs(now - part.zero - t) < 0.3) return;
      cut(0.14);
      if (t > length - 0.5) return;
      const src = ctx.createBufferSource(), gain = ctx.createGain();
      src.buffer = tape; src.connect(gain).connect(room); gain.gain.setValueAtTime(0, now); gain.gain.linearRampToValueAtTime(1, now + (t < 0.5 ? 0.02 : 0.14));
      src.start(now, t, length - t); part = { src, gain, zero: now - t };
    },
    once(from, secs, loud, side = 0) {
      if (!tape || !room || !ctx || ctx.state !== 'running') return;
      const src = ctx.createBufferSource(), gain = ctx.createGain(), pan = ctx.createStereoPanner();
      src.buffer = tape; src.playbackRate.value = 0.92 + Math.random() * 0.16; gain.gain.value = loud; pan.pan.value = side;
      src.connect(gain).connect(pan).connect(room); src.start(0, from, secs); src.onended = () => pan.disconnect();
    },
    stop() { if (over) return; over = true; cut(0.9); const r = room; setTimeout(() => r?.disconnect(), 1500); tape = null; reeling = false; if (prefs.on && ctx) void play(wanted); },
  };
}
/** Load the song if needed and switch to it, unless another is wanted by then. */
async function play(song: Song) {
  if (voice?.song === song || reeling) return;
  const tape = await load(song.file), from = place.get(song.file) ?? 0, first = await tape?.piece(from).catch(() => null);
  if (!tape || !first || song !== wanted || reeling || !prefs.on || voice?.song === song) return;
  start(song, tape, first, Math.min(from, first.to - 0.1));
}
async function begin() {
  ensure();
  // not awaited: until the browser allows sound the promise stays open; what is queued meanwhile starts when it does
  if (ctx && ctx.state !== 'running' && !document.hidden) void ctx.resume().catch(() => {});
  if (prefs.on) await play(wanted);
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
  const wake = () => { if (!document.hidden) voice?.more(); if (!document.hidden && (prefs.on ? !voice || ctx?.state !== 'running' : landOn() && ctx?.state !== 'running')) void begin(); };
  for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(e, wake, { capture: true, passive: true });
  // Whoever leaves the game (Home, Back, another app or tab, a locked screen) leaves the music too: it stops at once and
  // goes on from the same bar when they come back. The audio clock stands still meanwhile, so nothing queued is lost.
  const still = () => { if (ctx) void ctx.suspend().catch(() => {}); };
  const back = () => {
    if (!ctx || document.hidden) return;
    if (master && ctx.state !== 'running') { master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setValueAtTime(0, ctx.currentTime); master.gain.setTargetAtTime(level(), ctx.currentTime + 0.05, 0.5); }   // and comes back gently
    wake();
  };
  document.addEventListener('visibilitychange', () => (document.hidden ? still() : back()));
  window.addEventListener('pagehide', still);
  window.addEventListener('pageshow', back);
  document.addEventListener('freeze', still);
}
/** The app opens: play at once where the browser allows it (installed, often visited, or back from a game). Where it does
 *  not, the song lies ready and rises out of silence with the first tap. */
export function openMusic() { if (prefs.on) void begin().catch(() => { /* no sound on this device */ }); }
/** The song is ready to be heard and only a tap is missing. */
export const awaitsTap = () => prefs.on && !!ctx && ctx.state !== 'running';
/** For checking from the console: what is playing and queued. */
(window as unknown as { __music: () => unknown }).__music = () => ({ song: voice?.song.file, wanted: wanted.file, state: ctx?.state, loaded: [...reels.keys()], at: voice && +((ctx?.currentTime ?? 0) - ([...voice.rounds].reverse().find((x) => x <= ctx!.currentTime) ?? 0)).toFixed(1), ahead: voice && +(voice.end - ctx!.currentTime).toFixed(1), pieces: voice?.playing.size ?? 0, on: prefs.on, vol: prefs.vol });
