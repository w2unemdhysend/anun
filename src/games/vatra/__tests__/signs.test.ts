import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { AFFIXES } from '../enemies/champions';
import { AILS, type Ail } from '../combat/ails';
import { PATH_IDS } from '../classes/paths';
import { CLASSES } from '../player/classes';
import { FOES, KINDS } from '../realm/kinds';
import { crew } from '../stage/crew';
import { type Count, rise, settle } from '../stage/fx';
import { affixNo, AFFIX, AIL, capsOf, curtainOf, gauged, grand, PATH, ROCK, SIGN, signsOf } from '../stage/signs';
import { BiomeRegistry } from '../world/biomes/registry';
import { dig } from '../world/dig';
import { BIOMES } from '../world/plan';

const common = { kind: 'bones', elite: false, keeper: false, affix: null } as const;
const champion = { ...common, elite: true, affix: AFFIXES[0]! };

describe('how much is drawn', () => {
  it('grows with the device and never runs out of room for a fight', () => {
    const tiers = [70, 200, 360, 620, 1000].map(capsOf);
    expect(tiers.map((c) => c.stamps)).toEqual([12, 24, 40, 64, 96]);
    for (let i = 1; i < tiers.length; i++) for (const k of ['veils', 'rays', 'flames', 'puffs'] as const) expect(tiers[i]![k]).toBeGreaterThan(tiers[i - 1]![k]);
    // Four heroes of whom each has a beam and a clone with one: the plainest beam is one strand, water needs three.
    expect(tiers[0]!.rays).toBeGreaterThanOrEqual(8);
  });
});

describe('danger', () => {
  it('has a curtain only when it comes from somebody big', () => {
    const arc = { mark: 'arc', does: 'swing', half: 0.9 } as const;
    expect(curtainOf(common, arc)).toBeNull();
    expect(curtainOf(champion, arc)).toBe('arc');
    expect(curtainOf({ ...common, keeper: true }, { ...arc, mark: 'lane' })).toBe('lane');
    expect(curtainOf({ ...common, kind: 'morok' }, { ...arc, mark: 'ring' })).toBe('ring');
  });
  it('is a ring once an arc goes all the way around, and leaves waves to themselves', () => {
    expect(curtainOf(champion, { mark: 'arc', does: 'swing', half: Math.PI })).toBe('ring');
    expect(curtainOf(champion, { mark: 'ring', does: 'wave', half: 0 })).toBeNull();
    expect(curtainOf(champion, { mark: 'none', does: 'swing', half: 0.9 })).toBeNull();
  });
  it('is shown for every marked blow of every foe', () => {
    for (const kind of KINDS) for (const b of FOES[kind].blows) if (b.mark !== 'none' && b.does !== 'wave') expect(curtainOf({ ...champion, kind }, b)).not.toBeNull();
  });
});

describe('heads', () => {
  it('tell who can be broken', () => {
    expect(grand(common)).toBe(false);
    expect(grand(champion)).toBe(true);
    expect(gauged(champion)).toBe(true);
    expect(gauged({ ...common, kind: 'dummy' })).toBe(false);
  });
  it('carry one sign for each thing that is on somebody', () => {
    const out: Ail[] = [];
    const none = Object.fromEntries(AILS.map((a) => [a, 0])) as Record<Ail, number>;
    const at = (o: Partial<Record<Ail, number>>) => signsOf({ ...none, ...o } as Parameters<typeof signsOf>[0], out);
    expect(at({})).toBe(0);
    expect(at({ chilled: 2, wet: 1 })).toBe(2);
    expect(out.slice(0, 2).sort()).toEqual(['chilled', 'wet']);
    expect(at(Object.fromEntries(AILS.map((a) => [a, 1])))).toBe(AILS.length);
  });
  it('have signs and colours that nobody can mix up', () => {
    expect(new Set(Object.values(SIGN)).size).toBe(AILS.length + AFFIXES.length);
    for (const set of [AIL, AFFIX]) expect(new Set(Object.values(set).map(String)).size).toBe(Object.keys(set).length);
    expect(AFFIXES.map(affixNo)).toEqual(AFFIXES.map((_, i) => i));
  });
});

describe('paths and lands', () => {
  it('gives every path a look of its own', () => {
    const all = Object.keys(PATH);
    expect(all).toHaveLength(16);
    expect(all.sort()).toEqual([...PATH_IDS].sort());
    expect(new Set(Object.values(PATH).map((p) => p.tint.join())).size).toBe(16);
    expect(new Set(Object.values(PATH).map((p) => [p.hue.join(), p.rune, p.sheds].join())).size).toBe(16);
  });
  it('knows what the stone of every land breaks into', () => {
    for (const b of BIOMES) expect(ROCK[b]).toHaveLength(3);
  });
});

describe('who has to be loaded', () => {
  it('waits only for heroes and asks for everybody the land can send', () => {
    for (const id of BIOMES) {
      const p = dig({ biome: id, tier: 5, seed: 1227 });
      const all = crew(p, ['warrior', 'weaver']);
      expect(all.filter((e) => !e.may).map((e) => e.name).sort()).toEqual(['warrior', 'weaver']);
      const names = all.map((e) => e.name);
      expect(new Set(names).size).toBe(names.length);
      if (p.boss) expect(names).toContain(BiomeRegistry[id].boss);
      for (const e of all) expect(e.most).toBeGreaterThan(0);
    }
  });
  it('knows every class', () => {
    const p = dig({ biome: 'crypts', tier: 1, seed: 7 });
    expect(crew(p, CLASSES).filter((e) => !e.may)).toHaveLength(CLASSES.length);
  });
});

describe('numbers over a body', () => {
  // Five blows in half a second, the body flies up, and somebody else is hit right beside it.
  const blows = [
    { at: 0, text: '4', x: 0, y: 1.8, size: 0.2 }, { at: 0.1, text: '22', x: 0, y: 1.8, size: 0.3 }, { at: 0.1, text: '40!', x: 0, y: 1.8, size: 0.42 },
    { at: 0.25, text: '33', x: 0.3, y: 2.6, size: 0.3 }, { at: 0.3, text: '18', x: 1.4, y: 1.8, size: 0.3 }, { at: 0.45, text: '10', x: 0.3, y: 3, size: 0.2 },
  ];
  it.each([['from above', [9, 15, 9]], ['from behind the shoulder', [0.5, 2.4, 7]]] as const)('never lie on each other, seen %s', (_, [ex, ey, ez]) => {
    const camera = new PerspectiveCamera(45, 16 / 9, 0.1, 100);
    camera.position.set(ex, ey, ez);
    camera.lookAt(0, 1.4, 0);
    camera.updateMatrixWorld();
    const list: Count[] = [];
    const born: number[] = [];
    const zoom = (c: { x: number; y: number }): number => 0.45 + Math.hypot(c.x - ex, c.y - ey, ez) * 0.055;
    for (let now = 0; now < 1; now += 1 / 60) {
      list.forEach((c, i) => (c.age = now - born[i]!));
      for (const b of blows) {
        if (b.at > now || born.length > blows.indexOf(b)) continue;
        const [aside, lift] = settle({ ...b, z: 0 }, list, list.length, { x: ex, y: ey, z: ez }, zoom(b));
        list.push({ ...b, z: 0, age: 0, hue: [1, 1, 1], aside, lift });
        born.push(now);
      }
      const seen = list.filter((c) => c.age < 0.75).map((c) => {
        const eye = new Vector3(c.x, c.y + 0.5 + rise(c.age) + c.lift, c.z).applyMatrix4(camera.matrixWorldInverse);
        const s = c.size * zoom(c);
        return { text: c.text, x: (eye.x + c.aside * s) / -eye.z, y: eye.y / -eye.z, w: (c.text.length * 0.5 * s) / -eye.z, h: (0.6 * s) / -eye.z };
      });
      for (const a of seen) for (const b of seen) if (a !== b) expect(Math.abs(a.x - b.x) > a.w + b.w || Math.abs(a.y - b.y) > a.h + b.h, `${a.text} on ${b.text} at ${now.toFixed(2)}`).toBe(true);
    }
    expect(list).toHaveLength(blows.length);
  });
});
