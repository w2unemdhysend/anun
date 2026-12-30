import { cleanCode, CODE_LENGTH } from '../net/adapter';

/** Which screen leads where. No signals and no DOM in here: src/app/nav.ts connects it to the page. */

/** hub: the shelf of cartridges. menu: the main menu of the game that has been put in. online: open a room or enter a code.
 * vatra: the legendary cartridge. It is a world of its own, and everything after its menu happens inside of it. */
export type Screen = 'hub' | 'menu' | 'online' | 'lobby' | 'game' | 'vatra';

/** One step back with Esc. Leaving a lobby also leaves its room; a match asks first. */
export const behind: Record<Screen, Screen | null> = { hub: null, menu: 'hub', online: 'menu', lobby: 'menu', game: null, vatra: 'hub' };

/** The hub and a game are different worlds: the picture goes through the television. */
export const throughTube = (from: Screen, to: Screen): boolean => from !== to && (from === 'hub' || to === 'hub');

export type Landing =
  | { kind: 'hub' }
  /** An invite link to VATRA. It is a game of its own and has nothing to do with the rooms of the card table. */
  | { kind: 'vatra'; code: string }
  /** An invite link: straight into the room, or first to the question who is coming. */
  | { kind: 'join' | 'ask'; code: string }
  /** The page was reloaded: a guest or the host of a room goes back to it. */
  | { kind: 'back' | 'host'; code: string };

/** `hosted` is a room this tab was hosting, `room` the code of one it was a guest in, `named` whether this player has a name yet. */
export function landing(search: string, last: { hosted: { code: string; state: unknown } | null; room: string | null; named: boolean }): Landing {
  const asked = new URLSearchParams(search);
  // Said in one word or in two: ?vatra=CODE, ?game=vatra&room=CODE.
  const vatra = cleanCode(asked.get('vatra') || (/^vatra$/i.test(asked.get('game') ?? '') ? asked.get('room') : '') || '');
  if (vatra.length === CODE_LENGTH) return { kind: 'vatra', code: vatra };
  const code = cleanCode(asked.get('room') ?? '');
  const { hosted } = last;
  if (hosted && hosted.code === code && (code || hosted.state)) return { kind: 'host', code };
  if (code.length !== CODE_LENGTH) return { kind: 'hub' };
  return { kind: last.room === code ? 'back' : last.named ? 'join' : 'ask', code };
}

/** Changes screens, through the television where the way leads through it. */
export class Navigator {
  /** Where the running transition will end. A room can answer while the old picture is still going out. */
  private next: Screen | null = null;

  constructor(
    private readonly at: { get(): Screen; set(s: Screen): void },
    /** Plays the transition and calls back once, when nothing of the old screen is visible. */
    private readonly tube: (swap: () => void, to: Screen) => void,
  ) {}

  go(to: Screen): void {
    if (this.next) this.next = to;
    // Every lobby update asks for the lobby again.
    else if (to === this.at.get()) return;
    else if (throughTube(this.at.get(), to)) {
      this.next = to;
      this.tube(() => {
        const next = this.next!;
        this.next = null;
        this.at.set(next);
      }, to);
    } else this.at.set(to);
  }
}
