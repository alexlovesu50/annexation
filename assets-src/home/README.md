# The home screen's pictures

The Earth from orbit at daybreak, drawn ahead of time by code. It shows at once, and stays where there is no WebGL; over it `src/client/home/globe.ts` draws the same globe live, turning. Where the camera, the sun or the look change here, change them there too.

- `earth.glsl`: the globe, from the game's own day and night pictures of the ground (`public/assets/earth`), with clouds, sea, city lights and the light of a low sun scattered in the air. `earth.js`: draws it tile by tile and develops it (glow, exposure, film curve).
- `shots.cjs`: the cameras, the sun and the weather, wide and tall.
- `clouds.js`, `ground.js`: flat maps for the live globe: the weather of `earth.glsl` over the whole Earth (`earth-clouds`, and half size for phones) and the ground by day and night at half size (`ground`).
- `horizon-wide`, `horizon-tall`: the edge of the night, behind the oath of office and a victory.
- `bake.cjs`: `node bake.cjs earth-wide 1 ../../public/assets/home` (also `earth-tall`). A scale below 1 gives a quick draft as PNG; `SET='{"wind":[1,2,3]}'` tries other clouds. Needs Edge or Chrome and a graphics card with Vulkan; under ten seconds.

The valley, castle and coats of arms that stood here first are in the history (commit c17a15b).
