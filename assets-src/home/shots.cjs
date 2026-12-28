const sun = (x, y, z) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
const day = { sun: sun(-.78, .50, -.02), dusk: 0 }, dusk = { sun: sun(-.80, .20, .42), dusk: 1 };
const wide = { page: 'valley.js', w: 1920, h: 1080, fov: .80, yaw: .04, pitch: -.125, x: 0 }, tall = { page: 'valley.js', w: 1000, h: 2000, fov: 1.0, yaw: .115, pitch: -.215, x: 0 };
module.exports = { arms: { page: 'arms.js' }, things: { page: 'things.js' }, 'things-sheet': { page: 'things.js', sheet: 1 }, 'arms-sheet': { page: 'arms.js', sheet: 1 }, 'valley-day': { ...wide, ...day }, 'valley-dusk': { ...wide, ...dusk }, 'valley-day-tall': { ...tall, ...day }, 'valley-dusk-tall': { ...tall, ...dusk } };
