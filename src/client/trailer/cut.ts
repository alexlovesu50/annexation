// The cut of the trailer: every part and its seconds. The picture follows it (Trailer.tsx), and so does the sound, which is one
// file made to it (assets-src/audio/trailer): change a time here, and make the sound anew.
export type Shot = 'promise' | 'fire' | 'winter' | 'speech' | 'dawn' | 'build' | 'rate' | 'culture' | 'science' | 'spy' | 'talk' | 'news' | 'war' | 'again' | 'strike' | 'heal' | 'ways' | 'end';
export const CUT: [Shot, number][] = [['promise', 2], ['fire', 3.3], ['winter', 3.7], ['speech', 4.4], ['dawn', 3.4], ['build', 5.6], ['rate', 4.4], ['culture', 4], ['science', 4], ['spy', 4.4], ['talk', 6.8],
  ['news', 3.2], ['war', 5.6], ['again', 3.2], ['strike', 3.8], ['heal', 5.4], ['ways', 4.8], ['end', 3]];
/** The sound was made when the first part was longer: so much of its beginning is left out. */
export const SKIP = 1.7;
/** When a part begins. */
export const begins = (id: Shot) => { let t = 0; for (const [x, s] of CUT) { if (x === id) break; t += s; } return t; };
/** In the part `talk`: when the treaty comes, and when each pen touches it. In `strike`: when the city is hit. */
export const SIGN = 3.2, PENS = [0.5, 1.6], HIT = 2.5;
/** Shorter sounds kept behind the music in the same file: [where, how long]. */
export const SHOTS_AT = { gun: [92, 2.6], gun2: [95, 2.6], blast: [98, 3.4], rifle: [102, 1] } as const;
