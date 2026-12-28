# The home screen's pictures

Everything is drawn by code, ahead of time, so phones only show finished pictures.

- `valley.glsl`, `valley.js`: the valley (ray-marched land, trees, village, castle, river, clouds). `grass.js`: the meadow's edge in front.
- `arms.js`: three coats of arms, struck in relief and lit as enamel and metal. `things.glsl`, `things.js`: the crossed lances, the helm on its cushion and the victory banner. All six share one palette: the night blue of the castle's roofs, old gold, steel and parchment.
- `shots.cjs`: the cameras and the light, by day and in the evening, wide and tall.
- `bake.cjs`: `node bake.cjs valley-day 1 ../../public/assets/home` (also `valley-dusk`, `valley-day-tall`, `valley-dusk-tall`, `arms`, `things`). A scale below 1 gives a quick draft as PNG. Needs Edge or Chrome and a graphics card with Vulkan; about 20 seconds.
