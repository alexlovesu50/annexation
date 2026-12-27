/** The part of the map that no panel covers, in pixels from the map's own corner. */
export function clearPart(map: Element) {
  const box = map.getBoundingClientRect(), panel = document.querySelector('.main > .side')?.getBoundingClientRect(), top = parseFloat(getComputedStyle(map).getPropertyValue('--top-h')) || 0;
  const clear = { l: 0, r: box.width, t: top, b: box.height };
  if (panel && panel.width && panel.height) { if (panel.width > box.width * 0.8) clear.b = panel.top - box.top; else clear.r = panel.left - box.left; }
  if (clear.b - clear.t < 120 || clear.r - clear.l < 120) Object.assign(clear, { l: 0, r: box.width, t: 0, b: box.height });
  return { box, clear, pad: Math.min(48, (clear.r - clear.l) * 0.11) };
}
