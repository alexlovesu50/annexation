const sun = (x, y, z) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
// lon, lat: the place that faces us; mid, r: where the globe stands in the picture and how large (shares of its width and height)
module.exports = {
  'earth-wide': { page: 'earth.js', w: 2000, h: 1125, lon: 130, lat: 27, roll: -8, mid: [.675, .60], r: .70, sun: sun(.92, .30, .12), wind: [1.2, 2.3, 13.4] },
  'earth-tall': { page: 'earth.js', w: 1080, h: 2100, lon: 129, lat: 27, roll: -8, mid: [.56, .335], r: .335, sun: sun(.92, .30, .12), wind: [1.2, 2.3, 13.4] },
};
