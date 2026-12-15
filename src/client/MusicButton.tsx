import { useEffect, useState } from 'react';
import { musicPrefs, onMusic, setMusic } from './music';

/** Top-bar music control: click to turn the music on or off; the slider sets the volume. */
export function MusicButton() {
  const [p, setP] = useState(musicPrefs());
  useEffect(() => onMusic(() => setP(musicPrefs())), []);
  return (
    <span className="musicctl">
      <button className="small iconbtn" data-tip={p.on ? 'Music on (click to mute)' : 'Music off (click to play)'} aria-label="Music" onClick={() => setMusic({ on: !p.on })}>{p.on ? '🔊' : '🔇'}</button>
      {p.on && <input type="range" min={0} max={1} step={0.05} value={p.vol} aria-label="Music volume" onChange={(e) => setMusic({ vol: +e.target.value })} />}
    </span>
  );
}
