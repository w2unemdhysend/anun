import { describe, expect, it } from 'vitest';
import { Eye } from '../camera/eye';
import { PRESETS } from '../config/sandbox';
import { Gate, WAY_WIDE } from '../hideout/gate';
import { Calls, foremost } from '../hud/foremost';
import { explore, turnOf } from '../hud/map';
import { bring, carve, chosen, reforge, satchel, take } from '../maps/satchel';
import { plainStone, rerollCost, stone } from '../maps/waystones';
import { threats } from '../camera/radar';
import { omen } from '../enemies/omens';
import { perils } from '../hud/perils';
import { aimOf, autoAim } from '../player/aim';
import { Controls, padOf, stickOf, worldly } from '../player/controls';
import { Realm } from '../realm/realm';
import type { Foe } from '../realm/types';
import type { Place } from '../world/plan';
import { hall as flatHall } from './hall';

const hall = (): Place => ({ ...flatHall(12, 12), start: { x: 24, y: 0, z: 24 } });
const make = () => new Realm({ place: hall(), heroes: [{ id: 0, cls: 'ranger', name: 'A', local: true }], seed: 7, mode: 'depths' });

describe('what the player wants', () => {
  it('goes where the camera looks, in both of them', () => {
    // North on the screen is where the eye looks, right is right of it.
    const ahead = worldly(0, 1, Math.PI / 2);
    expect(ahead.x).toBeCloseTo(0);
    expect(ahead.z).toBeCloseTo(1);
    const right = worldly(1, 0, 0);
    expect(right.x).toBeCloseTo(0);
    expect(right.z).toBeCloseTo(1);
  });

  it('keeps a short press until somebody has read it, and gives it out once', () => {
    const c = new Controls();
    c.key('ShiftLeft', true);
    c.key('ShiftLeft', false);
    c.weaves = true;
    c.key('Space', true);
    c.key('Digit3', true);
    const w = c.read();
    expect([w.roll, w.jump, w.element]).toEqual([true, true, 'frost']);
    const next = c.read();
    expect([next.roll, next.jump, next.element]).toEqual([false, false, null]);
  });

  it('does not roll again and again while the key is held', () => {
    const c = new Controls();
    c.key('ShiftLeft', true);
    c.read();
    c.key('ShiftLeft', true);
    expect(c.read().roll).toBe(false);
    c.key('ShiftLeft', false);
    c.key('ShiftLeft', true);
    expect(c.read().roll).toBe(true);
  });

  it('is never faster on a slant', () => {
    const c = new Controls();
    c.key('KeyW', true);
    c.key('KeyD', true);
    const w = c.read();
    expect(Math.hypot(w.x, w.z)).toBeCloseTo(1);
    expect(w.z).toBeGreaterThan(0);
  });

  it('lets a thumb rest in the middle of its stick', () => {
    expect(stickOf(4, 3, 54)).toEqual({ x: 0, z: 0 });
    // Up on the glass is ahead.
    expect(stickOf(0, -80, 54).z).toBeCloseTo(1);
  });

  it('hears a gamepad', () => {
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
    buttons[7] = { pressed: true, touched: true, value: 1 };
    const p = padOf({ axes: [0, -1, 0.8, 0], buttons });
    expect(p.primary).toBe(true);
    expect(p.z).toBeCloseTo(1);
    expect(p.rx).toBeGreaterThan(0.5);
  });
});

describe('the keys of a class', () => {
  const pressed = (weaves: boolean, code: string) => {
    const c = new Controls();
    c.weaves = weaves;
    c.key(code, true);
    const { element, flask, gift, use } = c.read();
    return { element, flask, gift, use };
  };
  const none = { element: null, flask: null, gift: false, use: false };

  it('are five elements for whoever weaves them, and the two flasks for everybody else', () => {
    expect(['fire', 'water', 'frost', 'storm', 'force'].map((element) => ({ ...none, element }))).toEqual([1, 2, 3, 4, 5].map((n) => pressed(true, `Digit${n}`)));
    expect([1, 2, 3].map((n) => pressed(false, `Digit${n}`))).toEqual([{ ...none, flask: 0 }, { ...none, flask: 1 }, none]);
  });
  it('have the flasks and the gift where nobody has to look for them', () => {
    for (const weaves of [true, false]) {
      expect(pressed(weaves, 'KeyR').flask).toBe(0);
      expect(pressed(weaves, 'KeyT').flask).toBe(1);
      expect(pressed(weaves, 'KeyC').gift).toBe(true);
    }
  });
  it('lay a hand on what is near for the page and for the rules at once', () => {
    const c = new Controls();
    const heard: string[] = [];
    c.heard = (tap) => heard.push(tap);
    c.key('KeyE', true);
    expect(heard).toEqual(['use']);
    expect(c.read().use).toBe(true);
    c.key('KeyG', true);
    expect(heard).toEqual(['use', 'auto']);
  });
  it('are all on a gamepad too', () => {
    const pad = (...down: number[]) => ({ axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), touched: false, value: 0 })) });
    expect(padOf(pad(4), false).taps).toEqual(['gift']);
    expect(padOf(pad(12), false).taps).toEqual(['heal']);
    expect([14, 13, 12, 15].map((b) => padOf(pad(b), true).taps[0])).toEqual(['fire', 'water', 'frost', 'storm']);
    // With the shoulder held the cross has what is left.
    expect([14, 13, 12, 15].map((b) => padOf(pad(4, b), true).taps[0])).toEqual(['auto', 'swift', 'heal', 'force']);
    expect(padOf(pad(8), true).taps).toEqual(['gift']);
  });
  it('turn the view with a thumb that strikes, but only behind the shoulder', () => {
    const c = new Controls();
    c.swipe(40, -20);
    expect([c.read().lookX, c.read().lookY]).toEqual([0, 0]);
    c.turning = true;
    c.swipe(40, -20);
    const w = c.read();
    expect(w.lookX).toBeGreaterThan(0.1);
    expect(w.lookY).toBeLessThan(0);
    expect(c.read().lookX).toBe(0);
  });
});

describe('the arm that strikes by itself', () => {
  it('takes the nearest one who is awake and in reach', () => {
    const r = make();
    const h = r.heroes[0]!;
    expect(autoAim(r.place, h, r.foes, 10)).toBeNull();
    r.spawn('bones', 26, 0, 24)!.act = 'sleep';
    expect(autoAim(r.place, h, r.foes, 10)).toBeNull();
    r.spawn('bones', 31, 0, 24);
    const close = r.spawn('bones', 24, 0, 29)!;
    expect(autoAim(r.place, h, r.foes, 10)?.id).toBe(close.id);
    expect(autoAim(r.place, h, r.foes, 3)).toBeNull();
  });
});

describe('the ring around the reticle', () => {
  it('shows a circle that is about to go off behind the hero, and not one that can be seen', () => {
    const r = make();
    const me = r.heroes[0]!;
    const view = { x: me.x, z: me.z, yaw: 0, half: 0.7 };
    omen(r, { x: me.x - 9, y: 0, z: me.z }, { r: 3, long: 1, dmg: 10, by: -1 });
    const [t] = threats(view, perils(r, me));
    expect(t?.strike).toBe(true);
    expect(Math.abs(t!.angle)).toBeCloseTo(Math.PI, 1);
    expect(threats({ ...view, yaw: Math.PI }, perils(r, me))).toEqual([]);
  });
});

describe('the aim', () => {
  const eye = new Eye();
  const near = { u: 0, v: 0 };
  const at = (r: Realm, wish: Parameters<typeof aimOf>[4]) => aimOf(r.place, eye, r.heroes[0]!, r.foes, wish, 1.6);
  eye.update(hall(), { x: 24, y: 0, z: 24, yaw: 0, vx: 0, vz: 0, fast: false }, { x: 24, y: 0, z: 24 }, 0.016, { calm: true, wide: 1.6 });

  it('takes whoever the stick points at, and not whoever stands behind', () => {
    const r = make();
    // From above, right on the screen is north-east in the hall.
    const ahead = r.spawn('bones', 30, 0, 18.6)!;
    r.spawn('bones', 22, 0, 26);
    const a = at(r, { point: null, turn: 0 });
    expect(a.id).toBe(ahead.id);
    expect(a.y).toBeCloseTo(1.85 * 0.6);
  });
  it('takes the nearest one when a thumb only presses the button', () => {
    const r = make();
    r.spawn('bones', 32, 0, 24);
    const close = r.spawn('bones', 20, 0, 24)!;
    expect(at(r, { point: null, turn: null }).id).toBe(close.id);
  });
  it('looks ahead when nobody is there', () => {
    const r = make();
    r.heroes[0]!.yaw = 0;
    const a = at(r, { point: null, turn: null });
    expect(a.id).toBe(-1);
    expect(a.x).toBeGreaterThan(27);
  });
  it('follows the pointer from above', () => {
    const r = make();
    const a = at(r, { point: near, turn: null });
    expect(Math.hypot(a.x - 24, a.z - 24)).toBeLessThan(3);
  });
});

describe('the ways out of the sanctuary', () => {
  const ways = [{ x: 10, y: 0, z: 10 }, { x: 30, y: 0, z: 10 }];
  const inside = { x: 10.3, y: 0, z: 10 };
  const outside = { x: 20, y: 0, z: 20 };
  const run = (g: Gate, seconds: number, at: { x: number; y: number; z: number }[]): number => {
    for (let t = 0; t < seconds; t += 0.05) if (g.step(0.05, at, ways)) return t;
    return -1;
  };

  it('stay shut until they are lit, and need a moment to open', () => {
    const g = new Gate();
    expect(run(g, 3, [inside])).toBe(-1);
    g.lit = true;
    expect(run(g, 0.3, [inside])).toBe(-1);
    expect(run(g, 8, [inside])).toBeGreaterThanOrEqual(0);
  });
  it('do not carry off whoever stood there when they opened: there is time to step out', () => {
    // A master falls in the middle of the hall, and that is where the way home opens.
    const g = new Gate();
    g.lit = true;
    expect(run(g, 4, [inside])).toBe(-1);
    expect(g.left).not.toBeNull();
    run(g, 1, [outside]);
    expect(g.left).toBeNull();
    expect(run(g, 1, [inside])).toBe(0);
  });
  it('take one player at once', () => {
    const g = new Gate();
    g.lit = true;
    run(g, 3, [outside]);
    expect(run(g, 1, [inside])).toBe(0);
  });
  it('wait for friends, but not for ever', () => {
    const g = new Gate();
    g.lit = true;
    run(g, 3, [outside, outside]);
    const t = run(g, 20, [inside, outside]);
    expect(t).toBeGreaterThan(3);
    expect(t).toBeLessThan(7);
  });
  it('go as soon as everybody stands in one, and stop counting when all step back', () => {
    const g = new Gate();
    g.lit = true;
    run(g, 3, [outside, outside]);
    expect(run(g, 1, [inside, { x: 30, y: 0, z: 10.4 }])).toBe(0);
    run(g, 1, [inside, outside]);
    expect(g.left).not.toBeNull();
    run(g, 0.2, [outside, outside]);
    expect(g.left).toBeNull();
  });
  it('are as wide as they look', () => {
    expect(WAY_WIDE).toBeGreaterThan(0.9);
  });
});

describe('the satchel', () => {
  it('is never without a stone', () => {
    const s = satchel(null);
    expect(s.stones).toHaveLength(1);
    expect(s.stones[0]!.tier).toBe(1);
    expect(s.stones[0]!.rarity).toBe('plain');
    expect(take(s, s.stones[0]!.id).stones).toHaveLength(1);
  });
  it('gives a stone away once', () => {
    let s = satchel(null);
    s = { ...s, stones: [stone(5, 3), stone(6, 2)] };
    const after = take(s, 5);
    expect(after.stones.map((q) => q.id)).toEqual([6]);
    expect(chosen(after).id).toBe(6);
  });
  it('carves a plain one for nothing', () => {
    const s = carve(satchel(null), 77);
    expect(s.stones.some((q) => q.id === 77 && q.tier === 1)).toBe(true);
    expect(s.ash).toBe(0);
  });
  it('lays new marks into a stone for ash, and not without it', () => {
    const old = stone(5, 4);
    const poor = { ...satchel(null), stones: [old], ash: rerollCost(old) - 1 };
    expect(reforge(poor, 5, 99)).toBe(poor);
    const rich = reforge({ ...poor, ash: rerollCost(old) + 3 }, 5, 99);
    expect(rich.ash).toBe(3);
    expect(rich.stones[0]).toMatchObject({ id: 99, tier: 4 });
    expect(rich.chosen).toBe(99);
  });
  it('takes home what was found', () => {
    const s = bring(satchel(null), 12, [2, 3], () => 0.5);
    expect(s.ash).toBe(12);
    expect(s.stones.map((q) => q.tier).sort()).toEqual([1, 2, 3]);
  });
  it('makes something of any old scrap in the storage', () => {
    const s = satchel({ ash: -4, stones: [{ seed: 1 }, plainStone(9), 'x'], config: { gravity: 99 }, module: 'arena', cls: 'mage', side: 7 });
    expect(s.ash).toBe(0);
    expect(s.stones.map((q) => q.id)).toEqual([9]);
    expect(s.config.gravity).toBe(1.6);
    expect(s.module).toBe('arena');
    expect(s.cls).toBe('warrior');
    expect(s.side).toBe(1);
    expect(s.auto).toBe(false);
    expect(satchel({ auto: true }).auto).toBe(true);
    expect(satchel(JSON.parse(JSON.stringify({ ...s, config: PRESETS.glass }))).config).toEqual(PRESETS.glass);
  });
});

describe('the map in the corner', () => {
  it('shows only where somebody has been', () => {
    const p = hall();
    const seen = new Uint8Array(p.w * p.d);
    expect(explore(seen, p, 8, 8)).toBe(true);
    expect(seen[2 * p.w + 2]).toBe(1);
    expect(seen[11 * p.w + 11]).toBe(0);
    expect(explore(seen, p, 8, 8)).toBe(false);
  });
  it('has the way ahead at its top', () => {
    // A step ahead on the ground is a step up on the map.
    for (const yaw of [0, 1, -2.4]) {
      const a = turnOf(yaw);
      const [x, z] = [Math.cos(yaw), Math.sin(yaw)];
      expect(x * Math.cos(a) - z * Math.sin(a)).toBeCloseTo(0);
      expect(x * Math.sin(a) + z * Math.cos(a)).toBeCloseTo(-1);
    }
  });
});

describe('whose health stands at the top', () => {
  const foe = (id: number, kind: string, more: object = {}) => ({ id, kind, act: 'walk', hp: 10, max: 10, elite: false, keeper: false, broken: 0, jar: 0.4, ...more }) as unknown as Foe;
  it('is the master, then the keeper, then the champion one aims at', () => {
    const [master, keeper, elite, small] = [foe(1, 'grove'), foe(2, 'knight', { keeper: true, elite: true }), foe(3, 'husk', { elite: true }), foe(4, 'bones')];
    expect(foremost([small, elite, keeper, master], 3)).toBe(master);
    expect(foremost([small, elite, keeper], 3)).toBe(keeper);
    expect(foremost([small, elite], 3)).toBe(elite);
    expect(foremost([small, elite], -1)).toBeNull();
    expect(foremost([small, elite], 4)).toBeNull();
  });
  it('is nobody who sleeps or has fallen', () => {
    expect(foremost([foe(1, 'grove', { act: 'sleep' }), foe(2, 'knight', { keeper: true, hp: 0 })], -1)).toBeNull();
  });
});

describe('what is called out over the fight', () => {
  const near = { x: 0, z: 0 };
  it('says what elements do, close by, and not the same thing twice in a row', () => {
    const c = new Calls();
    const slick = { e: 'react', what: 'slick', x: 2, y: 0, z: 0, r: 2, by: 0 } as const;
    expect(c.hear([slick], near, 0, 1)).toBe('slick');
    expect(c.hear([slick], near, 0, 1.5)).toBeNull();
    expect(c.hear([{ ...slick, x: 60, by: 1 }], near, 0, 9)).toBeNull();
    expect(c.hear([slick], near, 0, 12)).toBe('slick');
  });
  it('takes the most important of them', () => {
    const c = new Calls();
    const at = { x: 1, y: 0, z: 1 };
    expect(c.hear([{ e: 'burst', ...at, r: 3, ails: ['oiled'], by: 0 }, { e: 'break', id: 3, ...at }], near, 0, 1)).toBe('broken');
  });
});
