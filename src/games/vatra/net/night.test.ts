import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Sight } from '../types';
import { pass, Person, STAND, Web, type Way } from './friends';

/** The room together with the real rules: what a guest sees has to be what happens at the host. */

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  // The same night every time. Room codes ask for single bytes and stay random.
  const random = crypto.getRandomValues.bind(crypto);
  vi.spyOn(crypto, 'getRandomValues').mockImplementation((a) => (a instanceof Uint32Array ? a.fill(5) : random(a)));
});
afterEach(() => {
  // Every piece of news could be read.
  expect(console.warn).not.toHaveBeenCalled();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

async function night(...ways: Way[]) {
  const web = new Web();
  const host = new Person('Host', web, undefined);
  await Promise.all([host.session.open('warrior'), pass(100)]);
  const code = host.now.code!;
  const guests = ways.map((way, i) => new Person(`Guest ${i + 1}`, web, undefined, { way }));
  for (const g of guests) {
    await Promise.all([g.session.join(code, 'ranger'), pass(200)]);
    g.session.ready(true);
  }
  await pass(100);
  host.session.start();
  await pass(300);
  return { web, host, guests, code };
}

/** Plays on, and everybody takes the first gift whenever there is one to take. */
async function play(people: Person[], seconds: number): Promise<void> {
  for (let i = 0; i < seconds * 4; i++) {
    await pass(250);
    for (const p of people) if (p.sight?.choice?.taken[p.session.seat] === undefined) p.session.choose(0);
  }
}

const spots = (s: Sight) => s.heroes.map((h) => [h.x, h.z]);
const apart = (a: Sight, b: Sight): number => Math.max(...spots(a).map(([x, z], i) => Math.hypot(x! - spots(b)[i]![0]!, z! - spots(b)[i]![1]!)));

/** What a guest does not see the same way as the host. */
function differs(truth: Sight, seen: Sight): string[] {
  const all: [string, unknown, unknown][] = [
    ['level', truth.level, seen.level],
    ['heroes', truth.heroes.map((h) => [h.id, h.cls, h.name, h.gone, h.gifts]), seen.heroes.map((h) => [h.id, h.cls, h.name, h.gone, h.gifts])],
    ['foes', truth.foes.map((f) => f.id).sort(), seen.foes.map((f) => f.id).sort()],
  ];
  return all.filter(([, a, b]) => JSON.stringify(a) !== JSON.stringify(b)).map(([what]) => what);
}

/** Something always happens, and it takes a moment to reach the guests. So everything has to agree at some moment, and not at every one. */
async function agree(host: Person, guest: Person): Promise<string[]> {
  let still: string[] = [];
  for (let i = 0; i < 60; i++) {
    still = differs(host.sight!, guest.sight!);
    if (!still.length) break;
    await pass(50);
  }
  return still;
}

describe('a night with friends', () => {
  it.each([
    ['good lines', {}, 1.2, 0.3],
    ['a bad mobile line', { loss: 0.1, jitter: 60 }, 1.5, 0.4],
    ['the backup path', { relayed: true }, 2.5, 0.8],
  ] as [string, Way, number, number][])('is the same for everybody over %s', async (_, way, far, late) => {
    const { host, guests } = await night(way, way);
    guests[0]!.input = { ...STAND, x: 0.6, z: 0.4 };
    for (let i = 0; i < 12; i++) {
      await play([host, ...guests], 0.5);
      for (const g of guests) {
        expect(apart(host.sight!, g.sight!)).toBeLessThan(far);
        expect(host.sight!.time - g.sight!.time).toBeLessThan(late);
      }
    }
    guests[0]!.input = STAND;
    await play([host, ...guests], 24);
    expect(host.sight!.time).toBeGreaterThan(15);
    expect(host.sight!.foes.length).toBeGreaterThan(5);
    for (const g of guests) expect(await agree(host, g)).toEqual([]);
  });

  it('gives a hero back with everything it had', async () => {
    const { web, host, guests } = await night({});
    await play([host, ...guests], 25);
    web.lines[0]!.cut();
    await pass(100);
    expect(host.sight!.heroes[1]!.gone).toBe(true);
    const { gifts } = host.sight!.heroes[1]!;
    await pass(1500);
    expect(host.sight!.heroes[1]!.gone).toBe(false);
    expect(guests[0]!.sight!.heroes[1]).toMatchObject({ gone: false, gifts });
    expect(await agree(host, guests[0]!)).toEqual([]);
    guests[0]!.input = { ...STAND, x: 1 };
    const from = host.sight!.heroes[1]!.x;
    await play([host, ...guests], 1);
    expect(host.sight!.heroes[1]!.x).toBeGreaterThan(from + 1.5);
    expect(apart(host.sight!, guests[0]!.sight!)).toBeLessThan(1);
  });
});
