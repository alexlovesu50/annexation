# Source assets (not shipped)

- `tripo/` — image-to-3D models made with Tripo (untextured, ~9–10k triangles each), with readable names.
  In the game: infantry, mech, tank, artillery, fighter, bomber, destroyer, submarine, carrier
  (`public/assets/units/<id>/lod0.glb`; the manifest sets their facing (`yaw`) and owner-colour paint).
  Not used yet: `helicopter.glb` (the game has no helicopter unit).
- `gemini-v2/` — the original "Annexation 3D asset pack v2.0" (28 procedural low-poly GLB models, manifest, readme) as received.
  Still in the game: sam, aaa, general, cruiser, battleship, transport and the satellite.
  Not used: the facility models (the procedural ones are animated and read better on the globe), cities, capital, missile,
  and the unit models replaced by the Tripo ones above.

The original procedural models stay in `src/client/globe/models.ts` and `facilities.ts`. They are used whenever a model file is missing,
or when a player picks "Classic models" on the map.
