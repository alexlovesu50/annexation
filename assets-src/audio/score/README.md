# Score of the background music

- `scores.cjs`: the four pieces (nation, battle, diplomacy, ending) as note lines, chords and dynamics.
- `engine.cjs`: plays them with recorded instruments, a synthetic hall and a limiter. `render.cjs <piece> "" <LUFS>` writes a WAV.
- `encode-in-browser.js`: WAV to AAC in an MP4 box with the browser's encoder.
- `lint.cjs`: checks ranges and clashing notes.
- `measure.cjs`, `timp.cjs`: read the recordings once and write pitch, attack and level of each to `samples.json` and `timp.json`.

The recordings are not in this repository: VSCO 2 Community Edition (CC0), https://github.com/sgossner/VSCO-2-CE,
expected in `../vsco-samples` with their list (`path`, `size`) in `../files.json`.
