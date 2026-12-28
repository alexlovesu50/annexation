const sun = (x, y, z) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
// lon, lat: the place that faces us; mid, r: where the globe stands in the picture and how large (shares of its width and height)
module.exports = {
  'earth-wide': { page: 'earth.js', w: 2000, h: 1125, lon: 130, lat: 27, roll: -8, mid: [.675, .60], r: .70, sun: sun(.92, .30, .12), wind: [1.2, 2.3, 13.4] },
  'earth-tall': { page: 'earth.js', w: 1080, h: 2100, lon: 129, lat: 27, roll: -8, mid: [.56, .335], r: .335, sun: sun(.92, .30, .12), wind: [1.2, 2.3, 13.4] },
  // the edge of the night, for the ceremonies: taking office, a victory
  'horizon-wide': { page: 'earth.js', w: 2560, h: 1440, lon: 112, lat: -4, roll: -6, mid: [.5, 1.46], r: 1.10, sun: sun(.62, .60, -.42), wind: [1.2, 2.3, 13.4], gain: 1.1 },
  'horizon-tall': { page: 'earth.js', w: 1080, h: 2100, lon: 118, lat: -4, roll: -6, mid: [.5, 1.06], r: .72, sun: sun(.52, .66, -.42), wind: [1.2, 2.3, 13.4], gain: 1.1 },
  'ground': { page: 'ground.js', w: 2048, h: 1024 },
  // the weather as a flat map, for the globe that turns (the same clouds as in the pictures above)
  'earth-clouds': { page: 'clouds.js', w: 4096, h: 2048, wind: [1.2, 2.3, 13.4] },
};
