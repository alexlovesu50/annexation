# Source assets (not shipped)

- `gemini-v2/` — the original "Annexation 3D asset pack v2.0" (28 GLB models, manifest, readme) as received.
  In the game: all 15 units (`public/assets/units/<id>/lod0.glb`) and the satellite (`public/assets/structures/satellite/model.glb`).
  Not used yet: the facility models (pumpjack, mine, farm, airbase, radar, enrichment, bunker — the procedural ones are animated and read better on the globe), cities, capital and missile.

The original procedural models stay in `src/client/globe/models.ts` and `facilities.ts`. They are used whenever a model file is missing,
or when a player picks "Classic models" on the map.
