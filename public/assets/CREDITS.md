# Asset credits

Source, author, licence and URL for every third-party asset.

- `earth/color.jpg` — NASA Visible Earth, "Blue Marble: Land Surface, Ocean Color and Sea Ice" — public domain. https://commons.wikimedia.org/wiki/File:Whole_world_-_land_and_oceans_12000.jpg (file: 3840px-Whole_world_-_land_and_oceans_12000.jpg)
- `earth/night.jpg` — NASA Earth Observatory / NOAA NGDC, "The Earth at Night" — public domain. https://commons.wikimedia.org/wiki/File:The_earth_at_night.jpg (file: 3840px-The_earth_at_night.jpg)
- `src/shared/terrain-profiles.json` (per-territory elevation, ruggedness and coast) — derived from "World elevation map" by Avsa (from NASA Blue Marble topography and GEBCO bathymetry), CC BY-SA 4.0. https://commons.wikimedia.org/wiki/File:World_elevation_map.png — changes: resampled into 8×8 grids per territory; this derived file is shared under CC BY-SA 4.0. Land-cover shares are derived from the public-domain NASA Blue Marble image above.
- `units/*/lod0.glb`, `structures/{satellite,mrbm_launcher}/model.glb` — "Annexation 3D asset pack v2.0", procedural low-poly meshes made for this project with Google Gemini (no third-party asset library or image-to-3D service). The full original pack (28 models, incl. unused buildings, cities, capital and missile) is kept in `assets-src/gemini-v2/`.
- `units/{infantry,mech,tank,artillery,sam,aaa,fighter,bomber,destroyer,cruiser,submarine,carrier}/lod0.glb`, `structures/satellite/model.glb` — image-to-3D models generated with Tripo for this project (originals in `assets-src/tripo/`).
- `assets-src/audio/archons-pen.m4a` (theme source, not played) — "The Archon's Pen", original music made for this project by the developer with Google Gemini.
- `audio/{still-harbour,first-light,lamplight}.m4a` — background music: three quiet pieces composed for this game by Claude (Anthropic) on original themes. Score: `assets-src/audio/score/scores3.cjs`; same player, instruments (CC0 1.0) and encoding as the ones below.
- `audio/{open-country,iron-tide,long-table,elegy}.m4a` — background music: four orchestral pieces composed for this game by Claude (Anthropic) on original themes. Score: `assets-src/audio/score/scores2.cjs`; same player, instruments (CC0 1.0) and encoding as the four below.
- `audio/archon-{nation,battle,diplomacy,ending}.m4a` — background music: four orchestral pieces composed for this game by Claude (Anthropic) on the themes of "The Archon's Pen" (its four-note call, its song over Cm–Gm–F–B♭ and its battle figure). Score and player: `assets-src/audio/score`. Instruments: Versilian Studios Chamber Orchestra 2, Community Edition (CC0 1.0), https://github.com/sgossner/VSCO-2-CE. AAC 128 kbps.
- `home/earth-{wide,tall}.webp` — the Earth at daybreak on the home screen: made for this game by Claude (Anthropic) in code, from the Earth pictures listed here. Source: `assets-src/home`.
- `audio/living-realm-2.m4a` — the main music in the game, "The Living Realm" (second version), made for this project by the developer with Suno (29 December 2026).
- `audio/new-dawn.m4a` — the main title, "A New Dawn of Civilization", made for this project by the developer with Suno (28 December 2026).
