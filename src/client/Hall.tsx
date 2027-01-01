/** The hall a speech is given in (docs/design/speech-hall-prompt.md): before it the lectern waits in the light; the leader speaks as the
 *  player does; afterwards the leader thanks the hall, and as many people rise as the speech deserved. In the round where the
 *  device can do it (hall/scene.ts), else as a drawing. */
import { useEffect, useRef, useState } from 'react';
import { HallFlat } from './HallFlat';
import type { HallScene, Mode } from './hall/scene';

interface Props { mode: Mode; share: number; color: string; world: boolean; seed: number; /** the leader's own */ skin?: string; woman?: boolean; voice?: () => number; secs?: number; /** it stands ready and does not begin yet */ hold?: boolean; /** there is something to see */ ready?: () => void }
const CALM = '(prefers-reduced-motion: reduce)';
export function Hall({ mode, share, color, world, seed, skin = '#d3a680', woman = false, voice, secs, hold = false, ready }: Props) {
  const ref = useRef<HTMLDivElement>(null), [flat, setFlat] = useState(false), [hall, setHall] = useState<HallScene | null>(null), act = useRef({ mode, share, voice, secs }); act.current = { mode, share, voice, secs };
  const told = useRef(ready); told.current = ready;
  useEffect(() => {
    if (flat) { told.current?.(); return; }
    // a canvas of its own each time: one that has been given up cannot be drawn on again
    let gone = false, made: HallScene | null = null; const host = ref.current!, cv = document.createElement('canvas'), lost = (e: Event) => { e.preventDefault(); if (!gone) setFlat(true); }; cv.addEventListener('webglcontextlost', lost); cv.style.visibility = 'hidden'; host.append(cv);
    void import('./hall/scene').then((m) => m.HallScene.open(cv, { ...act.current, color, world, seed, skin, woman }, () => gone)).then((h) => { if (gone || !h) { h?.dispose(); return; } made = h; cv.style.visibility = ''; setHall(h); told.current?.(); }).catch(() => { if (!gone) setFlat(true); });
    return () => { gone = true; cv.removeEventListener('webglcontextlost', lost); setHall(null); made?.dispose(); cv.remove(); };
  }, [color, world, seed, skin, woman, flat]);
  useEffect(() => { hall?.play(act.current); }, [hall, mode, share, secs]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!hall || hold) return;
    if (matchMedia(CALM).matches) { hall.still(); return; }
    const slow = mode === 'waiting' ? 60 : hall.small ? 31 : 15; let id = 0, was = performance.now();
    const tick = (now: number) => { id = requestAnimationFrame(tick); if (now - was < slow) return; const dt = Math.min(0.1, (now - was) / 1000); was = now; if (hall.over) cancelAnimationFrame(id); hall.update(dt); };
    id = requestAnimationFrame(tick); const see = new ResizeObserver(() => hall.resize()); see.observe(ref.current!);
    return () => { cancelAnimationFrame(id); see.disconnect(); };
  }, [hall, hold, mode, share]);
  return flat ? <HallFlat waiting={mode !== 'thanks'} share={share} color={color} world={world} seed={seed} skin={skin} /> : <div ref={ref} className="pd-hall" aria-hidden />;
}
