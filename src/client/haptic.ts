/** A click you can feel: two short taps, like a switch going over. Only phones that let a page do this (Android) answer. */
export const click = () => { try { navigator.vibrate?.([14, 34, 22]); } catch { /* no matter */ } };
