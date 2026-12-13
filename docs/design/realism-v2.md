# Annexation — Realism v2 Design

> Status: **draft for review**. Numbers are starting values to tune through simulation; nothing is built yet.
> Basis: the 6.4.0 board game (economy, map, phases stay). This document replaces the **chess-board battle** and adds an **air defense system** plus **unit position and facing within a territory**.

---

## 0. Principles

1. **A game of judgment, not reflexes.** Every battle decision is made in a planning step (no real-time micromanagement). The result plays back as a cinematic.
2. **The server is authoritative and deterministic.** All randomness comes from a seeded RNG stored in the game state, so the same input gives the same result (replays, fairness, bot simulation).
3. **The board game's skeleton stays.** Economy, upkeep, map, phase order and victory conditions don't change. Only the calculations the board game couldn't handle are added.
4. **Information is part of the weapon.** Fog of war (detection, radar, scouting) matters as much as the fighting.
5. **Explainable outcomes.** Every hit, miss and detection leaves a reason in the log ("hit chance 34%: side armour, in forest, moving").

---

## 1. Strategic layer: unit position, facing and stance inside a territory

### 1.1 Data
Each unit gains a **position inside its territory**.

```ts
interface Unit {
  // existing fields …
  pos?: { u: number; v: number };   // 0..1 normalized coordinates inside the territory (local frame of its bounding box)
  facing?: number;                  // degrees; 0 = north, clockwise
  stance?: 'mobile' | 'defend' | 'entrenched';
  dig?: number;                     // 0..3: rises by 1 per turn spent not moving (entrenchment)
}
```

- When producing or moving units, the player can drag their position and facing on the territory. If they don't, `autoDeploy` places them automatically based on terrain (high ground, forest, city, border direction).
- On a move, the arrival position defaults to **just inside the border** they entered through, facing the direction they moved.
- Moving resets `dig` to 0. The `entrenched` stance gives extra defense but moves slowly when a battle starts.

### 1.2 What it changes
- Battle start positions = these values as they stand. **How you deploy in peacetime decides how you defend in war.**
- An attack from a border the defender isn't facing counts as a **flank or rear attack** (see the side/rear armour rules in §3).
- Facing for sea units = fleet heading; aircraft have no position (they stay at their base).

---

## 2. Air system

### 2.1 New elements

| Kind | Name | Notes |
|---|---|---|
| Structure | **Airbase** | Up to 3 per territory. Each base: aircraft capacity 6, sorties per turn 2× its aircraft. Aircraft must be based at one. |
| Structure | **Radar site** | `range` (km), `sector` (center facing + coverage angle, 360° from Radar 3), `emitting` on/off. |
| Unit | **SAM battery** | Land unit. Range/altitude by tech tier. Carries 4 salvos (resupplied every turn in the Economy phase). |
| Unit | **AAA** | Land unit. Low altitude only; short range, cheap. |
| Upgrade | Fighter/bomber | No new units; their performance depends on tech. |

### 2.2 Tech tree (new; works like Enrichment Technology)

| Track | Tier 1 | Tier 2 | Tier 3 | Effect |
|---|---|---|---|---|
| Radar | 250 km, 120° | 400 km, 180° | 550 km, 360° | Detection range, coverage angle, detection bonus |
| SAM | Pk .35, 25 km | Pk .50, 60 km | Pk .65, 150 km | Missile hit chance and range |
| Avionics | +0 | +1 | +2 | Air-to-air combat edge, interceptor response range |
| ECM (jamming) | −8% | −15% | −22% | Lowers the enemy's detection and missile hit chance |
| Stealth | — | −35% | −55% | Lowers the chance of being detected (bombers first) |

Each tier is bought with dev and oil in the Economy phase; one tier per track per turn.

### 2.3 Flight resolution flow

An air move (or an air unit inside a bombing or ground attack) runs the following when its route is confirmed:

```
1. Split the route into 50 km segments; the attacker chooses an altitude band (high / low) for the whole flight
2. For each segment × each enemy radar in range: detection roll
3. Once detected → defender response (decided by preset rules of engagement):
   a. Interceptors scramble (bases within range)  → air-to-air combat
   b. SAMs fire (batteries whose range covers the route)    → hit rolls
   c. AAA fires (low-altitude flights only)           → hit rolls
4. Surviving aircraft reach the target → existing ground battle / bombing resolution
5. The return leg goes through the same steps (half the defender's sortie limit)
```

**Detection chance** (per radar, per segment)
```
Pd = base[radarTier] × altitude × (1 − stealth) × (1 − ECM_attacker) × weather × emitting
base     = .55 / .70 / .85
altitude = high 1.0 | low (radar horizon) 0.45 beyond 80 km, 0.9 within 80 km
emitting = 1.0 when on | 0.15 when off (passive / visual only)
weather  = clear 1.0 | cloudy .85 | storm .7   (random weather per territory each turn)
```
Once detected, the target is tracked for the rest of the route (no further rolls; tracking can be lost only if ECM tier exceeds Radar tier).

**Air-to-air combat** (interceptors vs incoming aircraft; one shot per exchange, 2 exchanges)
```
P(kill) = 0.30 × 1.25^(avionics_shooter − avionics_target) × numbers × surprise
numbers  = clamp(√(own / enemy), 0.6, 1.5)
surprise = 1.3 when the defender detected first, 1.0 otherwise
Bombers that are hit lose 1 unit; while escorted, the escorts take the interceptors first
```

**SAM** (per salvo = 2 missiles)
```
Pk_missile = base[samTier] × (1 − ECM_attacker) × altitude × evasion
altitude = high 1.0 | low .6 (terrain masking)
evasion  = fighter .85 | bomber 1.0
P(hit per salvo) = 1 − (1 − Pk)^2
```

**AAA / ground units** (low altitude only)
```
AAA       0.10 per battery, per exchange
Infantry  0.02 (shoulder-fired missiles; Avionics/ECM do not apply)
Tank, mech 0.005
Cannot engage high-altitude flights
```

**Rules of engagement:** online opponents may be offline, so each airbase / SAM / radar has a preset policy.
- `weapons-free`: engage every unfriendly aircraft
- `weapons-tight`: engage only nations currently at war or holding a grudge
- `hold`: don't engage (stay hidden: radar off, SAM silent)

When the defender is online, they get an "Intruder detected — fire / don't fire?" prompt for 15 seconds; if they don't answer, the preset policy applies.

**SEAD (suppressing air defenses):** a radar or SAM that emits is revealed at that moment, so the attacker can target that tile in their next move. Radar that is turned off is safe but can't detect.

### 2.4 Visuals
- Radar coverage cones shown as translucent sectors on the globe (only your own and revealed enemy ones).
- On detection: red warning ring + "TRACKING" label.
- Interception: fighter launch arcs, missile smoke trails, explosions on hit / flares on miss.
- An air-combat close-up cinematic (2–4 s) plays automatically or with a click.

---

## 3. Tactical battle v2 (replacing the chess board)

### 3.1 Battlefield generation
When a battle starts, a battlefield is built **deterministically** from the territory's real data.

| Data | Source (preprocessed) | Use |
|---|---|---|
| Elevation | ETOPO 2022 (30″) → 256×256 height raster per territory | Terrain mesh, line of sight, high ground |
| Land cover | ESA WorldCover or MODIS (downsampled) → classes | forest / urban / farmland / desert / wetland / snow |
| Rivers, lakes | Natural Earth 10m | River-crossing penalty, bridge chokepoints |
| Cities | Natural Earth populated places + the territory's city count | Urban blocks (cover, defense) |

- **Battle area:** about a 12×12 km rectangle clipped from the territory, centered on the defender's main position and including the border the attacker came through.
- **Entry edge:** the edge facing the attacker's origin territory. Sea landings come from the coast, airborne drops anywhere inside.
- **Navigation grid:** 96×96 cells (125 m), each with a movement cost by terrain type, cover value and height.

### 3.2 Turn structure: WEGO (simultaneous orders)
```
[Deployment] defender = §1 positions (only within 1 km)  |  attacker = within the entry zone
   ↓
[Planning 60 s] both sides give orders secretly (timer; with no orders → keep previous orders / hold)
   ↓
[Execution 20 s simulated] both sides' orders resolve at once at 0.5 s steps → played back as a cinematic
   ↓  (repeat; up to 12 rounds)
[End] one side destroyed or routed / attacker withdraws / 12 rounds pass → defender holds
```

**Order types**
- `move` (path, speed: fast/normal/careful) · `assault` (move + fire on contact)
- `hold` + `overwatch` (watch sector: angle + range; fires first when an enemy enters)
- `target` (focus fire on a specific enemy) · `fire mission` (artillery: area, 1-round delay)
- `smoke` · `retreat` (to the entry edge) · `dig in` (cover +1 if not moving for the round)
- Air: `air support` (aircraft in the battle; they go through §2 detection and interception first)

### 3.3 Combat model

**Spotting:** raycast over the height raster for line of sight; detection range = base spot range × target size × (1 − cover) × (moving 1.0 / still 0.6). Undetected enemies cannot be targeted.

**Hit chance**
```
P(hit) = accuracy(weapon, range) × size(target) × (1 − cover) × moving × suppression × firstShot
moving      = shooter moving .5 | target moving .8
suppression = 1 − suppression × .5
firstShot   = overwatch / ambush 1.25
```

**Damage:** penetration vs armour by angle of impact.
```
angle = angle between the target's facing and the incoming fire → front (±45°) / side / rear
damage = penetration > armour[angle] ? full damage : (penetration > armour × .7 ? 50% chance of damage : suppression only)
high-ground shooter: +15% hit chance, cover factor down one level
```

**Strength:** one game unit = one formation with **3 strength points** (e.g. infantry = 3 squads). Firepower drops as strength drops; at 0 it is destroyed.

**Morale and suppression:** taking fire raises suppression (0–1). At 1 the unit is pinned; if casualties keep coming, it routes (retreats on its own). A general (commander) nearby → suppression recovers faster and the unit holds against routing.

### 3.4 Unit stats (initial values)

| Unit | Speed km/h (road/open/forest) | Armour F/S/R | Main weapon (range m, penetration, vs infantry) | Spot m | Size |
|---|---|---|---|---|---|
| Infantry | 5/4/3 | 0/0/0 | Rifle/AT 400, 30, high | 800 | .5 |
| Mech. inf. | 60/40/15 | 30/15/10 | Autocannon 1500, 40, med | 1200 | .8 |
| Tank | 55/35/12 | 120/50/25 | Main gun 2500, 140, med | 1500 | 1.0 |
| Artillery | 40/25/8 | 10/5/5 | Indirect 15000, 60, area | 600 | .9 |
| General | 60/40/15 | 15/10/5 | — (morale aura 1.5 km) | 2000 | .6 |
| SAM | 50/30/10 | 10/5/5 | (aircraft only) | Radar | .9 |
| AAA | 50/30/10 | 20/10/5 | Low altitude 3000 / vs ground 1500, 25 | 1500 | .8 |

Sea battles use the same framework (sea surface, sea state, radar spotting); air battles use §2's air-to-air combat.

### 3.5 Bot AI
- Influence maps (threat, cover, terrain value) → take high ground and cover, guard flanks.
- Personality (§ existing 5 styles) affects tactical parameters: aggression, how readily it retreats, how much it uses overwatch.
- Validation: plays itself thousands of times on a headless server to tune balance.

### 3.6 Visuals
- Terrain mesh (height + land-cover textures + forest/building instancing), sunlight angle by time of day and weather.
- Units: high-detail models from the asset spec, tracks, smoke, muzzle flashes, tracers, explosions, debris.
- Camera: free orbit while planning; cinematic camera (focus on main events) during playback.
- On the planning screen: predicted lines of sight, watch-sector cones, preview of expected hit chance.

---

## 4. Changes from 6.4.0

| Topic | 6.4.0 | v2 |
|---|---|---|
| Battle | 8×8 chess board, chess-like moves | Real-terrain battlefield, WEGO, probability-based fire |
| Inside a territory | No position | Position, facing, stance, entrenchment |
| Air defense | Any unit can capture (kill) aircraft on the board | Radar → interceptors / SAM / AAA; ground units nearly powerless |
| Tech | Enrichment only | + Radar, SAM, Avionics, ECM, Stealth |
| Structures | Bunker | + Airbase, Radar |
| Retreat | Opponent gets three moves first | Retreat order → leave via the entry edge (exposed to fire while leaving) |

The existing chess board stays as an option, **"Classic battle"** (room setting), for comparison and as a fallback.

---

## 5. Milestones

| # | Content | Done when |
|---|---|---|
| M1 | Air system (§2) engine + logs + basic visuals | Fighter routes get detected/intercepted; Pk formula unit tests; bot sets rules of engagement |
| M2 | Unit position/facing/stance (§1) + deployment UI | Drag deployment on the globe, entrenchment piles up |
| M3 | Asset pipeline (see asset-spec.md) | Realistic earth texture + 3 unit GLBs loaded, LOD, 60fps |
| M4 | Battlefield generation (§3.1) | Same territory → same terrain; elevation and land cover recognizable |
| M5 | WEGO engine (§3.2–3.4), headless | Battle resolves with no UI, deterministic, bot vs bot 1000 games |
| M6 | Battle UI and cinematics (§3.6) | Order → playback loop, planning helpers |
| M7 | Tactical bot AI + balance | Each style plays by its personality, win rates in balance |

M1 and M2 sit on top of the existing game, so they can ship one at a time.

---

## 6. Decisions (formerly open questions)

1. **Planning time per battle round:** 90 s, counted from the end of the last round (watching it included). Orders not sent stand as they are.
2. **Battle participation:** a third nation may lend support to either side of a land battle: artillery from a neighbouring territory, fighters and bombers within flying range, up to 4 units per nation per battle. Lent units fight under that side's commander and their losses are the lender's; the lender watches from that side's view.
3. **Classic battle option:** removed for land battles (always WEGO on the real terrain). Sea battles keep the board.
4. **Weather and time of day:** random weather stays. Weather intelligence from satellites (geostationary and low-orbit) is proposed: see §8.
5. **Weapon names:** generic for now.

---

## 7. Balance notes (M7, from `scripts/wego-balance.ts`)

Changes made against the first-cut numbers in §3:
- **Victory:** besides destroying the enemy, an army **breaks** below 30% of its starting strength; the attacker also wins by **taking the position** (on it with ≥3 strength, no defender within 1.2 km, stronger overall). A side ordering every unit back **withdraws in good order** (battle ends, units survive).
- **Spotting:** a moving observer sees less (careful ×0.85, normal/fast ×0.65); firing reveals a unit ×2.5 for 6 steps; digging adds little concealment (5%/level) but real protection (8%/level).
- **Fire:** assault is fire-and-move (halt when the gun is ready, close in while reloading; infantry close to 150 m, vehicles keep 450 m); suppressive fire at last-known positions (×0.3); close range (<250 m) ×1.8; ambush bonus only from overwatch (×1.3); infantry anti-tank weapons only within 300 m; tank/mech spotting 2500/2000 m.
- **AI:** attackers concentrate on the nearest weak group, bound (half watch, half move) while searching, prepare with artillery for `patience` rounds, smoke infantry across open ground, spread to the flanks, lift artillery 350 m from own troops. Defenders take cover on high ground, dig, face the threat, counter-attack pinned/weak enemies (by style), pull back broken units.

Targets reached (mixed forces, five terrain types):

| Ratio | Attacker wins |
|---|---|
| 1:1 against a prepared defence | ~10% |
| 1.5:1 | ~50% |
| 2:1 | ~65% |

Personalities: merchant withdraws most and loses least; expansionist and dictator never withdraw, finish fastest and lose most.

---

## 8. Space: satellites, fog of war, forecasts (decided with the player)

**Fog of war on the world map.** Other nations' units (and nukes) are sent to a player only where that player can see: territories with its cities or units and everything next to them, active battlefields, and satellite coverage. Cities and borders stay public. (Bots still read the full state.)

**Space Launch** (technology, 18D 5I 2O) lets a nation launch satellites (max 4) and anti-satellite missiles, all in the purchase phase.

| | Geostationary (18D 4I 2O) | Low-orbit (12D 3I 1O) |
|---|---|---|
| Watches | one chosen territory + its neighbours, every phase; re-aim once per turn; not polar (>70°) | the territory under it + neighbours; its ground point moves every sub-phase (orbital clock), dotted track on the globe |
| Fog | lifted there | lifted where it passes |
| Weather | next turn's weather shown there (weather is now decided a turn ahead) | same, where it passes |
| Battles there | weather costs your troops half as much sight | same, plus **recon**: enemy units in the open are spotted at the start of each round |
| Vulnerable | no | anti-satellite missile (8D 2I 1O) from your city territory when it passes within 6 territories; 70% hit |

Satellites of a fallen nation are lost. Prices fit in one turn's development surplus, since development does not carry over; a nation that wants space keeps a smaller army.
