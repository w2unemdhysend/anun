import { signal } from '@preact/signals';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BASE_IDS } from '../equipment/bases';
import { places } from '../equipment/page';
import { ashOf, empty, FREEING, PLACES, put, wear, type Stash } from '../equipment/stash';
import { EMBERS, SLOTS, type Gear, type GearRarity } from '../equipment/types';
import { BINDS } from '../player/binds';
import { DEEDS, Desk, leafOf, markOf, pageOf, PAGES, spotOf, type PageId } from '../ui/inventory/desk';
import { ledger, ready } from '../progression/live';
import type { ClassId } from '../player/classes';
import { bagEn } from '../words/bag.en';
import { bagUk } from '../words/bag.uk';
import { nextFocus } from '../../../ui/spatial';

vi.hoisted(() => {
  const all = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => all.get(k) ?? null, setItem: (k: string, v: string) => void all.set(k, v), removeItem: (k: string) => void all.delete(k) } });
  Object.assign(globalThis, { document: { documentElement: { lang: 'en' }, addEventListener: () => {} }, matchMedia: () => ({ matches: false, addEventListener: () => {} }), addEventListener: () => {}, removeEventListener: () => {} });
});

let made = 5000;
const thing = (base: string, rarity: GearRarity = 'common', more: Partial<Gear> = {}): Gear => ({ id: ++made, base, rarity, tier: 4, rolls: {}, sockets: [], ...more });
const own = ledger.peek();
const lay = (gear: Stash, ash = 100): void => void (ledger.value = { ...ledger.peek(), gear, bag: { ...ledger.peek().bag, ash } });
const gear = (): Stash => ledger.peek().gear;

function desk(cls: ClassId = 'warrior') {
  const told: string[] = [];
  const who = signal(cls);
  const d = new Desk({ cls: () => who.value, more: () => ({}), sound: () => {}, leaf: (p) => told.push(p), shut: () => told.push('shut') });
  return { d, told, who };
}

describe('the page of the bag', () => {
  beforeEach(() => {
    ready.value = true;
    lay(empty());
  });
  afterEach(() => void (ledger.value = own));

  it('puts on, takes off and swaps', () => {
    const [a, b] = [thing('sallet'), thing('greathelm', 'rare')];
    lay([a, b].reduce(put, empty()));
    const { d } = desk();
    d.look({ bag: a.id });
    d.act();
    expect(gear().worn.warrior?.head?.id).toBe(a.id);
    d.wear(b.id);
    expect(gear().worn.warrior?.head?.id).toBe(b.id);
    expect(gear().bag.map((g) => g.id)).toEqual([a.id]);
    d.act({ worn: 'head' });
    expect(gear().worn.warrior?.head).toBeUndefined();
    expect(gear().bag).toHaveLength(2);
  });
  it('says why nothing happens: a thing of another class, a bag that is full', () => {
    const bow = thing('ranger-plain');
    lay(put(empty(), bow));
    const { d } = desk();
    d.act({ bag: bow.id });
    expect(d.said.peek()).toMatchObject({ what: 'only', id: bow.id });
    const helm = thing('sallet');
    let s = wear(put(empty(), helm), 'warrior', helm.id);
    for (let i = 0; i < PLACES; i++) s = put(s, thing('ironring'));
    lay(s);
    d.act({ worn: 'head' });
    expect(d.said.peek()).toMatchObject({ what: 'full' });
    expect(gear().worn.warrior?.head?.id).toBe(helm.id);
  });
  it('a ring goes onto the hand it is dropped on', () => {
    const ring = thing('ironring');
    lay(put(empty(), ring));
    desk().d.wear(ring.id, 'ring2');
    expect(gear().worn.warrior?.ring2?.id).toBe(ring.id);
  });

  it('breaks up what is common at once, asks for what is rare, and never touches what is kept or worn', () => {
    const [plain, rare, dear, worn] = [thing('hood'), thing('hood', 'rare'), thing('hood'), thing('sallet')];
    let s = [plain, rare, dear, worn].reduce(put, empty());
    s = wear(s, 'warrior', worn.id);
    lay({ ...s, kept: [dear.id] }, 0);
    const { d } = desk();
    for (const g of [plain, rare, dear, worn]) d.breakUp(g.id);
    expect(gear().bag.map((g) => g.id)).toEqual([rare.id, dear.id]);
    expect(ledger.peek().bag.ash).toBe(ashOf(plain));
    d.ask.value = null;
    d.breakUp(rare.id);
    expect(d.ask.peek()).toEqual({ what: 'break', id: rare.id });
    expect(d.back()).toBe(true);
    expect(gear().bag).toHaveLength(2);
    d.breakUp(rare.id);
    d.yes();
    expect(gear().bag.map((g) => g.id)).toEqual([dear.id]);
    expect(gear().worn.warrior?.head?.id).toBe(worn.id);
  });
  it('breaking up all of a rarity always asks, and leaves what is marked', () => {
    const all = Array.from({ length: 5 }, () => thing('hood'));
    const blue = thing('hood', 'magic');
    lay({ ...[...all, blue].reduce(put, empty()), kept: [all[2]!.id] }, 0);
    const { d } = desk();
    d.breakAll('common');
    expect(gear().bag).toHaveLength(6);
    d.yes();
    expect(gear().bag.map((g) => g.id)).toEqual([all[2]!.id, blue.id]);
    expect(ledger.peek().bag.ash).toBe(4 * ashOf(all[0]!));
    expect(d.said.peek()).toMatchObject({ what: 'gone', things: 4 });
    d.breakAll('common');
    expect(d.ask.peek()).toBeNull();
    expect(d.said.peek()).toMatchObject({ what: 'none' });
  });

  it('an ember is taken in the hand and set into the next thing, and only a full thing asks which one breaks', () => {
    const [two, none] = [thing('hood', 'rare', { sockets: ['pyre', null] }), thing('hood')];
    lay({ ...[two, none].reduce(put, empty()), embers: { storm: 2, pyre: 0 } });
    const { d } = desk();
    d.act({ ember: 'pyre' });
    expect(d.held.peek()).toBeNull();
    d.act({ ember: 'storm' });
    expect(d.held.peek()).toBe('storm');
    d.act({ bag: none.id });
    expect(d.said.peek()).toMatchObject({ what: 'hole' });
    d.act({ bag: two.id });
    expect(gear().bag[0]!.sockets).toEqual(['pyre', 'storm']);
    expect(d.held.peek()).toBeNull();
    d.act({ ember: 'storm' });
    d.act({ bag: two.id });
    expect(d.ask.peek()).toMatchObject({ what: 'set', id: two.id });
    expect(gear().embers.storm).toBe(1);
    d.yes(0);
    expect(gear().bag[0]!.sockets).toEqual(['storm', 'storm']);
    expect(gear().embers.storm).toBe(0);
  });
  it('taking an ember out costs ash', () => {
    const g = thing('hood', 'rare', { sockets: ['pyre'] });
    lay(put(empty(), g), FREEING - 1);
    const { d } = desk();
    d.free(g.id, 0);
    expect(d.said.peek()).toMatchObject({ what: 'poor' });
    lay(gear(), FREEING);
    d.free(g.id, 0);
    expect(gear().embers.pyre).toBe(1);
    expect(ledger.peek().bag.ash).toBe(0);
  });

  it('shows what gets better with the thing under the pointer, and nothing for what is worn', () => {
    const [weak, good] = [thing('sallet'), thing('greathelm', 'magic', { tier: 9 })];
    lay(wear([weak, good].reduce(put, empty()), 'warrior', weak.id));
    const { d } = desk();
    d.look({ bag: good.id });
    expect(d.change.value!.lines.find((l) => l.id === 'armour')!.by).toBeGreaterThan(0);
    d.look({ worn: 'head' });
    expect(d.thing.value!.id).toBe(weak.id);
    expect(d.change.value).toBeNull();
  });
  it('the off hand is put away while both hands are busy', () => {
    const [shield, blade] = [thing('buckler'), thing('warrior-blade')];
    let s = [shield, blade].reduce(put, empty());
    s = wear(wear(s, 'warrior', shield.id), 'warrior', blade.id);
    expect(places(s.worn.warrior!, 'warrior').find((p) => p.slot === 'off')).toMatchObject({ gear: { id: shield.id }, shut: 'hands' });
  });

  it('a press on an empty place only tells of it, on a thing it lays the thing open', () => {
    const { d } = desk();
    d.more({ worn: 'off' });
    expect([d.spot.value, d.open.value]).toEqual([{ worn: 'off' }, false]);
    lay(put(empty(), thing(BASE_IDS.find((b) => /ring/.test(b))!, 'magic')));
    const [it] = gear().bag;
    d.more({ bag: it!.id });
    expect([d.spot.value, d.open.value]).toEqual([{ bag: it!.id }, true]);
    d.more({ bag: it!.id });
    expect(d.open.value).toBe(false);
  });

  it('only what came after the start is new, until somebody looks at it', () => {
    const old = thing('hood');
    lay(put(empty(), old));
    const { d } = desk();
    expect(d.fresh.peek().size).toBe(0);
    const now = thing('hood');
    lay(put(gear(), now));
    expect([...d.fresh.peek()]).toEqual([now.id]);
    d.look({ bag: now.id });
    expect(d.fresh.peek().size).toBe(0);
    // Taking something off does not make it new.
    d.wear(now.id);
    d.strip('head');
    expect(d.fresh.peek().size).toBe(0);
    d.dispose();
  });
  it('things can be carried: onto a place, onto the hero, back into the bag, a ring to the other hand, an ember into a thing', () => {
    const [helm, ring] = [thing('sallet', 'rare', { sockets: [null] }), thing('ironring')];
    lay({ ...[helm, ring].reduce(put, empty()), embers: { pyre: 1 } });
    const { d } = desk();
    d.drop({ bag: helm.id }, { worn: 'belt' });
    expect(gear().worn.warrior?.head?.id).toBe(helm.id);
    d.drop({ bag: ring.id }, 'hero');
    d.drop({ worn: 'ring1' }, { worn: 'ring2' });
    expect([gear().worn.warrior?.ring1, gear().worn.warrior?.ring2?.id]).toEqual([undefined, ring.id]);
    d.drop({ ember: 'pyre' }, { worn: 'head' });
    expect(gear().worn.warrior?.head?.sockets).toEqual(['pyre']);
    d.drop({ worn: 'head' }, 'bag');
    d.drop({ worn: 'ring2' }, null);
    expect(gear().bag.map((g) => g.id)).toEqual([helm.id]);
    for (const s of [{ bag: 12 }, { worn: 'ring2' }, { ember: 'gravi' }] as const) expect(spotOf(markOf(s))).toEqual(s);
    expect(spotOf(null)).toBeNull();
  });
  it('one step back shuts what is on top: the question, the ember, the friend, the thing', () => {
    const g = thing('hood', 'rare', { sockets: [null] });
    lay({ ...put(empty(), g), embers: { pyre: 1 } });
    const { d } = desk();
    d.more({ bag: g.id });
    d.breakUp(g.id);
    expect([d.open.peek(), d.ask.peek() !== null]).toEqual([true, true]);
    expect([d.back(), d.ask.peek(), d.open.peek()]).toEqual([true, null, true]);
    expect([d.back(), d.open.peek()]).toEqual([true, false]);
    expect(d.back()).toBe(false);
  });

  it('keys: pages open pages, the key of the open one shuts it, letters work on the thing', () => {
    const binds = BINDS;
    const g = thing('hood');
    lay(put(empty(), g));
    const { d, told } = desk();
    const at = (p: PageId): string => binds[p][0]!;
    d.key(at('skills'), 'bag', binds, false);
    d.key(at('home'), 'skills', binds, false);
    d.key(at('home'), 'skills', binds, true);
    d.key(at('bag'), 'bag', binds, false);
    expect(told).toEqual(['skills', 'home', 'shut']);
    d.look({ bag: g.id });
    expect(d.key('KeyF', 'bag', binds, false)).toBe(true);
    expect(gear().kept).toEqual([g.id]);
    d.key('KeyX', 'bag', binds, false);
    expect(gear().bag).toHaveLength(1);
    d.key('KeyF', 'bag', binds, false);
    d.key('KeyX', 'bag', binds, true);
    expect(gear().bag).toHaveLength(1);
    d.key('KeyE', 'bag', binds, false);
    expect(gear().worn.warrior?.head?.id).toBe(g.id);
    expect(d.key('KeyX', 'skills', binds, false)).toBe(false);
    expect(Object.keys(DEEDS).filter((k) => PAGES.some((p) => binds[p].includes(k)))).toEqual([]);
  });
  it('the bar goes around, and at home it opens the altar and the book', () => {
    const { d, told } = desk();
    d.turn('bag', -1);
    d.turn('home', 1);
    d.turn('ways', 1);
    expect(told).toEqual(['home', 'bag', 'stones']);
    expect(PAGES.map((p) => leafOf(p, true))).toEqual(['bag', 'skills', 'ways', 'altar', 'book']);
    expect(PAGES.map((p) => leafOf(p, false))).toEqual([...PAGES]);
    expect(['altar', 'book', 'path', 'pause', null].map(pageOf)).toEqual(['stones', 'home', 'ways', null, null]);
  });
});

describe('with arrows and a stick', () => {
  /** Where things stand on the page, as measured in a window of 1280x720. */
  const column = (what: string, n: number, x: number, y: number) => Array.from({ length: n }, (_, i) => ({ what: `${what}${i}`, x, y: y + i * 85, w: 58, h: 58 }));
  const page = [
    ...column('left', 5, 320, 124), ...column('right', 6, 729, 82),
    { what: 'gear', x: 834, y: 78, w: 112, h: 32 }, { what: 'run', x: 966, y: 78, w: 138, h: 32 }, { what: 'shut', x: 1207, y: 74, w: 32, h: 32 },
    { what: 'sort', x: 833, y: 116, w: 170, h: 30 }, ...[0, 1, 2, 3].map((i) => ({ what: `burn${i}`, x: 1040 + i * 48, y: 116, w: 43, h: 30 })),
    ...Array.from({ length: 38 }, (_, i) => ({ what: `bag${i}`, x: 833 + (i % 8) * 51, y: 158 + Math.floor(i / 8) * 51, w: 47, h: 47 })),
    ...[0, 1, 2, 3, 4].map((i) => ({ what: `ember${i}`, x: 833 + i * 50, y: 625, w: 44, h: 44 })),
  ];
  const go = (from: string, dir: 'left' | 'right' | 'up' | 'down') => page[nextFocus(page, page.findIndex((p) => p.what === from), dir)]!.what;

  it('goes along the row, over to the hero and back', () => {
    expect(go('bag0', 'right')).toBe('bag1');
    expect(go('bag1', 'down')).toBe('bag9');
    expect(go('bag0', 'left')).toMatch(/^right/);
    expect(go('right2', 'right')).toMatch(/^bag/);
    expect(go('right2', 'left')).toMatch(/^left/);
    expect(go('left1', 'down')).toBe('left2');
    expect(go('bag33', 'down')).toMatch(/^ember/);
  });
  it('gets everywhere', () => {
    const seen = new Set(['bag0']);
    for (const at of seen) for (const dir of ['left', 'right', 'up', 'down'] as const) seen.add(go(at, dir));
    expect(page.filter((p) => !seen.has(p.what))).toEqual([]);
  });
});

describe('drawn things', () => {
  it('there is a picture for every base, every ember and every empty place, and they are not the same', async () => {
    const { EMBER_ART, GEAR_ART, pictureOf, SLOT_ART } = await import('../ui/inventory/art');
    expect(Object.keys(GEAR_ART).sort()).toEqual([...BASE_IDS].sort());
    expect(Object.keys(EMBER_ART).sort()).toEqual([...EMBERS].sort());
    expect(Object.keys(SLOT_ART).sort()).toEqual([...SLOTS].sort());
    const all = BASE_IDS.map((id) => pictureOf(id));
    expect(new Set(all).size).toBe(all.length);
    for (const p of all) expect(p).not.toMatch(/NaN|undefined/);
    // All of them together are light enough to be made while the page opens.
    expect(all.join('').length).toBeLessThan(330_000);
  });
});

describe('words of the pages', () => {
  /** Most of them are given a number, one is given a word. */
  const say = (f: (...a: unknown[]) => unknown, name: string): string => String(name === 'resist' ? f('X') : f(3, 5));
  const flat = (o: unknown, name = ''): string[] => (typeof o === 'string' ? [o] : typeof o === 'function' ? [say(o as never, name)] : Object.entries(o as object).flatMap(([k, v]) => flat(v, k)));
  it('both languages say the same number of things, in letters of their own', () => {
    const [en, uk] = [flat(bagEn), flat(bagUk)];
    expect(uk).toHaveLength(en.length);
    for (const s of en) expect(s).not.toMatch(/[а-яіїєґ]/i);
    for (const s of uk) expect(s).not.toMatch(/[ыэъё']|ючи[йх]|ачи[йх]/i);
  });
});
