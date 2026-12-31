import { computed, signal } from '@preact/signals';
import { compare, whoOf, type Compared, type Who } from '../../equipment/page';
import { FREEING, hasRoom, isKept, placeFor, salvageOf, thingOf, wornBy } from '../../equipment/stash';
import type { EmberId, Gear, GearRarity, GearSlot } from '../../equipment/types';
import { fits, placesOf } from '../../equipment/bases';
import type { ActionId } from '../../player/binds';
import type { ClassId } from '../../player/classes';
import { freeEmber, keepGear, ledger, ready, salvageAll, salvageGear, setEmber, stripGear, turnRings, wearGear } from '../../progression/live';

/** The five pages under the slim bar, and the key that opens each of them. */
export const PAGES = ['bag', 'skills', 'ways', 'stones', 'home'] as const;
export type PageId = (typeof PAGES)[number];
/** What the bar opens: some of these pages are there already, and which one it is depends on where one stands. */
export type Leaf = PageId | 'altar' | 'book' | 'path';
export const pageOf = (over: string | null): PageId | null => (over === 'altar' ? 'stones' : over === 'book' ? 'home' : over === 'path' ? 'ways' : PAGES.includes(over as PageId) ? (over as PageId) : null);
/** At home the device stands there and so does the book. On the road one has only what one carries. */
export const leafOf = (page: PageId, home: boolean): Leaf => (!home ? page : page === 'stones' ? 'altar' : page === 'home' ? 'book' : page);

/** What is pointed at: a thing in the bag, a place on the body, or one of the embers. */
export type Spot = { bag: number } | { worn: GearSlot } | { ember: EmberId };
/** As it stands on the page, and back. */
export const markOf = (s: Spot): string => ('bag' in s ? `bag:${s.bag}` : 'worn' in s ? `worn:${s.worn}` : `ember:${s.ember}`);
export function spotOf(mark: string | null | undefined): Spot | null {
  const [kind, what = ''] = (mark ?? '').split(':');
  return kind === 'bag' ? { bag: Number(what) } : kind === 'worn' ? { worn: what as GearSlot } : kind === 'ember' ? { ember: what as EmberId } : null;
}
/** Where something was let go. */
export type Target = Spot | 'bag' | 'hero' | null;
export const same = (a: Spot | null, b: Spot | null): boolean => JSON.stringify(a) === JSON.stringify(b);
/** Nothing that is dear goes with one press. */
export type Ask = { what: 'break'; id: number } | { what: 'all'; rarity: GearRarity } | { what: 'set'; id: number; ember: EmberId };
/** What just happened, for the line under the bag. */
export type Said = { what: 'full' | 'kept' | 'worn' | 'hole' | 'poor' | 'none' | 'ember' } | { what: 'only'; id: number } | { what: 'gone'; things: number; ash: number };

/** The keys of this page, by their place. The letters on them are the business of player/keys.ts. */
export const DEEDS = { KeyE: 'act', KeyX: 'break', KeyF: 'keep', KeyR: 'more', KeyZ: 'left', KeyC: 'right' } as const;

/** What the page has to know of the game that is on. */
export interface Owner {
  cls(): ClassId;
  /** Everything a run has given, for the numbers. */
  more(): Partial<Who>;
  sound(what: 'pick' | 'move' | 'back' | 'gift'): void;
  /** Goes to another page of the bar. */
  leaf(page: PageId): void;
  shut(): void;
}

/** What the page of the bag does, whoever presses: mouse, keys, gamepad or thumbs. The pictures of it are in ./Inventory.tsx. */
export class Desk {
  /** `numbers` is only a page of its own where there is no room for them beside the hero. */
  readonly tab = signal<'gear' | 'numbers' | 'run'>('gear');
  readonly spot = signal<Spot | null>(null);
  /** The thing that is pointed at lies open, with everything one can do to it. */
  readonly open = signal(false);
  /** The ember that is held, until it is set into something. */
  readonly held = signal<EmberId | null>(null);
  readonly ask = signal<Ask | null>(null);
  readonly said = signal<(Said & { n: number }) | null>(null);
  /** What is on its way under the mouse. */
  readonly drag = signal<Spot | null>(null);
  /** Which friend is looked at. null: oneself. */
  readonly mate = signal<number | null>(null);
  /** What nobody has looked at yet. */
  readonly fresh = signal<ReadonlySet<number>>(new Set());
  /** How one points at things: it says which keys are named below. */
  readonly by = signal<'mouse' | 'keys' | 'pad' | 'touch'>('mouse');
  private readonly known = new Set<number>();
  private count = 0;
  private read = false;
  private readonly stop: () => void;

  constructor(private readonly o: Owner) {
    this.stop = ledger.subscribe((l) => {
      const own = ready.peek();
      // What was there before the game was opened is not new.
      const first = !this.read;
      if (own) this.read = true;
      for (const w of Object.values(l.gear.worn)) for (const g of Object.values(w ?? {})) if (g) this.known.add(g.id);
      const now = new Set([...this.fresh.peek()].filter((id) => l.gear.bag.some((g) => g.id === id)));
      for (const g of l.gear.bag) {
        if (!this.known.has(g.id) && !first && own) now.add(g.id);
        this.known.add(g.id);
      }
      if (now.size !== this.fresh.peek().size || [...now].some((id) => !this.fresh.peek().has(id))) this.fresh.value = now;
    });
  }
  dispose(): void {
    this.stop();
  }

  /* ------------------------------------------------------------ what is looked at */

  readonly who = computed((): Who => whoOf(ledger.value.gear, this.o.cls(), this.o.more()));
  /** The thing at a spot, if there is one. */
  at(spot: Spot | null): Gear | null {
    const s = ledger.value.gear;
    if (!spot || 'ember' in spot) return null;
    return 'bag' in spot ? (s.bag.find((g) => g.id === spot.bag) ?? null) : (wornBy(s, this.o.cls())[spot.worn] ?? null);
  }
  readonly thing = computed((): Gear | null => this.at(this.spot.value));
  /** What would change with the thing out of the bag on. */
  readonly change = computed((): Compared | null => {
    const spot = this.spot.value;
    const g = this.thing.value;
    return g && spot && 'bag' in spot ? compare(this.who.value, g) : null;
  });

  look(spot: Spot | null): void {
    if (same(spot, this.spot.peek())) return;
    this.spot.value = spot;
    this.open.value = false;
    this.see(spot);
  }
  private see(spot: Spot | null): void {
    if (!spot || !('bag' in spot) || !this.fresh.peek().has(spot.bag)) return;
    const left = new Set(this.fresh.peek());
    left.delete(spot.bag);
    this.fresh.value = left;
  }
  /** Lays the thing open, or shuts it again. */
  more(spot = this.spot.peek()): void {
    if (!spot) return;
    // An empty place has nothing to choose, but it says what belongs there, or why nothing does.
    if (!('ember' in spot) && !this.at(spot)) return void ('worn' in spot && this.look(spot));
    const again = this.open.peek() && same(spot, this.spot.peek());
    if (!same(spot, this.spot.peek())) this.look(spot);
    this.open.value = !again;
    this.o.sound(again ? 'back' : 'pick');
  }

  /* ------------------------------------------------------------ what is done */

  private say(s: Said): void {
    this.said.value = { ...s, n: ++this.count };
  }
  /** What a press means here: put on, take off, or set the ember that is held. */
  act(spot = this.spot.peek()): void {
    if (!spot) return;
    if ('ember' in spot) return this.hold(spot.ember);
    const g = this.at(spot);
    if (!g) return;
    if (this.held.peek()) return this.set(g.id);
    if ('bag' in spot) this.wear(spot.bag);
    else this.strip(spot.worn);
  }
  wear(id: number, slot?: GearSlot): boolean {
    const s = ledger.peek().gear;
    const g = s.bag.find((q) => q.id === id);
    const cls = this.o.cls();
    if (!g) return false;
    if (!fits(cls, g.base)) return this.no({ what: 'only', id });
    const to = slot && placesOf(g.base).includes(slot) ? slot : (placeFor(s, cls, g) ?? undefined);
    if (!wearGear(cls, id, to)) return this.no({ what: 'full' });
    this.done('gift');
    return true;
  }
  strip(slot: GearSlot): boolean {
    const s = ledger.peek().gear;
    const cls = this.o.cls();
    if (!wornBy(s, cls)[slot]) return false;
    if (!hasRoom(s)) return this.no({ what: 'full' });
    if (!stripGear(cls, slot)) return false;
    this.done('pick');
    return true;
  }
  /** Something was let go over something else. */
  drop(spot: Spot, on: Target): void {
    this.drag.value = null;
    if (!on) return;
    if ('ember' in spot) {
      const g = typeof on === 'string' ? null : this.at(on);
      return void (g && this.set(g.id, undefined, spot.ember));
    }
    if ('bag' in spot) return void ((on === 'hero' || (typeof on === 'object' && 'worn' in on)) && this.wear(spot.bag, on === 'hero' ? undefined : on.worn));
    // From one hand to the other.
    if (typeof on === 'object' && 'worn' in on) return void ([spot.worn, on.worn].sort().join() === 'ring1,ring2' && turnRings(this.o.cls()) && this.o.sound('pick'));
    if (on === 'bag' || (typeof on === 'object' && 'bag' in on)) this.strip(spot.worn);
  }
  private no(s: Said): false {
    this.say(s);
    this.o.sound('back');
    return false;
  }
  private done(sound: 'pick' | 'gift'): void {
    this.open.value = false;
    this.ask.value = null;
    this.said.value = null;
    this.o.sound(sound);
  }

  keep(id: number): void {
    const s = ledger.peek().gear;
    if (!s.bag.some((g) => g.id === id)) return;
    keepGear(id, !isKept(s, id));
    this.o.sound('pick');
  }
  /** Out of what one wears nothing is broken up, nor what is marked. What was hard to find is asked about first. */
  breakUp(id: number): void {
    const s = ledger.peek().gear;
    const g = s.bag.find((q) => q.id === id);
    if (!g) return void (thingOf(s, id) && this.no({ what: 'worn' }));
    if (isKept(s, id)) return void this.no({ what: 'kept' });
    if (g.rarity === 'rare' || g.rarity === 'legendary') {
      this.ask.value = { what: 'break', id };
      return this.o.sound('pick');
    }
    this.gone([id]);
  }
  breakAll(rarity: GearRarity): void {
    if (!salvageOf(ledger.peek().gear, rarity).length) return void this.no({ what: 'none' });
    this.ask.value = { what: 'all', rarity };
    this.o.sound('pick');
  }
  private gone(ids: readonly number[]): void {
    const ash = salvageGear(ids);
    this.done('pick');
    if (ash) this.say({ what: 'gone', things: ids.length, ash });
  }

  /** Takes an ember in the hand, or lays it back. */
  hold(id: EmberId): void {
    if (this.held.peek() === id) this.held.value = null;
    else if (!ledger.peek().gear.embers[id]) return void this.no({ what: 'ember' });
    else this.held.value = id;
    this.open.value = false;
    this.o.sound('pick');
  }
  /** Whether what is held could be set in here. */
  takes(g: Gear): boolean {
    return g.sockets.length > 0;
  }
  /** Sets the ember into the first empty socket. Where all of them are full one has to say which one breaks. */
  set(id: number, hole?: number, ember = this.held.peek()): void {
    const g = thingOf(ledger.peek().gear, id);
    if (!g || !ember) return;
    if (!g.sockets.length) return void this.no({ what: 'hole' });
    const free = hole ?? g.sockets.indexOf(null);
    if (free < 0) {
      this.ask.value = { what: 'set', id, ember };
      return this.o.sound('pick');
    }
    if (!setEmber(id, free, ember)) return void this.no({ what: 'ember' });
    this.held.value = null;
    this.done('gift');
  }
  free(id: number, hole: number): void {
    if (ledger.peek().bag.ash < FREEING) return void this.no({ what: 'poor' });
    if (freeEmber(id, hole)) this.o.sound('pick');
  }

  /** Yes, to what was asked. For an ember: which one breaks. */
  yes(hole = 0): void {
    const a = this.ask.peek();
    if (!a) return;
    if (a.what === 'break') this.gone([a.id]);
    else if (a.what === 'set') this.set(a.id, hole, a.ember);
    else {
      const things = salvageOf(ledger.peek().gear, a.rarity).length;
      const ash = salvageAll(a.rarity);
      this.done('pick');
      if (ash) this.say({ what: 'gone', things, ash });
    }
  }

  /* ------------------------------------------------------------ keys and gamepads */

  /** One step back inside of the page. false: there is nothing left to shut but the page. */
  back(): boolean {
    for (const s of [this.ask, this.held, this.mate] as const)
      if (s.peek() !== null) {
        // What was asked about still lies there open.
        s.value = null;
        this.o.sound('back');
        return true;
      }
    if (!this.open.peek()) return false;
    this.open.value = false;
    this.o.sound('back');
    return true;
  }
  /** A key while one of the pages is open. true: it was for this page. */
  key(code: string, page: PageId, binds: Readonly<Record<ActionId, readonly string[]>>, again: boolean): boolean {
    const to = (['bag', 'skills', 'ways', 'stones', 'home'] as const).find((a) => binds[a].includes(code));
    if (to) {
      if (!again) to === page ? this.o.shut() : this.o.leaf(to);
      return true;
    }
    if (page !== 'bag' || !Object.hasOwn(DEEDS, code)) return false;
    const what = DEEDS[code as keyof typeof DEEDS];
    if (what === 'left' || what === 'right') return true;
    if (!again) this.deed(what);
    return true;
  }
  deed(what: 'act' | 'break' | 'keep' | 'more'): void {
    if (this.ask.peek() || this.tab.peek() === 'run') return;
    const spot = this.spot.peek();
    if (what === 'act') return this.act();
    if (what === 'more') return this.more();
    const g = this.at(spot);
    if (!g) return;
    if (what === 'break') this.breakUp(g.id);
    else this.keep(g.id);
  }
  /** The next page of the bar, or the one before. */
  turn(page: PageId, by: 1 | -1): void {
    this.o.leaf(PAGES[(PAGES.indexOf(page) + by + PAGES.length) % PAGES.length]!);
  }

  /** The page is shut: nothing stays in the hand. */
  leave(): void {
    this.spot.value = this.held.value = this.ask.value = this.said.value = null;
    this.mate.value = this.drag.value = null;
    this.open.value = false;
  }
}
