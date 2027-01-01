# The speech: how it should look

`src/client/hall/` builds this in the round (`rig.ts` movement, `person.ts` bodies, `room.ts` the hall, `scene.ts` light and camera); `src/client/Hall.tsx`
shows it in the game (Podium) and in the trailer, and falls back to a drawing (`HallFlat.tsx`) where the device cannot. Kept as a prompt so that a picture or a film of the same
scene can be asked for as well. Order: subject and action, place, camera, light with its source, air, style, what to leave out.

> A national leader in a dark suit stands small at a walnut lectern on a deep stage and finishes a speech: raises one open hand to
> the hall, lays it on the chest, bows. Seen from the back rows over the heads of a full house; the front rows rise first and the
> ovation rolls back towards us, people clapping above their heads, a few holding up phones, heads and shoulders never in step.
> A grand assembly hall: coffered ceiling, two tiers of balconies with brass rails, pilasters, tall banners in the nation's colour
> either side of a dark velvet curtain, a polished stage floor that mirrors the light, red seats.
> Camera: wide, eye level, locked on the lectern, one slow push in; the near rows slide past faster than the stage and lie out of focus.
> Light: two warm key lights (3200 K) from lamps on the front of the balconies, crossing on the leader, a cool blue fill from high
> windows, small lamps along the balconies, a bright edge on hair and shoulders, single press flashes at the foot of the stage.
> Air: dust drifting in the beams, a thin warm haze between the rows.
> Style: restrained, filmic, deep navy shadows and warm gold; the nation's colour only on banners and tie.
> Leave out: writing, logos, rays fanning out behind the leader, real people, faces turned to the camera.

Sources for the order and the light: Google's Veo prompt guide (subject, action, scene, camera, lighting), Runway's guide (subject
motion, surroundings, camera motion), Media.io (light with a source, a direction and a colour temperature rather than loose fog).

## People and cloth (the owner's list; also applied to the soldiers, `src/client/soldiers/`)

- Shape: 7.5 heads, smooth joints; brow, sockets, bridge of the nose, lips and jaw in relief; hands with fingers, soles, thickness at collar and cuffs.
- Skin: roughness 0.6–0.75, no metal, pores as a faint bump, a trace of warm light in ears, nose and cheeks. Soldiers have no painted eyes.
- Cloth: roughness 0.85–0.95, sheen 0.6 (roughness 0.8), one weave drawn once in code and shared by suits, banners and flags. Leather 0.45, metal 0.25.
- Nothing of one colour all over: soft patches, darker in folds and towards the hem.
- Flags and banners: fast at the pole or rod, two waves that widen towards the free edge, both sides seen.
- Movement: a breath of 3–4 s, weight from foot to foot, a blink every 2–5 s, the eyes before the head before the trunk.
- Crowd: height ±5 %, pace 0.9–1.1, own colours and own beginning. Feet on the floor with a soft shade under them (no disc).
- Far away: fewer corners, no small shadows. A faint edge of light against the background.
