// The colour of your nation: in the profile for every new game, in the waiting room for the one about to start.
import { useState } from 'react';
import { PLAYER_COLORS } from '../../shared/data';
import type { GameState } from '../../shared/types';
import { say } from '../guide/say';
import { act, keepColor, myColor, useGame } from '../net';
import { COLOR, H } from './text';

function Swatches({ now, taken, on }: { now: string; taken?: string[]; on: (c: string) => void }) {
  return (
    <div role="radiogroup" className="natcolor" aria-label={say(H.color)}>
      {PLAYER_COLORS.map((c) => { const no = taken?.includes(c), name = say(COLOR[c]);
        return <button key={c} type="button" role="radio" aria-checked={now === c} disabled={no} aria-label={no ? say(H.taken, { c: name }) : name} data-tip={no ? say(H.taken, { c: name }) : name} style={{ background: c }} onClick={() => on(c)} />; })}
    </div>
  );
}

/** In the profile. */
export function ColorPicker() {
  const [now, set] = useState(myColor);
  return (
    <section className="skinpick" data-notr>
      <h4>{say(H.color)}</h4>
      <Swatches now={now} on={(c) => { keepColor(c); set(c); }} />
      <p className="muted">{say(H.colorText)}</p>
    </section>
  );
}

const others = (s: GameState, me: string) => s.players.filter((x) => x.id !== me && !x.isBot).map((x) => x.color);

/** In the settings while a game is on: this game's colour only, the one for new games stays. */
export function GameColor() {
  const { state: s, me } = useGame(), p = s?.players.find((x) => x.id === me);
  if (!s || !p || s.phase === 'lobby' || s.phase === 'gameover') return null;
  return (
    <div className="skinpick lobbycolor" data-notr>
      <span>{say(H.color)}</span>
      <Swatches now={p.color} taken={others(s, p.id)} on={(color) => act({ t: 'setColor', color })} />
      <small className="muted">{say(H.colorGame)}</small>
    </div>
  );
}

/** Under your own name in the waiting room. An AI gives its colour up, another person does not. */
export function LobbyColor({ s, me }: { s: GameState; me: string }) {
  const p = s.players.find((x) => x.id === me);
  return p ? <div className="skinpick lobbycolor" data-notr><Swatches now={p.color} taken={others(s, me)} on={(c) => { keepColor(c); act({ t: 'setColor', color: c }); }} /></div> : null;
}
