import type { ComponentChildren } from 'preact';
import type { Dict } from '../i18n/uk';
import type { Deeds } from '../profile/stats';
import type { Arena } from '../scene/arena';

/**
 * What a mini-game has to bring to plug into the room.
 *
 * GameCore is the half that runs on the host: rules, secrets, bots and clocks, with no browser code.
 * GameFace is the half every player sees. A GameModule is both. The room, the network, stickers,
 * sound, light and language are shared and never appear in here.
 */

export type BotLevel = 'chill' | 'smart' | 'ruthless';

/** What a game may know about who sits where. Names and pictures stay with the room. */
export interface SeatInfo {
  /** null for a person. */
  bot: BotLevel | null;
  online: boolean;
  host: boolean;
}

export interface Step<State, Event> {
  state: State;
  events: Event[];
}

/** The running match, as the host shows it to the game's own driver. */
export interface HostTable<State, Action> {
  readonly state: State;
  readonly seats: readonly SeatInfo[];
  /** Milliseconds until every screen has caught up with the animations. */
  readonly wait: number;
  /** When the current clock runs out (epoch ms), or null. Players see it count down. */
  setDeadline(at: number | null): void;
  /** Plays a move. Returns the reason when the rules refuse it. */
  act(action: Action): string | null;
}

/** Decides what happens when nobody does anything: bots, turn clocks, automatic next rounds. */
export interface Driver {
  /** Called after every move and whenever somebody comes, goes or turns into a bot. */
  update(): void;
  /** Cancels everything that is still pending. */
  stop(): void;
}

export interface GameCore<State = unknown, Action = unknown, Event = unknown, View = unknown, Rules = unknown> {
  readonly id: string;
  readonly minPlayers: number;
  readonly maxPlayers: number;
  readonly defaultRules: Rules;
  /** Saved rules can come from an older version: anything unknown falls back to the default. */
  cleanRules(raw: unknown): Rules;
  create(setup: { players: number; rules: Rules; seed: number }): Step<State, Event>;
  /** Pure and deterministic: all randomness comes from the seed inside the state. */
  reduce(state: State, action: Action): Step<State, Event> | { error: string };
  /** Turns a raw guest message into an action of exactly that seat, or null when it may not be sent. */
  claim(raw: object, seat: number, host: boolean): Action | null;
  /**
   * The only things that ever leave the host's browser. Whatever a seat must not know (other hands,
   * hidden roles, a key card, the word being explained) has to be left out here.
   */
  viewFor(state: State, seat: number): View;
  eventsFor(events: Event[], seat: number): Event[];
  /** How long these events take to show, in seconds. */
  seconds(events: Event[]): number;
  driver(table: HostTable<State, Action>): Driver;
}

/* ------------------------------------------------------------ what players see */

export interface GameMessage<View = unknown, Event = unknown> {
  seq: number;
  view: View;
  events: Event[];
  /** Milliseconds left on the clock, or null. */
  left: number | null;
  /** The picture has to be rebuilt instead of animated. */
  resync: boolean;
  /** performance.now() on arrival. */
  at: number;
}

/** A match on screen. Lives from the first game message until the room is back in the lobby. */
export interface Stage<View = unknown, Event = unknown> {
  push(m: GameMessage<View, Event>): void;
  /** What this player has just achieved, for their profile. Called once per message, before push. */
  deeds?(m: GameMessage<View, Event>): Deeds;
  /** Where a seat's portrait is on screen: stickers fly out of here. */
  seatPx(seat: number): { x: number; y: number };
  /** Returns true when the key belonged to the game; otherwise the shared shortcuts get it. */
  key(e: KeyboardEvent): boolean;
  dispose(): void;
}

export interface GameText {
  title: string;
  tagline: string;
  /** Messages for the errors that reduce() can return. */
  errors: Record<string, string>;
  help: { items: [string, string][]; keyList: [string, string][] };
}

export type CartTone = 'red' | 'blue' | 'green' | 'yellow';

export interface GameFace<View = unknown, Event = unknown, Rules = unknown> {
  readonly tone: CartTone;
  text(d: Dict): GameText;
  /** The picture on the cartridge. */
  Art(): ComponentChildren;
  RuleCards(p: { rules: Rules; locked: boolean; set(patch: Partial<Rules>): void }): ComponentChildren;
  /** Name of a house rule reported by deeds(). */
  ruleName?(d: Dict, rule: string): string;
  /** One fact for the lobby's bottom line. */
  note?(d: Dict, players: number): { title: string; text: string };
  /** The main view, drawn over the 3D table inside the shared frame. */
  Arena(): ComponentChildren;
  /** What the table asks of the player right now. Shown in the strip between the piles and the hand. */
  Prompt?(): ComponentChildren;
  /** A line of small print under the menu button. */
  Corner?(): ComponentChildren;
  /** Round and match results. Ends with <AfterMatch /> once the match is over. */
  Result(): ComponentChildren;
  mount(arena: Arena): Stage<View, Event>;
}

export type GameModule<State = unknown, Action = unknown, Event = unknown, View = unknown, Rules = unknown> = GameCore<State, Action, Event, View, Rules> & GameFace<View, Event, Rules>;
