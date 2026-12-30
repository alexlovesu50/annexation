# Sounds of the land

Heard when the map is zoomed in (`src/client/land.ts`). All of it is worked out by code; there is no recording in it.

- `sea.cjs`: waves toppling over along a shore, ships' horns and gulls.
- `nature.cjs`: wind in leaves, wind over bare land, and fourteen bird calls.
- `insects.cjs`: crickets and grasshoppers.
- `town.cjs`: a crowd talking in no language, and steps, cups, crates, wings, a bell and a cart.
- `kit.cjs`: filters, echoes and levels that go round without a seam.
- `make.cjs <name> <folder>`: writes a WAV; for ships, birds and street also where each sound lies (the lists in `land.ts`).
- Then `../score/encode-in-browser.js`, `enc(name, 96000)` (128000 for the surf, whose splashes need it), to `public/assets/audio/land/<name>.m4a`.

A recording can take the place of any loop: half a second of its end before it, half a second of its beginning after it, and its length in `land.ts`.
