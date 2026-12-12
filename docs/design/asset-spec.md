# Annexation — Asset Spec (models, textures, earth data)

> Follow this spec when sourcing, buying or commissioning assets. Models that don't meet it go through cleanup in Blender before use.

---

## 1. Common rules

| Item | Rule |
|---|---|
| Format | **`.glb` (glTF 2.0 binary)**. FBX/OBJ only as source; convert to GLB in Blender |
| Units / scale | **1 unit = 1 m**, real-world size (tank ≈ 9–10 m long) |
| Axes | +Y up, **front = +X** (matches the current procedural models; the conversion script rotates if needed) |
| Origin (pivot) | Center of the ground contact (bottom) of the model. Aircraft: center of mass |
| Materials | PBR metallic-roughness (BaseColor, Normal, ORM). sRGB only for BaseColor |
| Owner colour | Mark the parts that should take the owner's colour with the material name **`TeamColor`**, or supply an RGB mask texture (R channel = colour area) |
| Textures | LOD0 2048², LOD1 1024², LOD2 512². Saved as KTX2 (Basis) at the end |
| Compression | Run through `gltf-transform` with meshopt (or Draco) + KTX2 (script runs automatically) |
| Licence | CC0 / CC-BY / paid royalty-free with **web game use allowed**. Record it in `public/assets/CREDITS.md` |
| Names | Avoid real manufacturer names and logos. Generic designs (e.g. a modern main battle tank) are recommended |

## 2. Levels of detail (LOD) and poly budget

| LOD | Used in | Triangles (land / ship / aircraft) |
|---|---|---|
| LOD0 | Battle close-up | 30–60k / 60–120k / 20–40k |
| LOD1 | Battle wide shot, globe max zoom | 8–15k / 15–30k / 5–10k |
| LOD2 | Globe default zoom | 1.5–3k / 3–6k / 1–2k |

If only LOD0 is available, LOD1/2 can be generated automatically (gltf-transform simplify), but hand-made versions look better.

## 3. Node naming (for animation and effects)

The code finds and moves these nodes by name. Leave out the ones that don't apply.

| Node | Meaning |
|---|---|
| `Turret` | Turret yaw (rotates about Y) |
| `Barrel` | Gun elevation (rotates about Z), child of Turret |
| `Muzzle` (empty) | Muzzle flash / shell spawn point (several allowed: `Muzzle.001`…) |
| `Wheel_*`, `Track_L`, `Track_R` | Wheel spin / track UV scroll |
| `Rotor`, `Prop_*` | Propeller / rotor spin |
| `Exhaust` (empty) | Exhaust smoke / afterburner spawn point |
| `Wake` (empty) | Ship wake spawn point (stern) |
| `Radar_Spin` | Radar dish spin (radar site, ships) |

Optional: `*_damaged` meshes (shown when damaged), skeletal animation for infantry (idle, walk, run, prone, fire, death).

## 4. Required list

### 4.1 Land
| ID | Unit | Notes |
|---|---|---|
| `infantry` | Infantry squad | 4–6 figures, rigged (animations above), helmets/rifles/anti-tank launchers |
| `mech` | Mechanized infantry (wheeled APC) | 8 wheels, autocannon turret |
| `tank` | Main battle tank | Turret/Barrel/tracks required, reactive armour detail |
| `artillery` | Self-propelled howitzer or towed gun | Barrel elevation |
| `general` | Command vehicle + flag | Antenna, flag (cloth shader or rig) |
| `sam` | SAM launcher (+ radar vehicle) | Launcher tubes `Turret` yaw, Radar_Spin |
| `aaa` | Self-propelled AA gun | Twin barrels, Radar_Spin |

### 4.2 Sea
| ID | Unit | Notes |
|---|---|---|
| `cruiser` | Cruiser | VLS hatches, 1–2 guns |
| `destroyer` | Destroyer | |
| `battleship` | Battleship | 3 turrets, Barrel ×3 |
| `carrier` | Aircraft carrier | Flight deck, island, room to place aircraft |
| `submarine` | Submarine | Surfaced / periscope depth (submerged = transparency effect) |
| `transport` | Landing ship / transport | Bow ramp |

### 4.3 Air
| ID | Unit | Notes |
|---|---|---|
| `fighter` | Multirole fighter | Gear up, Exhaust ×1–2, missile mounts |
| `bomber` | Strategic bomber | 4 engines, bomb bay doors (optional) |

### 4.4 Structures / scenery
| ID | Notes |
|---|---|
| `city_s/m/l` | City block clusters by size (for globe and battlefield). Building instances recommended |
| `airbase` | Runway, hangars, control tower |
| `radar_site` | Large radar dome / rotating antenna (`Radar_Spin`) |
| `bunker` | Concrete bunker |
| `tree_*` | 3–5 kinds of trees by climate (for instancing, LOD2 = billboard) |
| `bridge` | Generic bridge (placed at river chokepoints) |

## 5. Where to get them

| Use | Source | Note |
|---|---|---|
| Units (free) | Sketchfab — filter for Downloadable + Creative Commons | Check each model's licence. CC-BY needs credit |
| Units (high quality) | Fab, CGTrader, TurboSquid | Royalty-free. Check that "game / real-time use" is allowed |
| Drafts / prototypes | Meshy, Tripo (AI-generated 3D) | Fast drafts; may need retopology and texture cleanup |
| Trees and props | Quaternius, Kenney (stylized), Poly Haven models | CC0 |
| Terrain textures | Poly Haven, ambientCG | CC0, 2K–4K PBR |
| Sky lighting (HDRI) | Poly Haven | CC0. Separate sets for day / dusk / overcast |

## 6. Earth data (globe and battlefields)

| Data | Source | Processing |
|---|---|---|
| Surface colour | NASA Blue Marble Next Generation (monthly, 21600×10800) | Downsample to 8K/16K, split into globe tiles (zoom-level LOD) |
| Night lights | NASA Black Marble | Emissive texture on the night side |
| Elevation / sea depth | ETOPO 2022 (30″) or GEBCO | Globe normal map + per-territory 256×256 height raster (for battlefields) |
| Land cover | ESA WorldCover (10 m) → downsample, or MODIS MCD12Q1 | Per-territory land-cover raster (forest/urban/farmland/desert/wetland/snow) |
| Rivers / lakes / cities | Natural Earth 10m | River-crossing penalty, bridges, urban blocks |
| Clouds | NASA cloud textures | Cloud layer (replaces the current procedurally generated clouds) |

Preprocessing scripts (to add): `scripts/build-earth.ts` (globe tiles), `scripts/build-battlefields.ts` (per-territory rasters → `public/battlefields/<tileId>.bin`). Raw data is kept out of the repository (`.data/`); only the outputs are included.

## 7. Folder layout

```
public/assets/
  units/<id>/lod0.glb, lod1.glb, lod2.glb
  structures/<id>/…
  terrain/<material>/{albedo,normal,orm}.ktx2
  hdri/<name>.hdr
  earth/tiles/{z}/{x}/{y}.ktx2, night.ktx2, normal.ktx2, clouds.ktx2
  CREDITS.md      ← source, author, licence, URL for each asset
```

## 8. Checklist (before adding an asset)

- [ ] GLB, metre scale, +Y up / +X front, pivot at ground center
- [ ] Polygon budget per LOD met
- [ ] `TeamColor` material or mask present
- [ ] Required node names (Turret/Barrel/Muzzle …)
- [ ] Licence recorded in CREDITS.md, web use allowed
- [ ] No real brand names or logos
