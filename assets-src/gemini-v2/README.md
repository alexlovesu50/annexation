# Annexation 3D asset pack — v2.0

Complete set: 28 GLB assets. This release adds 23 assets to the original five-asset priority pack.

## Contents
- Ground units: `infantry`, `mech`, `tank`, `artillery`, `general`, `sam`, `aaa`
- Naval units: `destroyer`, `cruiser`, `battleship`, `carrier`, `submarine`, `transport`
- Air units: `fighter`, `bomber`
- Facilities: `pumpjack`, `mine`, `farm`, `airbase`, `radar`, `enrichment`, `bunker`
- Optional city/capital assets: `city_s`, `city_m`, `city_l`, `capital`
- Other optional assets: `satellite`, `missile`

## Technical conventions
- Format: binary glTF 2.0 (`.glb`)
- Units: metres; +Y up; +X forward
- Team-colour areas use the dedicated material `TeamColor`, base colour `#FF00FF`.
- Remaining surfaces use matte neutral grey, olive-grey, steel, and dark-metal materials. The farm barn uses muted terracotta, matching the brief's red barn cue.
- No real-world manufacturer marks, flags, insignia, logos, text, or numbers.
- Nominal dimensions were matched where specified; see `asset_manifest.json` for exported extents.

## Asset quality and provenance
These are procedural, semi-realistic low-poly first-pass meshes created for this project; they are not hand-sculpted production models or image-to-3D reconstructions. They are suitable for early in-game integration and silhouette/scale testing, with further art polish recommended before final commercial release.

The meshes were generated in-session with procedural geometry; no external asset library or image-to-3D service was used. Review the game's own distribution/platform terms before commercial release.

## Integration
Use each filename stem as the asset ID. The included manifest records model bounds, geometry counts, triangle counts, and material names after reopening each GLB for validation.
