import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cardKey, linesOf } from '../hud/choice';
import { explore } from '../hud/map';
import { worst } from '../hud/ring';
import { fold } from '../hud/satchel';
import { amounts, deedOf, fallOf, flows, heftOf, slots } from '../hud/state';
import { BINDS } from '../player/binds';
import { HIGH } from '../player/parkourCombat';
import { haul } from '../realm/masonry';
import { moves } from '../player/moves';
import type { Realm } from '../realm/realm';
import type { Foe, Hero } from '../realm/types';
import { blank, FLOOR } from '../world/plan';
import { screenEn } from '../words/screen.en';
import { screenUk } from '../words/screen.uk';

const field = () => {
  const p = blank('crypts', 12, 12);
  p.kind.fill(FLOOR);
  p.high.fill(20);
  return p;
};
const hero = (o: Partial<Hero> = {}): Hero => ({ id: 0, cls: 'warrior', x: 10, y: 0, z: 10, down: 0, gone: false, stun: 0, sure: false, grounded: true, m: moves(), dress: { look: {}, ember: {}, weight: 'heavy' }, ...o }) as unknown as Hero;
const foe = (o: Partial<Foe> = {}): Foe => ({ id: 5, kind: 'knight', x: 11.6, y: 0, z: 10, r: 0.6, h: 2, hp: 50, max: 100, broken: 2, ...o }) as unknown as Foe;
const realm = (h: Hero, foes: Foe[] = [], more: object = {}): Realm => ({ time: 3, place: field(), foes, heroes: [h], ...more }) as unknown as Realm;

describe('choosing by keys', () => {
  it('goes to the side, takes, and still knows the numbers', () => {
    expect(['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight', 'KeyE', 'Enter', 'Digit1', 'Numpad3', 'Digit4', 'KeyW'].map((k) => cardKey(3, k, BINDS, true))).toEqual([{ by: -1 }, { by: 1 }, { by: -1 }, { by: 1 }, 'take', 'take', { take: 0 }, { take: 2 }, null, null]);
  });
  it('leaves the feet and the hand alone while the fight goes on', () => {
    expect(['KeyA', 'KeyD', 'KeyE'].map((k) => cardKey(3, k, BINDS, false))).toEqual([null, null, null]);
    expect(['ArrowLeft', 'Enter', 'Digit2'].map((k) => cardKey(3, k, BINDS, false))).toEqual([{ by: -1 }, 'take', { take: 1 }]);
  });
  it('goes by the keys the player has chosen', () => {
    const own = { ...BINDS, left: ['KeyJ'], right: ['KeyL'], use: ['KeyU'] };
    expect(['KeyJ', 'KeyL', 'KeyU', 'KeyA', 'KeyE'].map((k) => cardKey(2, k, own, true))).toEqual([{ by: -1 }, { by: 1 }, 'take', null, null]);
  });
  it('refuses only where one may', () => {
    expect(cardKey(3, 'Digit0', BINDS, true)).toBe(null);
    expect(cardKey(3, 'Digit0', BINDS, true, true)).toEqual({ take: -1 });
  });
});

describe('the lines of a card', () => {
  it('are its sentences, three at most, without full stops', () => {
    expect(linesOf('Шкода більша на 1,2%')).toEqual(['Шкода більша на 1,2%']);
    expect(linesOf('Поруч стоїть двійник. Де два промені схрещені, усе вибухає.')).toEqual(['Поруч стоїть двійник', 'Де два промені схрещені, усе вибухає']);
    expect(linesOf('One. Two costs 2.5 s. Three. Four.')).toEqual(['One', 'Two costs 2.5 s', 'Three. Four']);
  });
});

describe('what the hand can do', () => {
  it('ends somebody who is broken and near', () => {
    const h = hero();
    expect(deedOf(realm(h, [foe()]), h)).toMatchObject({ what: 'finish', at: { x: 11.6 } });
    expect(deedOf(realm(h, [foe({ broken: 0 })]), h)).toBe(null);
    expect(deedOf(realm(h, [foe({ x: 16 })]), h)).toBe(null);
    expect(deedOf(realm(hero({ down: 1 }), [foe()]), hero({ down: 1 }))).toBe(null);
  });
  it('says so when a friend is at it already', () => {
    const h = hero();
    const o = hero({ id: 1, x: 12 });
    o.m.finish = { t: 0.1, long: 0.5, foe: 5, duo: false };
    const r = realm(h, [foe()]);
    r.heroes.push(o);
    expect(deedOf(r, h)?.what).toBe('duo');
  });
  it('lets a chain down from above, and is pulled up by it from below', () => {
    const p = field();
    p.lifts.push({ x: 11, y: 0, z: 10, to: { x: 13, y: 7.6, z: 10 } });
    const below = hero();
    const above = hero({ x: 13, y: 7.6 });
    const r = realm(above, [], { place: p, auth: true, tell: () => {} });
    expect(deedOf(r, below)).toBe(null);
    expect(deedOf(r, above)).toMatchObject({ what: 'lower', at: { x: 13 } });
    haul(r, above);
    expect(deedOf(r, below)).toMatchObject({ what: 'chain', at: { x: 11 } });
    expect(deedOf(r, hero({ x: 16 }))).toBe(null);
  });
});

describe('height and flow', () => {
  it('tells a height only where a plunge counts', () => {
    const at = (y: number, more: Partial<Hero> = {}) => {
      const h = hero({ y, grounded: false, ...more });
      return fallOf(realm(h), h);
    };
    expect(at(HIGH - 0.3)).toBe(0);
    expect(at(5.4)).toBe(5);
    expect(at(5.4, { grounded: true })).toBe(0);
    const h = hero({ y: 3, grounded: false });
    h.m.plunge = 9.2;
    expect(fallOf(realm(h), h)).toBe(9);
  });
  it('shows the sure blow for as long as it is there', () => {
    const h = hero();
    expect(flows(h)).toBe(false);
    h.m.flow = 0.8;
    expect(flows(h)).toBe(true);
    expect(flows(hero({ down: 2, m: { ...moves(), flow: 1 } }))).toBe(false);
  });
});

describe('numbers', () => {
  it('are grouped as the language does it', () => {
    expect(amounts(1420, 'en')).toBe('1,420');
    expect(amounts(1420, 'uk')).toBe('1\u202f420');
    expect(amounts(86.4, 'uk')).toBe('87');
    expect(amounts(0.2, 'en')).toBe('1');
    expect(amounts(-3, 'en')).toBe('0');
    expect(amounts(1234567, 'en')).toBe('1,234,567');
  });
  it('show as many charges as there are', () => {
    expect(slots(3, 0)).toBe(3);
    expect(slots(3, 2)).toBe(5);
  });
  it('know how heavy somebody is', () => {
    expect(heftOf(hero())).toBe('heavy');
  });
});

describe('the corner with the map and the relics', () => {
  it('keeps a secret room to itself until somebody stands in it', () => {
    const p = field();
    p.room[2 * p.w + 4] = -2;
    const seen = new Uint8Array(p.w * p.d);
    explore(seen, p, 3 * 4 - 1, 2 * 4 + 1);
    expect(seen[2 * p.w + 3]).toBe(1);
    expect(seen[2 * p.w + 4]).toBe(0);
    explore(seen, p, 4 * 4 + 1, 2 * 4 + 1);
    expect(seen[2 * p.w + 4]).toBe(1);
  });
  it('shows all that fits, and says how many more there are', () => {
    const all = (['fang', 'owl', 'coil', 'prism', 'gear', 'cinder'] as const).map((id) => [id, 1] as const);
    expect(fold(all, 10)).toEqual({ shown: all, rest: 0 });
    expect(fold(all, 5)).toEqual({ shown: all.slice(0, 4), rest: 2 });
  });
});

describe('the line of danger', () => {
  const at = (id: number, angle: number, heat: number, strike: boolean) => ({ id, angle, heat, strike });
  it('stands for whoever strikes, before anybody who is only near', () => {
    expect(worst([])).toBe(null);
    expect(worst([at(1, 2, 0.45, false), at(2, -2, 0.3, true)])?.id).toBe(2);
    expect(worst([at(1, 2, 0.6, true), at(2, -2, 0.9, true)])?.id).toBe(2);
  });
  it('has a second one only from quite another side', () => {
    const all = [at(1, 3, 0.9, true), at(2, -3, 0.8, true), at(3, 1.6, 0.7, true)];
    // 3 and -3 are neighbours at the back of the ring.
    expect(worst(all, worst(all))?.id).toBe(3);
  });
});

describe('the words of the fight', () => {
  const keys = (v: object, path = ''): string[] => Object.entries(v).flatMap(([k, one]) => (one && typeof one === 'object' && !Array.isArray(one) ? keys(one as object, `${path}.${k}`) : [`${path}.${k}`]));
  it('are the same in both languages', () => {
    expect(keys(screenEn)).toEqual(keys(screenUk));
  });
  it('are short where they stand in the middle of a fight', () => {
    for (const w of [screenUk, screenEn]) for (const s of [w.fight.finish, w.fight.duo, w.fight.chain, w.fight.lower]) expect(s.length, s).toBeLessThan(18);
  });
});

describe('the shared look', () => {
  const css = readFileSync('src/games/vatra/hud/iron.css', 'utf8');
  const colour = (name: string): number[] => {
    const hex = new RegExp(`--ir-${name}: #([0-9a-f]{6})`).exec(css)?.[1] ?? '';
    return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  };
  const light = ([r, g, b]: number[]): number => [r!, g!, b!].map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i]!, 0);
  const contrast = (a: number[], b: number[]): number => {
    const [x, y] = [light(a), light(b)].sort((p, q) => q - p) as [number, number];
    return (x + 0.05) / (y + 0.05);
  };
  it('can be read on a plate, with snow behind it too', () => {
    // A plate lets 14 percent through at its thinnest.
    const over = colour('black').map((v) => v * 0.86 + 240 * 0.14);
    for (const name of ['bone', 'brass', 'dim', 'amber']) expect(contrast(colour(name), over), name).toBeGreaterThan(4.5);
  });
});
