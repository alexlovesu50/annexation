# Sounds of the land

Heard when the map is zoomed in (`src/client/land.ts`). All of it is worked out by code; there is no recording in it.

- `nature.cjs`: waves on shingle, wind in leaves, wind over bare land, and fourteen bird calls.
- `town.cjs`: a crowd talking in no language, and steps, cups, crates, wings, a bell and a cart.
- `kit.cjs`: filters, echoes and levels that go round without a seam.
- `make.cjs <name> <folder>`: writes a WAV; for birds and street also where each sound lies (the lists in `land.ts`).
- Then `../score/encode-in-browser.js`, `enc(name, 96000)`, to `public/assets/audio/land/<name>.m4a`.

A recording can take the place of any loop: half a second of its end before it, half a second of its beginning after it, and its length in `land.ts`.
