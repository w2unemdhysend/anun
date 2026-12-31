import type { PathId } from '../classes/paths';
import type { Ail, Ailing } from '../combat/ails';
import type { Now, Sign, Way } from '../modes/course';
import type { Affix } from '../enemies/champions';
import type { CardId, Cards } from '../items/cards';
import type { Offer, Stand } from '../items/economy';
import type { Gain, ItemId, ShardId } from '../items/items';
import type { Boons } from '../progression/forge';
import type { GearLook, Loot, Worn } from '../equipment/types';
import type { Body } from '../physics/body';
import type { Handling } from '../player/binds';
import type { ClassId } from '../player/classes';
import type { Moves, Slot } from '../player/moves';
import type { Brew, Element } from '../player/weave';
import type { Spot } from '../world/plan';
import type { FateNow } from '../modes/fate';
import type { WeatherId } from '../world/weather';

/** What a player wants in one step. Directions are those of the world: the camera has been taken into account already. */
export interface Input {
  x: number;
  z: number;
  /** Where the hero aims. */
  aim: Spot;
  primary: boolean;
  heavy: boolean;
  special: boolean;
  sprint: boolean;
  /** Pressed just now. */
  roll: boolean;
  jump: boolean;
  element: Element | null;
  flask: 0 | 1 | null;
  /** The gift of the class, and a hand laid on whatever one stands in front of. */
  gift: boolean;
  use: boolean;
  /** The jump is still held down, and so is the key that is only for climbing. */
  held: boolean;
  climb: boolean;
  /** What the player has chosen in the settings: when a hero takes hold of an edge by itself, and where a dodge goes (player/binds.ts). */
  climbs: Handling['climbs'];
  dodges: Handling['dodges'];
}
export const IDLE = (aim: Spot): Input => ({ x: 0, z: 0, aim, primary: false, heavy: false, special: false, sprint: false, roll: false, jump: false, element: null, flask: null, gift: false, use: false, held: false, climb: false, climbs: 'jump', dodges: 'walk' });

/** Where it was one step ago, so that a picture can be drawn between two steps. */
export interface Drawn {
  ox: number;
  oy: number;
  oz: number;
}

export interface Hero extends Body, Drawn {
  id: number;
  cls: ClassId;
  name: string;
  yaw: number;
  aim: Spot;
  m: Moves;
  hp: number;
  max: number;
  /** Goes before the health does, and fades. */
  shield: number;
  cool: Record<Exclude<Slot, 'primary'>, number>;
  /** Chosen in the middle of a run, and kept. */
  path: PathId | null;
  /** What the gift of the class lives on, 0 to 1. For how many seconds it still works, and how many until the next one. */
  gauge: number;
  gift: number;
  rest: number;
  /** So long the beam still stands, and how long it has fed on the last element. */
  ray: number;
  fed: number;
  /** How much longer the blade has grown, 0 to 1. */
  grown: number;
  weave: Element[];
  /** How many elements can be woven in, 0 to 3. */
  sparks: number;
  flasks: [number, number];
  heal: number;
  swift: number;
  /** Stands still for a blink after a heavy blow. */
  hold: number;
  /** Dead: so long ago. */
  down: number;
  /** How far a friend is with raising this hero, 0 to 1, and whether they would rather not wait for one. */
  raise: number;
  begs: boolean;
  /** How long this hero takes to raise somebody, 1 as everybody. */
  help: number;
  /** What was bought at home. */
  bought: Boons;
  sprinting: boolean;
  /** Where the feet were safe, and where nobody was near. */
  safe: Spot;
  camp: Spot;
  kills: number;
  dealt: number;
  /** A counter of blows, so that a sword swings the other way every second time. */
  swing: number;
  /** Played in this browser. The others only move here as they are told. */
  local: boolean;
  gone: boolean;
  /** Cards taken with every level, and what they and the satchel give together, made anew in every step. */
  cards: Cards;
  boon: Gain;
  /** Nothing hurts for so long: somebody is choosing a card. */
  ward: number;
  /** What this hero wears, how that looks to everybody, and how heavy it is. */
  worn: Worn;
  dress: GearLook;
}

/** The common dead, the champions' own kinds, the masters of a place, and the dummy. */
export type FoeKind = 'bones' | 'husk' | 'crawler' | 'stalker' | 'archer' | 'mara' | 'sentinel' | 'knight' | 'morok' | 'warden' | 'colossus' | 'grove' | 'herald' | 'regent' | 'dummy'
  | 'hound' | 'bat' | 'spider' | 'puff' | 'wisp' | 'lancer' | 'drowned' | 'censer' | 'thorn' | 'glass' | 'scarab' | 'dancer' | 'ogre' | 'stag' | 'serpent' | 'ringer';
/**
 * dive: it is under the ground, and nobody can reach it. daze: a wall has ended its run, and it lies there. climb: up a wall to where a
 * hero stands. `t` is 0 at its foot and `long` on top.
 */
export type FoeAct = 'sleep' | 'walk' | 'wind' | 'hit' | 'rest' | 'dash' | 'rise' | 'dive' | 'daze' | 'climb';
export interface Foe extends Body, Drawn {
  id: number;
  kind: FoeKind;
  yaw: number;
  hp: number;
  max: number;
  dmg: number;
  speed: number;
  act: FoeAct;
  /** Seconds in it, and how many it lasts. */
  t: number;
  long: number;
  /** Which of its blows. */
  mode: number;
  /** Where the blow goes. */
  tx: number;
  ty: number;
  tz: number;
  target: number;
  elite: boolean;
  room: number;
  hold: number;
  burn: number;
  burning: number;
  ail: Ailing;
  /** Steam in the eyes: it cannot shoot. */
  blind: number;
  /** How full the stagger is, 0 to 1, and how long it lies broken. */
  jar: number;
  broken: number;
  affix: Affix | null;
  /** Time until the affix does its own thing again. */
  pulse: number;
  /** It keeps the middle of the way. */
  keeper: boolean;
  /** Time until the next blow. */
  rest: number;
  home: Spot | null;
  /** Seconds since something hit it. */
  still: number;
  by: number;
  /** Where it walks now, how long it keeps to that, and on which side it goes around. */
  gx: number;
  gz: number;
  gt: number;
  side: number;
  /** Where it was at the last look, how far it has wanted to go since then, and how many looks in a row it got nowhere. */
  lx: number;
  lz: number;
  way: number;
  hung: number;
  /** Whom this blow has hit already. */
  met: number[];
  /** A shield in front of it: up while this is above zero, 1 is whole. Below zero: seconds until it is raised again. */
  guard: number;
  /** Goes before the health does, and who has laid it on. */
  veil: number;
  veiler: number;
  /** Faster than usual for so many seconds. */
  haste: number;
  /** Who has raised it, -1: nobody. Such a one leaves nothing behind. */
  raised: number;
  /** What its kind has to remember from step to step: a count, and two times. See realm/habits. */
  n: number;
  q: number;
  k: number;
  /** The place where it wants to be can simply be walked to, when it looked last. */
  open: boolean;
  /** Where it is going to be all at once, or where it would like to stand. */
  to: Spot | null;
}

/**
 * skull: seeks. slug: brass out of a launcher. stone: the sphere of a gravimancer. snare: a trap on its way to the ground.
 * web, venom, glass, spear and rock come from the dead. A rock only shows what the circle on the ground says: it hits nobody on its way.
 */
export type Look = 'arrow' | 'bolt' | 'heavy' | 'knife' | 'bottle' | 'bomb' | 'fireball' | 'deadarrow' | 'orb' | 'shard' | 'skull' | 'slug' | 'stone' | 'snare' | 'spray' | 'web' | 'venom' | 'glass' | 'spear' | 'rock';
export interface Shot extends Spot, Drawn {
  id: number;
  /** The seat of a hero, or -1 for the dead. */
  by: number;
  look: Look;
  vx: number;
  vy: number;
  vz: number;
  r: number;
  dmg: number;
  push: number;
  up: number;
  pierce: number;
  blast: number;
  /** How much of the gravity it feels. */
  fall: number;
  life: number;
  brew: Brew | null;
  /** Whom it follows: a hero for the dead, one of the dead for a hero. -1: nobody. */
  home: number;
  met: number[];
  heavy: boolean;
  /** How often it still comes off a wall. */
  bounce: number;
  /** What it lays on whoever it hits, and whether it sets off what others have laid on. */
  ail: Ail | null;
  det: boolean;
  /** Out of a guard: what lies in the satchel does nothing for it. */
  tool?: boolean;
  /** Out of a climb, a kick, a slide or a dash: a sure critical one. */
  sure?: boolean;
  /** Only to be looked at: whether it hits is decided elsewhere. */
  ghost: boolean;
}

/**
 * Ground, or air close to it, that is something else for a while. well: pulls everybody in. stasis: shots hang in it.
 * rift: two beams have crossed here, and it is about to go up. web: threads that hold back whoever walks through them. root: holds
 * whoever stands in it, but one can roll out.
 */
export type ZoneKind = 'fire' | 'light' | 'cold' | 'oil' | 'water' | 'steam' | 'spore' | 'well' | 'stasis' | 'rift' | 'web' | 'root';
export interface Zone extends Spot {
  id: number;
  kind: ZoneKind;
  /** The path of its hero makes more of it. */
  more: boolean;
  r: number;
  t: number;
  long: number;
  dps: number;
  heal: number;
  by: number;
  tick: number;
}
/** What a hero has set up. guard: shoots by itself. snare: waits for a foot. wall: ice that stands in the way. */
export interface Work extends Spot {
  id: number;
  kind: 'guard' | 'snare' | 'wall';
  by: number;
  yaw: number;
  hp: number;
  t: number;
  long: number;
  /** Time until the next shot. */
  cool: number;
  brew: Brew | null;
}
/**
 * Danger that everybody can see coming. disc: something comes down there when the time is up. wave: a ring that begins to
 * run outwards when the time is up, `fast` metres a second, as far as `r`. line: the same along a line in the direction `yaw`,
 * `half` metres wide to each side. spot: hurts nobody, it only shows where somebody is going to stand.
 */
export interface Omen extends Spot {
  id: number;
  shape: 'disc' | 'wave' | 'line' | 'spot';
  hue: 'cold' | 'fire' | 'spore' | 'arcane' | 'force' | 'water' | 'storm';
  r: number;
  t: number;
  long: number;
  fast: number;
  dmg: number;
  push: number;
  up: number;
  yaw: number;
  half: number;
  leaves: 'fire' | 'cold' | 'water' | 'spore' | 'oil' | 'web' | 'root' | null;
  /** Whose it is, and whether it goes along with them. */
  by: number;
  tied: boolean;
  met: number[];
}
/** What a beam is made of. */
export type Ray = 'fire' | 'water' | 'oil' | 'frost' | 'storm' | 'force' | 'light';
export interface Beam {
  /** Whose it is: a seat, and ten more for the mirror clone beside it. */
  id: number;
  el: Ray;
  from: Spot;
  to: Spot;
}
/** The curse one can wake at a shrine. */
export interface Shrine extends Spot {
  /** Nobody has touched it, it is on, it is won, it is lost. */
  state: 'idle' | 'on' | 'won' | 'lost';
  /** Seconds that are left of it, and how long nobody has been near. */
  left: number;
  away: number;
}
export interface Barrel extends Body, Drawn {
  id: number;
  /** Seconds until it goes up, -1 while nobody has touched it. */
  fuse: number;
  by: number;
  home: Spot;
}
/** A chest stays where it is until somebody opens it. Its number is how good it is, from 1 to 3. Souls fly to whoever is nearest. */
export type DropKind = 'globe' | 'ash' | 'stone' | 'chest' | 'soul';
export interface Drop extends Spot, Drawn {
  id: number;
  kind: DropKind;
  n: number;
  vy: number;
  t: number;
}

/** Which colour something has that goes up. */
export type Glow = 'fire' | 'cold' | 'light' | 'steam' | 'slam' | 'oil' | 'wind' | 'storm' | 'force' | 'blood' | 'spore' | 'water' | 'arcane';
/** slick: water has frozen over. cascade: lightning runs through it. steam: fire has met it. blaze: oil, spores or dry brush have caught fire. */
export type Reaction = 'slick' | 'cascade' | 'steam' | 'blaze';

/** What has happened, for the picture, the sound and everybody on the line. */
export type News =
  | { e: 'act'; by: number; slot: Slot; yaw: number; long: number }
  | { e: 'swing'; by: number; x: number; y: number; z: number; yaw: number; reach: number; half: number; heavy: boolean; swing: number }
  | { e: 'shot'; s: Shot }
  | { e: 'gone'; id: number; by: number; x: number; y: number; z: number }
  | { e: 'hit'; x: number; y: number; z: number; n: number; by: number; how: 'hit' | 'crit' | 'splat' | 'burn' | 'bowl'; id: number }
  | { e: 'splat'; x: number; y: number; z: number; nx: number; nz: number; speed: number }
  | { e: 'die'; id: number; kind: FoeKind; x: number; y: number; z: number; yaw: number; vx: number; vy: number; vz: number; elite: boolean; by: number }
  | { e: 'boom'; x: number; y: number; z: number; r: number; how: Glow; by: number }
  | { e: 'chain'; pts: Spot[]; by: number }
  | { e: 'nova'; x: number; y: number; z: number; r: number; how: Glow; by: number }
  | { e: 'pad'; x: number; y: number; z: number; by: number }
  | { e: 'roll'; by: number; x: number; y: number; z: number; dx: number; dz: number }
  | { e: 'jump'; by: number; x: number; y: number; z: number }
  | { e: 'land'; by: number; x: number; y: number; z: number; speed: number }
  | { e: 'hurt'; id: number; n: number; x: number; z: number }
  | { e: 'fall'; id: number }
  /** Up again. `by`: the friend who has raised them on the spot, -1: a life of the party has brought them back. */
  | { e: 'wake'; id: number; by: number }
  | { e: 'pit'; x: number; y: number; z: number }
  | { e: 'urn'; i: number; by: number }
  /** One more barrel stands there, or one has gone up. */
  | { e: 'keg'; id: number; x: number; y: number; z: number; on: boolean }
  | { e: 'spark'; by: number; el: Element }
  | { e: 'flask'; by: number; which: 0 | 1 }
  | { e: 'level'; n: number }
  | { e: 'drop'; d: Drop }
  | { e: 'got'; id: number; kind: DropKind; n: number; x: number; y: number; z: number; by: number }
  | { e: 'gate'; shut: boolean }
  | { e: 'boss'; phase: number }
  | { e: 'end'; won: boolean }
  | { e: 'wind'; id: number }
  /** A shield or a shell has stopped a blow. The way it came from, and whether the shield is down now. */
  | { e: 'block'; id: number; x: number; y: number; z: number; dx: number; dz: number; down: boolean }
  | { e: 'ice'; x: number; y: number; z: number; r: number; by: number }
  | { e: 'zone'; z: Zone }
  | { e: 'unzone'; id: number }
  /** What was laid on somebody goes off. */
  | { e: 'burst'; x: number; y: number; z: number; r: number; ails: Ail[]; by: number }
  /** The stagger is full: somebody big goes down on a knee. */
  | { e: 'break'; id: number; x: number; y: number; z: number }
  | { e: 'react'; what: Reaction; x: number; y: number; z: number; r: number; by: number }
  /** Two beams have met for long enough. */
  | { e: 'cross'; x: number; y: number; z: number }
  | { e: 'omen'; o: Omen }
  | { e: 'work'; w: Work }
  | { e: 'unwork'; id: number; broken: boolean }
  | { e: 'pod'; i: number }
  /** Dry brush: 1 it burns, 2 it is gone. */
  | { e: 'brush'; i: number; s: number }
  | { e: 'bounce'; id: number; by: number; x: number; y: number; z: number; vx: number; vy: number; vz: number }
  | { e: 'gift'; by: number; on: boolean }
  /** Straight through everybody, at once. */
  | { e: 'rail'; by: number; x: number; y: number; z: number; tx: number; ty: number; tz: number; how: Glow }
  | { e: 'hurl'; by: number; x: number; y: number; z: number; dx: number; dz: number }
  /** An item has come into the satchel, or gone out of it instead of a hero. */
  | { e: 'item'; id: ItemId; n: 1 | -1; by: number; how: 'chest' | 'shop' | 'gift' | 'spent'; x: number; y: number; z: number }
  | { e: 'print'; i: number; by: number; from: ItemId | ShardId; to: ItemId }
  | { e: 'scrap'; by: number; from: ItemId; to: ShardId }
  /** Somebody may choose, has chosen, and has a card more. */
  | { e: 'offer'; o: Offer }
  | { e: 'picked'; id: number }
  | { e: 'card'; by: number; id: CardId }
  /** What is left after something was paid for. */
  | { e: 'souls'; n: number; keys: number }
  /** Number i is used up. Something new stands there. */
  | { e: 'fixture'; i: number; by: number }
  | { e: 'stand'; f: Stand }
  | { e: 'shrine'; s: Shrine['state'] }
  /** The stone with the two ways has come up. */
  | { e: 'altar'; x: number; y: number; z: number }
  | { e: 'path'; by: number; path: PathId }
  /** The portals that stand open now: all of them, every time. */
  | { e: 'ways'; list: Way[] }
  /** How it is with the goal of this module, and one word about something that has just begun. */
  | { e: 'mode'; now: Now }
  | { e: 'sign'; what: Sign; n: number }
  /** The dead have found something. */
  | { e: 'evolve'; id: ItemId }
  /* Parkour. Pulls itself up from where it is to `t`. */
  | { e: 'climb'; by: number; x: number; y: number; z: number; tx: number; ty: number; tz: number; long: number }
  | { e: 'kick'; by: number; x: number; y: number; z: number; nx: number; nz: number }
  | { e: 'dash'; by: number; x: number; y: number; z: number; dx: number; dz: number }
  /** A dodge that goes downhill has become a slide. */
  | { e: 'slide'; by: number; x: number; y: number; z: number; dx: number; dz: number }
  /** Has come straight down out of the height `high`, and hits everybody within r. */
  | { e: 'plunge'; by: number; x: number; y: number; z: number; r: number; high: number }
  /** The sure critical blow after a climb, a kick, a slide or a dash begins. */
  | { e: 'flow'; by: number; x: number; y: number; z: number }
  /** Ends somebody who is broken. `duo`: two at once. */
  | { e: 'finish'; by: number; id: number; x: number; y: number; z: number; long: number; duo: boolean }
  /** `by` is thrown up: by the friend `from`, or a chain pulls them (-1). */
  | { e: 'launch'; by: number; from: number; x: number; y: number; z: number; how: 'shield' | 'field' | 'chain' }
  /* The place: a secret wall is down, a hanging fire falls (1) and has landed (2), somebody has let a chain down. */
  | { e: 'secret'; i: number; by: number }
  | { e: 'hanging'; i: number; by: number; s: number }
  | { e: 'lift'; i: number; by: number }
  /* Gear on the ground, and who has taken it. */
  | { e: 'loot'; l: Loot }
  | { e: 'taken'; id: number; by: number }
  | { e: 'dress'; by: number; look: string }
  /* Living world: the weather turns, a card of the Deck of Chaos lies open for so many seconds, something happens on the road. */
  | { e: 'weather'; id: WeatherId }
  | { e: 'flip'; card: ChaosCard; long: number }
  | { e: 'event'; what: DriftEvent; s: 'begins' | 'won' | 'lost'; x: number; y: number; z: number }
  /** All of it at once, for the other end of the line. */
  | { e: 'fate'; now: FateNow };
/** Two more of the strong, light as a feather, everything ready again at once, and a storm of all the elements. */
export type ChaosCard = 'plus' | 'reverse' | 'skip' | 'wild';
export type DriftEvent = 'runner' | 'beacon';
export type Phase = 'haven' | 'seek' | 'boss' | 'won' | 'lost';
