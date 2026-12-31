import type { ComponentChildren } from 'preact';
import type { StudioTab } from '../app/state';
import type { Dict } from '../i18n/uk';
import type { LobbyState } from '../net/protocol';
import type { Deeds } from '../profile/stats';
import type { Arena } from '../scene/arena';
import type { Landing, Room } from '../scene/landing';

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

/** A place on a team that people choose for themselves. */
export interface Place {
  role: string;
  /** Room for one person only. A bot in it makes way for a person and moves on to `spare`. */
  single?: boolean;
  spare?: string;
  /** Not for bots: a place to watch from. */
  idle?: boolean;
}

/** Free seating, for games with teams and roles. Games without it treat all seats alike. */
export interface Seating<State = unknown, Rules = unknown> {
  places(rules: Rules): Place[];
  /** Places that somebody has to take before a match can start. */
  missing(rules: Rules, roles: readonly (string | null)[]): string[];
  /** New places for everybody who is not watching on purpose. */
  arrange(rules: Rules, how: 'shuffle' | 'balance', roles: readonly (string | null)[], random: () => number): (string | null)[];
  /** Who sits where in a running match, by seat. Seats beyond the end belong to people who came to watch. */
  roles(state: State): readonly (string | null)[];
  /** Whether a seat knows something the others must not. Such a seat is only given back to the very same tab. */
  secret(state: State, seat: number): boolean;
}

export interface MatchSetup<Rules = unknown> {
  players: number;
  rules: Rules;
  seed: number;
  /** Only for games with free seating. */
  roles?: readonly (string | null)[];
  /** The language the host plays in. */
  lang?: string;
  /** What memory() kept of this room's last match. */
  past?: unknown;
}

export interface GameCore<State = unknown, Action = unknown, Event = unknown, View = unknown, Rules = unknown> {
  readonly id: string;
  readonly minPlayers: number;
  readonly maxPlayers: number;
  /** false: only people can play it. Such a room has no bots, and a seat whose owner is gone stays empty. */
  readonly bots?: false;
  readonly defaultRules: Rules;
  /** Saved rules can come from an older version: anything unknown falls back to the default. */
  cleanRules(raw: unknown): Rules;
  create(setup: MatchSetup<Rules>): Step<State, Event>;
  /**
   * How a match has ended, or null while it goes on. `places` go by seat: 1 for the winners, the same number for whoever
   * shares a place, null for spectators. No places at all where nobody could win.
   */
  result?(state: State): { places: readonly (number | null)[] | null } | null;
  /** What the next match in the same room should know about this one. */
  memory?(state: State): unknown;
  /** One more seat at the end, for somebody who comes in the middle of a match. null keeps them out. */
  grow?(state: State): State | null;
  /** Names of pictures that belong to these rules. Guests may ask the host for them, and for no others. */
  files?(rules: Rules): readonly string[];
  readonly seating?: Seating<State, Rules>;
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
  /** How long these events take to show, in seconds. Some rules make a table faster. */
  seconds(events: Event[], at: State | View): number;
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
  /** The free ground where a sticker of that seat may lie, next to those that lie there already. */
  room(seat: number, lying: readonly Landing[]): Room;
  /** The board covers the table, so stickers lie on whatever is to be seen around it. */
  readonly bare?: boolean;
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
  /** The game's own words for its main menu. */
  menu?: { tagline: string; solo: string; soloHint: string; friendsHint: string };
  /** Games with teams have no number of rivals to choose: what the lobby says about bots instead. */
  solo?: { title: string; text: string };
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
  note?(d: Dict, players: number, rules: Rules): { title: string; text: string };
  /** Pictures for its main menu, instead of the ones with cards. The logo stands above the choices. */
  readonly menu?: {
    Logo(): ComponentChildren;
    Solo(): ComponentChildren;
    Friends(): ComponentChildren;
    /** Moves by itself next to the choices. */
    Show(): ComponentChildren;
    /** What a player alone does here, instead of a match against bots. */
    onSolo?(): void;
  };
  /** A screen of the game's own over the menu or the lobby. Draws nothing while it is closed. */
  Overlay?(): ComponentChildren;
  /** Teams and places to pick, instead of the plain list of seats. */
  Crew?(p: { room: LobbyState; hosting: boolean }): ComponentChildren;
  /** Why this room cannot start yet, or null. Replaces the plain head count. */
  blocked?(d: Dict, room: LobbyState): string | null;
  /** Fills the whole screen by itself: no cards on the table, and it finds a place for <Toast /> and <PerfOffer /> on its own. */
  readonly ownScreen?: boolean;
  /** Where MyDesign opens in this game. Without it, at the sets. */
  readonly studioTab?: StudioTab;
  /** The main view, drawn over the 3D table inside the shared frame. */
  Arena(): ComponentChildren;
  /** What the table asks of the player right now. Shown in the strip between the piles and the hand. */
  Prompt?(): ComponentChildren;
  /** A line of small print under the menu button. */
  Corner?(): ComponentChildren;
  /** The game's own switches at the top of the pause menu. */
  Pause?(): ComponentChildren;
  /** Round and match results. Ends with <AfterMatch /> once the match is over. */
  Result(): ComponentChildren;
  /** The match waits for this player. Reads signals: somebody in another tab is called back by its title. */
  waiting?(): boolean;
  /** The half of the game that comes after the start. A game without it is whole from the beginning. A failed try may be repeated. */
  load?(): Promise<void>;
  /** Puts a match on the table. null as long as load() has not brought what it takes. */
  mount(arena: Arena): Stage<View, Event> | null;
}

export type GameModule<State = unknown, Action = unknown, Event = unknown, View = unknown, Rules = unknown> = GameCore<State, Action, Event, View, Rules> & GameFace<View, Event, Rules>;
