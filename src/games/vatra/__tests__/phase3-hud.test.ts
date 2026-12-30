import { existsSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { nextFocus } from '../../../ui/spatial';
import { artOf, cellOf, SHEET, type EmblemId } from '../hud/emblems/art';
import { CARD_ART } from '../hud/emblems/cards';
import { ITEM_ART } from '../hud/emblems/items';
import { FIXTURES, MARK_ART, MARKS } from '../hud/emblems/signs';
import { layer, TONES } from '../hud/emblems/tones';
import { beside, best, choiceOf, gradeOf, keyed, type Choice } from '../hud/choice';
import { project, type Lens } from '../hud/marks';
import { carried, fold, gradeOfThing } from '../hud/satchel';
import { short } from '../hud/watch';
import { CARD_IDS, CARDS } from '../items/cards';
import type { Offer } from '../items/economy';
import { GRADES, ITEM_IDS, ITEMS, SHARDS, type ItemId } from '../items/items';
import { MODULES, WAYS } from '../modes/modules';
import { SEALS } from '../modes/seals';
import { PASSIVE_IDS } from '../progression/forge';
import { thingsEn, thingsUk } from '../words/items';
import { modesEn, modesUk } from '../words/modes';
import { screenEn } from '../words/screen.en';
import { screenUk } from '../words/screen.uk';
import { BIOMES } from '../world/plan';

function texts(value: unknown, path = ''): [string, string][] {
  if (typeof value === 'string') return [[path, value]];
  if (typeof value === 'function') return [[path, String((value as (...all: unknown[]) => unknown)(3, 5, 2))]];
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, one]) => texts(one, `${path}.${key}`));
}

describe('the words of the screen', () => {
  const pairs = { screen: [screenUk, screenEn], modes: [modesUk, modesEn], things: [thingsUk, thingsEn] } as const;
  for (const [name, [uk, en]] of Object.entries(pairs)) {
    it(`${name}: the same ones in both languages, none is empty`, () => {
      const [a, b] = [texts(uk), texts(en)];
      expect(b.map(([path]) => path)).toEqual(a.map(([path]) => path));
      for (const [path, text] of [...a, ...b]) {
        expect(text.trim(), path).not.toBe('');
        expect(text, path).not.toMatch(/undefined|NaN|\[object/);
      }
    });
    it(`${name}: each in the letters of its language`, () => {
      for (const [path, text] of texts(uk)) {
        expect(text, path).not.toMatch(/[ыэъё'"]/i);
        expect(text.replace(/WASD|Esc|Shift|\.anun|\{\w+\}|\b[A-Z]\b/g, ''), path).not.toMatch(/[a-z]/i);
      }
      for (const [path, text] of texts(en)) expect(text, path).not.toMatch(/[а-яіїєґ]/i);
    });
    it(`${name}: no small pictures from the keyboard`, () => {
      for (const [path, text] of [...texts(uk), ...texts(en)]) expect(text, path).not.toMatch(/\p{Extended_Pictographic}/u);
    });
  }
});

describe('the emblems', () => {
  const all: EmblemId[] = [
    ...ITEM_IDS, ...SHARDS, ...CARD_IDS,
    ...SEALS.map((s) => `seal:${s}` as const), ...MODULES.map((m) => `module:${m}` as const), ...PASSIVE_IDS.map((p) => `passive:${p}` as const),
    ...FIXTURES.map((f) => `fixture:${f}` as const), ...WAYS.map((w) => `way:${w}` as const), ...MARKS.map((m) => `mark:${m}` as const),
  ];
  it('are there for everything that has a name', () => {
    for (const id of all) if (id !== 'mark:none') expect(artOf(id), id).not.toBe(MARK_ART.none);
  });
  it('are sound paths in metals that exist', () => {
    for (const id of all) {
      expect(artOf(id).length, id).toBeGreaterThan(0);
      for (const l of artOf(id).map(layer)) {
        expect(TONES[l.tone], id).toBeDefined();
        expect(l.d, id).toMatch(/^M[\d\s.,MLHVCQSTAZmlhvcqstaz-]+$/);
        expect(l.d, id).not.toMatch(/NaN|undefined/);
      }
    }
  });
  it('no two are the same picture, and no item is called like a card', () => {
    const seen = new Map<string, string>();
    for (const id of all) {
      const art = artOf(id).join('|');
      expect(seen.get(art), id).toBeUndefined();
      seen.set(art, id);
    }
    expect(Object.keys(ITEM_ART).filter((id) => id in CARD_ART)).toEqual([]);
  });
  it('the painted sheet has a square of its own for each', () => {
    expect(SHEET.order.length).toBeLessThanOrEqual(SHEET.cols * SHEET.rows);
    const at = SHEET.order.map((id) => JSON.stringify(cellOf(id)));
    expect(new Set(at).size).toBe(at.length);
    expect(cellOf('steady')).toBeNull();
    expect(cellOf(ITEM_IDS[0])).toEqual({ x: 0, y: 0 });
  });
});

describe('the pictures of the lands', () => {
  it('each has one, and together they are small', () => {
    let sum = 0;
    for (const id of BIOMES) {
      const file = `public/vatra/lands/${id}.webp`;
      expect(existsSync(file), file).toBe(true);
      sum += statSync(file).size;
    }
    expect(sum).toBeLessThan(1_000_000);
  });
});

describe('choosing', () => {
  const offers: Offer[] = [
    { id: 4, seat: 1, of: 'card', list: [CARD_IDS[2], CARD_IDS[3], CARD_IDS[4]], left: 15 },
    { id: 5, seat: 0, of: 'card', list: [CARD_IDS[0], CARD_IDS[1], CARD_IDS[2]], left: 15 },
    { id: 6, seat: 0, of: 'item', list: ['whetstone', 'spurs'], left: 15 },
  ] as Offer[];
  const c = choiceOf(offers, 0, { cards: { [CARD_IDS[1]]: 2 } }, {}, 1) as Choice;
  it('shows the own first offer, what one has of each, and how many wait', () => {
    expect(c).toMatchObject({ id: 5, of: 'card', have: [0, 2, 0], more: 2 });
    expect(choiceOf(offers, 2, { cards: {} }, {})).toBeNull();
    expect(choiceOf(offers.slice(2), 0, { cards: {} }, { spurs: 4 })).toMatchObject({ of: 'item', have: [0, 4], more: 0 });
  });
  it('hears the keys 1 to 3 and nothing else, and 0 only where one may refuse', () => {
    expect(['Digit1', 'Digit3', 'Numpad2', 'Digit4', 'Digit0', 'KeyE'].map((k) => keyed(c, k))).toEqual([0, 2, 1, null, null, null]);
    expect(keyed({ ...c, of: 'scrap' }, 'Digit0')).toBe(-1);
  });
  it('goes around the end, and begins at the rarest', () => {
    expect([beside(c, 0, -1), beside(c, 2, 1), beside(c, 0, 1)]).toEqual([2, 0, 1]);
    const ember = CARD_IDS.find((id) => CARDS[id].grade === 'gold' || CARDS[id].grade === 'ember')!, iron = CARD_IDS.find((id) => CARDS[id].grade === 'iron')!;
    expect(best({ ...c, list: [iron, ember, iron] })).toBe(1);
    expect(gradeOf('item', 'whetstone')).toBe(ITEMS.whetstone.grade);
  });
  it('the arrows find the card beside and the button below', () => {
    const box = (x: number, y: number, w = 200, h = 260) => ({ x, y, w, h });
    const all = [box(100, 100), box(320, 100), box(540, 100), box(320, 400, 200, 44)];
    expect(nextFocus(all, 0, 'right')).toBe(1);
    expect(nextFocus(all, 2, 'left')).toBe(1);
    expect(nextFocus(all, 1, 'down')).toBe(3);
    expect(nextFocus(all, 3, 'up')).toBe(1);
  });
});

describe('what is carried', () => {
  it('lies in the order of its worth, and the row says how many are missing', () => {
    const bag = Object.fromEntries(ITEM_IDS.map((id, i) => [id, i % 3])) as Partial<Record<ItemId, number>>;
    const all = carried(bag);
    expect(all.length).toBe(ITEM_IDS.filter((_, i) => i % 3).length);
    const worth = all.map(([id]) => GRADES.indexOf(ITEMS[id].grade));
    expect(worth).toEqual([...worth].sort((a, b) => b - a));
    const { shown, rest } = fold(all, 6);
    expect(shown.length).toBe(5);
    expect(shown.length + rest).toBe(all.length);
    expect(fold(all.slice(0, 6), 6)).toEqual({ shown: all.slice(0, 6), rest: 0 });
    expect(SHARDS.map(gradeOfThing)).toEqual([...GRADES]);
  });
  it('large numbers stay short', () => {
    expect([0, 999, 9999, 12_345].map(short)).toEqual(['0', '999', '9999', '12k']);
  });
});

describe('signs over the world', () => {
  const rim = { t: 40, r: 40, b: 120, l: 40 };
  const lens: Lens = { at: { x: 0, y: 2, z: 0 }, way: { x: 1, y: 0, z: 0 }, fov: 60, w: 1000, h: 600 };
  it('stand where the thing is seen', () => {
    const p = project(lens, { x: 10, y: 2, z: 0 }, rim);
    expect(p).toMatchObject({ x: 500, y: 300, out: false });
    expect(project(lens, { x: 10, y: 2, z: 2 }, rim).x).toBeGreaterThan(500);
    expect(project(lens, { x: 10, y: 3, z: 0 }, rim).y).toBeLessThan(300);
  });
  it('go to the rim when it is not, and point there', () => {
    for (const q of [{ x: -10, y: 2, z: 3 }, { x: 1, y: 2, z: -30 }, { x: 0.01, y: 2, z: 0 }, { x: 5, y: 60, z: 0 }, { x: 0, y: 2, z: 0 }]) {
      const p = project(lens, q, rim);
      expect(p.out).toBe(true);
      expect(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.turn)).toBe(true);
      expect(p.x).toBeGreaterThanOrEqual(rim.l - 0.01);
      expect(p.x).toBeLessThanOrEqual(1000 - rim.r + 0.01);
      expect(p.y).toBeGreaterThanOrEqual(rim.t - 0.01);
      expect(p.y).toBeLessThanOrEqual(600 - rim.b + 0.01);
    }
    expect(project(lens, { x: 1, y: 2, z: 30 }, rim).x).toBeGreaterThan(900);
    expect(project(lens, { x: 1, y: 2, z: -30 }, rim).x).toBeLessThan(100);
  });
});
