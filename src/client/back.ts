// Phone back button / browser Back: inside a room it closes the most recently opened popup or
// selection instead of leaving the app. Leaving is done with the explicit Leave button.
import { useEffect, useRef } from 'react';

const stack: { close: () => void }[] = [];
let trapped = false;
let onIdle: (() => void) | null = null;
let pressed = 0;
/** Was Back pressed a moment ago? If the page is hidden right after, the next Back closed the app. */
export const backJustPressed = () => Date.now() - pressed < 5000;

/** While `active`, Back calls `close` (the latest opened closes first). */
export function useBack(active: boolean, close: () => void) {
  const ref = useRef(close);
  ref.current = close;
  useEffect(() => {
    if (!active) return;
    const entry = { close: () => ref.current() };
    stack.push(entry);
    return () => { const i = stack.indexOf(entry); if (i >= 0) stack.splice(i, 1); };
  }, [active]);
}

function onPop() {
  if (!trapped) return;
  pressed = Date.now();
  history.pushState({ annexTrap: true }, '');
  const top = stack.pop();
  if (top) top.close();
  else onIdle?.();
}

/** Keep Back inside the app while `on` (in a lobby or game). `idle` runs when there is nothing to close. */
export function useBackTrap(on: boolean, idle: () => void) {
  onIdle = idle;
  useEffect(() => {
    if (!on) return;
    trapped = true;
    if (!history.state?.annexTrap) history.pushState({ annexTrap: true }, '');
    window.addEventListener('popstate', onPop);
    return () => { trapped = false; window.removeEventListener('popstate', onPop); };
  }, [on]);
}
