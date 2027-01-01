# Asset credits

Source, author, licence and URL for every third-party asset.

- `earth/color.jpg` — NASA Visible Earth, "Blue Marble: Land Surface, Ocean Color and Sea Ice" — public domain. https://commons.wikimedia.org/wiki/File:Whole_world_-_land_and_oceans_12000.jpg (file: 3840px-Whole_world_-_land_and_oceans_12000.jpg)
- `earth/night.jpg` — NASA Earth Observatory / NOAA NGDC, "The Earth at Night" — public domain. https://commons.wikimedia.org/wiki/File:The_earth_at_night.jpg (file: 3840px-The_earth_at_night.jpg)
- `src/shared/terrain-profiles.json` (per-territory elevation, ruggedness and coast) — derived from "World elevation map" by Avsa (from NASA Blue Marble topography and GEBCO bathymetry), CC BY-SA 4.0. https://commons.wikimedia.org/wiki/File:World_elevation_map.png — changes: resampled into 8×8 grids per territory; this derived file is shared under CC BY-SA 4.0. Land-cover shares are derived from the public-domain NASA Blue Marble image above.
- `earth/relief.jpg`, `earth/hills.png` (how the ground leans and rises, for the globe and the flat map seen from near by) — derived from the same "World elevation map" by Avsa, CC BY-SA 4.0 — changes: resampled, turned into slopes and heights over the surrounding plain, levelled where towns stand (`scripts/build-relief.ts`); these derived files are shared under CC BY-SA 4.0.
- `units/*/lod0.glb`, `structures/{satellite,mrbm_launcher}/model.glb` — "Annexation 3D asset pack v2.0", procedural low-poly meshes made for this project with Google Gemini (no third-party asset library or image-to-3D service). The full original pack (28 models, incl. unused buildings, cities, capital and missile) is kept in `assets-src/gemini-v2/`.
- `units/{infantry,mech,tank,artillery,sam,aaa,fighter,bomber,destroyer,cruiser,submarine,carrier}/lod0.glb`, `structures/satellite/model.glb` — image-to-3D models generated with Tripo for this project (originals in `assets-src/tripo/`).
- `assets-src/audio/archons-pen.m4a` (theme source, not played) — "The Archon's Pen", original music made for this project by the developer with Google Gemini. The eleven pieces composed on it and beside it, played until version 7.31.2, are in the history (commit a4ad854); their scores are in `assets-src/audio/score`.
- `home/{earth-wide,earth-tall,horizon-wide,horizon-tall,earth-clouds,earth-clouds-small,ground-small,night-small}.webp` — the Earth at daybreak on the home screen and at the ceremonies, with its clouds: made for this game by Claude (Anthropic) in code, from the Earth pictures listed here. Source: `assets-src/home`.
- `audio/quietly-the-world-unfolds.m4a` — the main music in the game, "Quietly, the World Unfolds", made for this project by the developer (29 December 2026).
- `audio/ah-ah-ah.m4a` — the battle music, "Ah ah ah", made for this project by the developer (29 December 2026).
- `audio/triumph-of-civilization.m4a` — the victory music, "Triumph of Civilization", made for this project by the developer (29 December 2026).
- `audio/triumph-title.m4a` — the main title, "Triumph of Civilization" (version 1), made for this project by the developer (29 December 2026).
- `audio/trailer.m4a` — the sound of the trailer: parts of "Triumph of Civilization" (version 1) and "Ah ah ah", with explosions, applause, hammering and the like made by code, without recordings (`assets-src/audio/trailer`).
- `audio/land/*.m4a` — the sounds heard close to the map (waves, ships' horns, gulls, leaves, crickets, wind, a crowd, birds, street sounds), made for this project by code, without recordings (`assets-src/audio/land`).
