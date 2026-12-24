import { signal } from '@preact/signals';
import { live } from '../../app/live';
import * as session from '../../app/session';
import { connecting, holding } from '../../app/state';
import { sfx } from '../../audio/sfx';
import { Autopilot } from './autopilot';
import { hud, prompt } from './state';

/** Lazy Mode: every turn plays itself until the player says stop or leaves the table. */
export const lazy = signal(false);

export function setLazy(on: boolean): void {
  if (on === lazy.value) return;
  sfx.toggle(on);
  lazy.value = on;
}

/** Its moves take the same road as a click: to the host, and back as cards in flight. */
export const pilot = new Autopilot({
  view: () => hud.peek()?.view ?? null,
  ready: () => hud.peek()?.settled === true && connecting.peek() === null && !holding.peek(),
  picked: () => prompt.peek()?.card ?? -1,
  send: (action) => {
    if (action.type !== 'anun') {
      prompt.value = null;
      live.arena?.setFocus(-1);
    }
    session.act(action);
  },
  dice: Math.random,
});
