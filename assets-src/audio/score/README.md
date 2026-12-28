# Score of the background music

- `scores.cjs`: four pieces (nation, battle, diplomacy, ending) as note lines, chords and dynamics.
- `scores2.cjs`: four more on themes of their own: country, tide, table and elegy (`open-country`, `iron-tide`, `long-table`, `elegy`), rendered at -16.5, -16.5, -18 and -16.5 LUFS.
- `scores3.cjs`: three quiet ones for the "Peaceful" setting: harbour, light and lamp (`still-harbour`, `first-light`, `lamplight`), rendered at -20 LUFS so that a battle stands out.
- `engine.cjs`: plays them with recorded instruments, a synthetic hall and a limiter. `render.cjs <piece> "" <LUFS>` writes a WAV.
- `encode-in-browser.js`: WAV to AAC in an MP4 box with the browser's encoder.
- `lint.cjs`: checks ranges and clashing notes.
- `measure.cjs`, `timp.cjs`: read the recordings once and write pitch, attack and level of each to `samples.json` and `timp.json`.

The recordings are not in this repository: VSCO 2 Community Edition (CC0), https://github.com/sgossner/VSCO-2-CE,
expected in `../vsco-samples` with their list (`path`, `size`) in `../files.json`.
