# Asset credits

Source, author, licence and URL for every third-party asset.

- `earth/color.jpg` — NASA Visible Earth, "Blue Marble: Land Surface, Ocean Color and Sea Ice" — public domain. https://commons.wikimedia.org/wiki/File:Whole_world_-_land_and_oceans_12000.jpg (file: 3840px-Whole_world_-_land_and_oceans_12000.jpg)
- `earth/night.jpg` — NASA Earth Observatory / NOAA NGDC, "The Earth at Night" — public domain. https://commons.wikimedia.org/wiki/File:The_earth_at_night.jpg (file: 3840px-The_earth_at_night.jpg)
- `src/shared/terrain-profiles.json` (per-territory elevation, ruggedness and coast) — derived from "World elevation map" by Avsa (from NASA Blue Marble topography and GEBCO bathymetry), CC BY-SA 4.0. https://commons.wikimedia.org/wiki/File:World_elevation_map.png — changes: resampled into 8×8 grids per territory; this derived file is shared under CC BY-SA 4.0. Land-cover shares are derived from the public-domain NASA Blue Marble image above.
- `units/*/lod0.glb`, `structures/{satellite,radar,mrbm_launcher,renewables}/model.glb` — "Annexation 3D asset pack v2.0", procedural low-poly meshes made for this project with Google Gemini (no third-party asset library or image-to-3D service). The full original pack (28 models, incl. unused buildings, cities, capital and missile) is kept in `assets-src/gemini-v2/`.
- `units/{infantry,mech,tank,artillery,sam,aaa,fighter,bomber,destroyer,cruiser,submarine,carrier}/lod0.glb`, `structures/satellite/model.glb` — image-to-3D models generated with Tripo for this project (originals in `assets-src/tripo/`).
- `assets-src/audio/archons-pen.m4a` (former background music, no longer played) — "The Archon's Pen", original music made for this project by the developer with Google Gemini (four themes: nation, battle, diplomacy, ending). The audio track of the shared file, remuxed without re-encoding (AAC 96 kbps).
- `audio/{nation,battle,diplomacy,ending}.m4a` — background music, excerpts of recordings from Wikimedia Commons, trimmed, loudness-matched and re-encoded to AAC 128 kbps:
  - nation: Dvořák, Symphony No. 9 "From the New World", IV. Allegro con fuoco (opening and coda) — Musopen, public domain. https://commons.wikimedia.org/wiki/File:Antonin_Dvorak_-_symphony_no._9_in_e_minor_%27from_the_new_world%27,_op._95_-_iv._allegro_con_fuoco.ogg
  - battle: Holst, The Planets, Op. 32, I. Mars, the Bringer of War — performed by the Skidmore College Orchestra, Musopen; licence: attribution. https://commons.wikimedia.org/wiki/File:Gustav_Holst_-_the_planets,_op._32_-_i._mars,_the_bringer_of_war.ogg
  - diplomacy: Dvořák, Symphony No. 9, II. Largo — Musopen, public domain. https://commons.wikimedia.org/wiki/File:Antonin_Dvorak_-_symphony_no._9_in_e_minor_%27from_the_new_world%27,_op._95_-_ii._largo.ogg
  - ending: Beethoven, Symphony No. 5 in C minor, Op. 67, IV. Allegro — Musopen, public domain. https://commons.wikimedia.org/wiki/File:Ludwig_van_Beethoven_-_symphony_no._5_in_c_minor,_op._67_-_iv._allegro.ogg
