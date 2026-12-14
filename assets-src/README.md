# Source assets (not shipped)

- `tripo/` — image-to-3D models made with Tripo (untextured, ~9–10k triangles each), with readable names.
  In the game: infantry, mech, tank, artillery, sam, aaa, fighter, bomber, destroyer, cruiser, submarine, carrier
  (`public/assets/units/<id>/lod0.glb`; the manifest sets their facing (`yaw`), owner-colour paint and base trimming (`cutBelow`)),
  and as structures (`public/assets/structures/<id>/model.glb`): the satellite, radar stations (`radar.glb`, rigged — baked to a static mesh on load)
  `mrbm_launcher.glb`, shown where nuclear missiles are deployed, and `renewables.glb` (wind + solar farm by the capitals of
  nations with Renewable Energy; its four rotors are cut out on load and turn). `general.glb`, `battleship.glb` and `transport.glb` (a supply ship) are units.
  Not used yet: `helicopter.glb` (no helicopter unit) and `mlrs.glb` (a box rocket launcher, the earlier SAM).
- `gemini-v2/` — the original "Annexation 3D asset pack v2.0" (28 procedural low-poly GLB models, manifest, readme) as received.
  Still in the game: general, battleship and transport.
  Not used: the facility models (the procedural ones are animated and read better on the globe), cities, capital, missile,
  and the unit models replaced by the Tripo ones above.

The original procedural models stay in `src/client/globe/models.ts` and `facilities.ts`. They are used whenever a model file is missing,
or when a player picks "Classic models" on the map.
