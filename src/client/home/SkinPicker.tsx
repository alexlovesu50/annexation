// In the profile: whether your leader is a woman or a man, as seen when they speak, and the skin of your leader, which your generals and soldiers take after (shared/people.ts).
import { useState } from 'react';
import { SKINS } from '../../shared/people';
import { chooseSkin } from '../account';
import { say } from '../guide/say';
import { keepLeader, myLeader, mySkin } from '../net';
import { H } from './text';

export function SkinPicker() {
  const [, redraw] = useState(0), now = mySkin(), set = (x: number | undefined) => { chooseSkin(x); redraw((n) => n + 1); };
  return (<>
    <section className="skinpick" data-notr>
      <h4 id="leader-h">{say(H.leader)}</h4>
      <div role="radiogroup" aria-labelledby="leader-h">
        {(['woman', 'man', undefined] as const).map((x) => <button key={x ?? 'any'} type="button" role="radio" className="any" aria-checked={myLeader() === x} onClick={() => { keepLeader(x); redraw((n) => n + 1); }}>{say(x ? H[x] : H.skinAuto)}</button>)}
      </div>
    </section>
    <section className="skinpick" data-notr>
      <h4 id="skin-h">{say(H.skin)}</h4>
      <div role="radiogroup" aria-labelledby="skin-h">
        {SKINS.map((c, i) => <button key={c} type="button" role="radio" aria-checked={now === i} aria-label={say(H.skinN, { n: i + 1, m: SKINS.length })} style={{ background: c }} onClick={() => set(i)} />)}
        <button type="button" role="radio" className="any" aria-checked={now === undefined} onClick={() => set(undefined)}>{say(H.skinAuto)}</button>
      </div>
      <p className="muted">{say(H.skinText)}</p>
    </section>
  </>);
}
