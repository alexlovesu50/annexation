// The game's own day and night pictures of the ground at half size, for phones.
(async () => {
  const S = window.SHOT, say = (u, b, h) => fetch(u, { method: 'POST', body: b, headers: h });
  try {
    for (const [f, n, q] of [['color', 'ground-small', .8], ['night', 'night-small', .74]]) {
      const im = await createImageBitmap(await (await fetch(`/earth/${f}.jpg`)).blob()), o = new OffscreenCanvas(S.w, S.h), d = o.getContext('2d'); d.imageSmoothingQuality = 'high'; d.drawImage(im, 0, 0, S.w, S.h);
      await say('/' + n + '.webp', await o.convertToBlob({ type: 'image/webp', quality: q }), n[0] === 'n' ? { 'x-last': 1 } : {});
    }
  } catch (e) { say('/fail', String(e.stack || e)); }
})();
