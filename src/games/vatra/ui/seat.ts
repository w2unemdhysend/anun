import { textStore } from '../../../app/storage';

const KEY = 'adun.vatra.seat';
let mine = '';

/**
 * By this the host of a room knows a player who comes back. The host gets to see it, so it is a token of its own:
 * playerToken() of the console never leaves the tab.
 */
export function seatToken(): string {
  if (mine) return mine;
  const store = textStore('sessionStorage');
  try {
    mine = store?.getItem(KEY) ?? '';
    if (!mine) store?.setItem(KEY, (mine = crypto.randomUUID()));
  } catch {
    mine ||= crypto.randomUUID();
  }
  return (mine ||= crypto.randomUUID());
}
