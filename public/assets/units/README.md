# Unit models

Drop GLB files here to replace the procedural models. See `docs/design/asset-spec.md`.

```
units/
  manifest.json
  tank/lod0.glb
  tank/lod1.glb      (optional, lower detail)
  tank/lod2.glb      (optional, lowest detail)
```

`manifest.json` lists which unit types have models:

```json
{
  "tank": { "lods": ["lod0.glb", "lod1.glb", "lod2.glb"], "yaw": 0, "size": 1 }
}
```

- `lods`: files from most to least detailed. The globe switches between them by camera distance.
- `yaw`: degrees to rotate the model so its front faces +X (if it was exported facing another way).
- `size`: length relative to the procedural model (1 = the same).
- Materials named `TeamColor` are recoloured with the owner's colour.
- Unit ids: infantry, mech, tank, artillery, general, sam, aaa, fighter, bomber, destroyer, cruiser, battleship, carrier, submarine, transport.
- Record source, author and licence in `public/assets/CREDITS.md`.

Without `manifest.json` the game keeps its procedural models.
