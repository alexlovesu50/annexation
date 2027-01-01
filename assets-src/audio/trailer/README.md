# Sound of the trailer

One file made to the cut of the trailer (`src/client/trailer/cut.ts`): the game's own songs, "Triumph of Civilization" and
"Ah ah ah", laid to the parts of it, and explosions, a siren, wind, applause, hammers, a saw, a pen, torn paper and rockets, all
worked out by code. Behind the music lie the single shots for the fight (`SHOTS_AT`).

1. In a browser: `decodeAudioData` of both songs at 44100 Hz, saved as 32-bit floats, left and right by turns: `<folder>/triumph-title.f32`, `<folder>/ah-ah-ah.f32`.
2. `npx tsx assets-src/audio/trailer/make.mts <folder>` writes `trailer.wav` and prints the level of every second.
3. `../score/encode-in-browser.js`, `enc('trailer', 128000)`, to `public/assets/audio/trailer.m4a`.
