import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Link } from '../../../net/adapter';
import type { Choice, Deed, Input, Limits, Sight } from '../types';
import { pass, Person, STAND, Web, type Way } from './friends';
import type { Copy, Makers, Rules } from './side';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/* ------------------------------------------------------------ rules that fit on a page */

const nothing = (): Sight => ({ phase: 'play', time: 0, fire: 1, fireR: 9, level: 1, xp: 0, need: 5, heroes: [], foes: [], souls: [], drops: [], shots: [], zones: [], braziers: [], choice: null, outcome: null });

interface FakeRules extends Rules {
  readonly made: { limits: Limits; heroes: { id: number; cls: string; name: string }[] };
  readonly inputs: Partial<Record<number, Input>>[];
  readonly places: number[][];
  readonly missing: Set<number>;
  readonly steps: number[];
}

function stage() {
  const nights: FakeRules[] = [];
  const makers: Makers = {
    night: (made) => {
      const missing = new Set<number>();
      const happened: Deed[] = [];
      const world: FakeRules = {
        ...nothing(),
        made,
        inputs: [],
        places: [],
        steps: [],
        missing,
        step(dt, inputs) {
          world.time += dt;
          world.steps.push(dt);
          world.inputs.push(inputs);
          happened.push({ type: 'level' });
        },
        place: (...a) => void world.places.push(a.map(Number)) === undefined,
        take: (hero, index) => void (world.choice!.taken[hero] = index),
        gone: (hero, gone) => void (gone ? missing.add(hero) : missing.delete(hero)),
        deeds: () => happened.splice(0),
      };
      nights.push(world);
      const sure = () => ({ choice: world.choice && { ...world.choice, taken: { ...world.choice.taken } } });
      return {
        world,
        post: () => {
          let told = '';
          return {
            quick: () => [new Float64Array([world.time]).buffer, new Float64Array([world.time]).buffer],
            sure: () => {
              const text = JSON.stringify(sure());
              if (text === told) return null;
              told = text;
              return JSON.parse(text);
            },
            whole: () => ({ ...sure(), level: 7 }),
          };
        },
      };
    },
    copy: (seat): Copy => {
      const spot = { x: seat, z: 0, face: 0, moving: false };
      const sight: Copy = {
        ...nothing(),
        time: -1,
        quick: (b) => void (sight.time = Math.max(sight.time, new Float64Array(b)[0]!)),
        sure: (d) => void Object.assign(sight, d),
        step: (dt, input) => void ((spot.x += input.x * dt), (spot.moving = input.x !== 0)),
        deeds: () => [],
        here: () => spot,
      };
      return sight;
    },
  };
  return { makers, nights, get night() { return nights.at(-1)!; } };
}

async function table(names: string[], ways: Way[] = []) {
  const web = new Web();
  const play = stage();
  const host = new Person('Host', web, play.makers);
  await Promise.all([host.session.open('warrior'), pass(100)]);
  const code = host.now.code!;
  const guests = names.map((n, i) => new Person(n, web, play.makers, { way: ways[i] }));
  for (const g of guests) await Promise.all([g.session.join(code, 'ranger'), pass(200)]);
  return { web, play, host, guests, code };
}

async function match(names: string[], ways: Way[] = []) {
  const t = await table(names, ways);
  t.guests.forEach((g) => g.session.ready(true));
  await pass(100);
  t.host.session.start();
  await pass(200);
  return t;
}

/* ------------------------------------------------------------ */

describe('alone', () => {
  it('goes straight into a match, without any network', async () => {
    const play = stage();
    const me = new Person('Ann', { adapter: () => { throw new Error('no network'); } } as unknown as Web, play.makers);
    me.session.solo('cleric');
    expect(me.now).toMatchObject({ stage: 'match', code: null, host: true, paused: false, away: false, trouble: null });
    expect(me.now.members).toMatchObject([{ name: 'Ann', seat: 0, cls: 'cleric', host: true, here: true, way: 'self' }]);
    me.input = { x: 1, z: 0, aim: 0.5, act: true };
    await pass(1000);
    expect(play.night.time).toBeCloseTo(1, 1);
    expect(play.night.inputs.at(-1)).toEqual({ 0: me.input });
    expect(me.sight).toBe(play.night);
    expect(me.session.deeds().length).toBeGreaterThan(0);
  });

  it('stops for as long as the player wants, and stands still without frames', async () => {
    const play = stage();
    const me = new Person('Ann', new Web(), play.makers);
    me.session.solo('cleric');
    await pass(500);
    me.session.pause(true);
    const { time } = play.night;
    await pass(5000);
    expect([play.night.time, me.now.paused]).toEqual([time, true]);
    expect(me.sight).toBe(play.night);
    me.session.pause(false);
    me.looking = false;
    await pass(5000);
    expect(play.night.time).toBe(time);
  });

  it('pauses when the tab is hidden, and waits for the player after that', async () => {
    const page = Object.assign(new EventTarget(), { hidden: false });
    vi.stubGlobal('document', page);
    vi.stubGlobal('window', new EventTarget());
    const me = new Person('Ann', new Web(), stage().makers);
    me.session.solo('cleric');
    page.hidden = true;
    page.dispatchEvent(new Event('visibilitychange'));
    expect(me.now.paused).toBe(true);
    page.hidden = false;
    page.dispatchEvent(new Event('visibilitychange'));
    expect(me.now.paused).toBe(true);
  });

  it('never catches up with more than a quarter of a second', () => {
    const play = stage();
    const me = new Person('Ann', new Web(), play.makers);
    me.session.solo('ranger');
    me.session.frame(30, STAND);
    expect(play.night.time).toBe(0.25);
  });

  it('begins a new night with another hero', () => {
    const play = stage();
    const me = new Person('Ann', new Web(), play.makers);
    me.session.solo('ranger');
    me.session.pick('warlock');
    me.session.again();
    expect(play.nights).toHaveLength(2);
    expect(play.night.made.heroes).toEqual([{ id: 0, cls: 'warlock', name: 'Ann' }]);
    expect(me.now.stage).toBe('match');
  });
});

describe('a room', () => {
  it('lives from the first friend to the way back into the lobby', async () => {
    const { host, guests, play, code } = await table(['Ann', 'Bob', 'Cid']);
    const [ann, bob] = guests as [Person, Person, Person];
    expect(code).toMatch(/^[A-Z2-9]{6}$/);
    expect(ann.now).toMatchObject({ stage: 'lobby', code, host: false, trouble: null });
    expect(ann.session.seat).toBe(1);
    expect(bob.people).toEqual(['0 Host ready', '1 Ann', '2 Bob', '3 Cid']);
    expect(host.now.members.map((m) => m.way)).toEqual(['self', 'direct', 'direct', 'direct']);
    expect(ann.now.members.map((m) => m.way)).toEqual(['direct', 'self', 'direct', 'direct']);

    ann.session.pick('cleric');
    expect(ann.now.members[1]!.cls).toBe('cleric');
    guests.slice(0, 2).forEach((g) => g.session.ready(true));
    await pass(100);
    expect(bob.now.members[1]).toMatchObject({ cls: 'cleric', ready: true });
    host.session.start();
    expect(host.now.stage).toBe('lobby');
    guests[2]!.session.ready(true);
    ann.session.start();
    await pass(100);
    expect(host.now.stage).toBe('lobby');
    host.session.start();
    await pass(300);

    expect([host, ...guests].map((p) => p.now.stage)).toEqual(['match', 'match', 'match', 'match']);
    expect(play.night.made.heroes).toEqual([
      { id: 0, cls: 'warrior', name: 'Host' },
      { id: 1, cls: 'cleric', name: 'Ann' },
      { id: 2, cls: 'ranger', name: 'Bob' },
      { id: 3, cls: 'ranger', name: 'Cid' },
    ]);
    expect(ann.sight!.level).toBe(7);
    expect(ann.sight!.time).toBeGreaterThan(0.1);

    play.night.outcome = { won: true, time: 1, level: 2, kills: 3 };
    ann.session.again();
    host.session.again();
    await pass(100);
    expect(host.people).toEqual(['0 Host ready', '1 Ann', '2 Bob', '3 Cid']);
    expect(guests.map((g) => [g.now.stage, g.sight])).toEqual(guests.map(() => ['lobby', null]));
    guests.forEach((g) => g.session.ready(true));
    await pass(100);
    host.session.start();
    await pass(200);
    expect(guests.map((g) => g.now.stage)).toEqual(['match', 'match', 'match']);
    expect(play.nights).toHaveLength(2);
  });

  it('has no place for a fifth, and closes the gap when somebody leaves', async () => {
    const { web, play, host, guests, code } = await table(['Ann', 'Bob', 'Cid']);
    const dan = new Person('Dan', web, play.makers);
    await Promise.all([dan.session.join(code, 'cleric'), pass(500)]);
    expect(dan.now).toMatchObject({ stage: 'idle', trouble: 'full', members: [], code: null });
    guests[0]!.session.leave();
    await pass(100);
    expect(host.people).toEqual(['0 Host ready', '1 Bob', '2 Cid']);
    expect(guests[1]!.session.seat).toBe(1);
    await Promise.all([dan.session.join(code, 'cleric'), pass(500)]);
    expect(dan.now).toMatchObject({ stage: 'lobby', trouble: null });
  });

  it('is played by the smallest device', async () => {
    const web = new Web();
    const play = stage();
    const host = new Person('Host', web, play.makers, { limits: { foes: 300, souls: 80 } });
    await Promise.all([host.session.open('warrior'), pass(100)]);
    const phone = new Person('Ann', web, play.makers, { limits: { foes: 90, souls: 120 } });
    await Promise.all([phone.session.join(host.now.code!, 'ranger'), pass(200)]);
    phone.session.ready(true);
    await pass(100);
    host.session.start();
    expect(play.night.made.limits).toEqual({ foes: 90, souls: 80 });
  });

  it('never meets a room of the card games', async () => {
    const { web, code } = await table([]);
    expect([...web.places.keys()]).toEqual([`VATRA${code}`]);
  });

  it('shows the pictures that players have made, and sends each of them once', async () => {
    const web = new Web();
    const play = stage();
    const picture = (c: string) => `data:image/png;base64,${c.repeat(2000)}`;
    const host = new Person('Host', web, play.makers, { avatar: picture('A') });
    await Promise.all([host.session.open('warrior'), pass(100)]);
    const ann = new Person('Ann', web, play.makers, { avatar: picture('B') });
    const bob = new Person('Bob', web, play.makers);
    for (const p of [ann, bob]) await Promise.all([p.session.join(host.now.code!, 'ranger'), pass(200)]);
    for (const p of [host, ann, bob]) expect(p.now.members.map((m) => m.avatar)).toEqual([picture('A'), picture('B'), 'p1']);
    ann.session.ready(true);
    await pass(100);
    const heavy = web.posted.filter((p) => JSON.stringify(p.m).includes('AAAA'));
    expect(heavy).toHaveLength(2);
  });

  it.each([
    ['no room answers', (w: Web) => w.places.clear(), 'notFound'],
    ['there is no internet', (w: Web) => void (w.up = false), 'network'],
  ])('is not found when %s', async (_, spoil, trouble) => {
    const { web, play, code } = await table([]);
    spoil(web);
    const ann = new Person('Ann', web, play.makers);
    await Promise.all([ann.session.join(code, 'ranger'), pass(500)]);
    expect(ann.now).toMatchObject({ stage: 'idle', trouble });
    expect(ann.heard.map((s) => s.stage)).toEqual(['joining', 'joining', 'idle']);
  });

  it('is not even looked for with half a code', async () => {
    const ann = new Person('Ann', new Web(), stage().makers);
    await ann.session.join('AB2', 'ranger');
    expect(ann.now.trouble).toBe('notFound');
  });

  it('tells the host when it could not be opened', async () => {
    const web = new Web();
    web.up = false;
    const host = new Person('Host', web, stage().makers);
    await Promise.all([host.session.open('warrior'), pass(100)]);
    expect(host.now).toMatchObject({ stage: 'idle', trouble: 'network' });
  });

  it('is left behind when the player goes away before it has opened', async () => {
    const web = new Web();
    const host = new Person('Host', web, stage().makers);
    const opening = host.session.open('warrior');
    await pass(10);
    host.session.leave();
    await Promise.all([opening, pass(100)]);
    expect(host.now.stage).toBe('idle');
    expect(web.places.size).toBe(0);
  });
});

describe('a match with friends', () => {
  it('takes the steps of the guests and gives their hands to the rules', async () => {
    const { guests, play } = await match(['Ann', 'Bob']);
    guests[0]!.input = { x: 1, z: 0, aim: 0.5, act: false };
    await pass(1000);
    const steps = play.night.places.filter((p) => p[0] === 1);
    expect(steps.length).toBeGreaterThan(20);
    expect(steps.at(-1)![1]).toBeGreaterThan(1.8);
    expect(play.night.inputs.at(-1)![1]).toEqual({ x: 0, z: 0, aim: 0.5, act: false });
    expect(play.night.inputs.at(-1)![2]).toEqual({ x: 0, z: 0, aim: null, act: false });
  });

  it('notices even the shortest press of the skill, and only once', async () => {
    const { guests, play } = await match(['Ann'], [{ loss: 0.3 }]);
    await pass(200);
    play.night.inputs.length = 0;
    const [ann] = guests;
    ann!.input = { ...STAND, act: true };
    await pass(17);
    ann!.input = STAND;
    await pass(1000);
    const acts = play.night.inputs.map((i) => i[1]!.act);
    expect(acts).toContain(true);
    expect(acts.filter((a, i) => a && !acts[i - 1])).toHaveLength(1);
    expect(acts.filter(Boolean).length).toBeLessThan(12);
  });

  it('sends twenty rounds of quick packets a second, and stays in time when a third of them is lost or overtaken', async () => {
    const { web, guests, play } = await match(['Ann', 'Bob'], [{ loss: 0.33, jitter: 150 }, {}]);
    web.posted.length = 0;
    await pass(3000);
    for (const g of guests) expect(play.night.time - g.sight!.time).toBeLessThan(0.3);
    const order = play.night.places.filter((p) => p[0] === 1);
    expect(order.length).toBeGreaterThan(30);
    // Nothing of that went the slow way.
    expect(web.posted.filter((p) => p.m.t !== 'ping')).toEqual([]);
  });

  it('never lets an old step undo a newer one', async () => {
    const { guests, play } = await match(['Ann'], [{ loss: 0.1, jitter: 200 }]);
    guests[0]!.input = { ...STAND, x: 1 };
    await pass(3000);
    const xs = play.night.places.map((p) => p[1]!);
    expect(xs.length).toBeGreaterThan(20);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
  });

  it('says little enough for the backup path, for all friends together', async () => {
    const relayed: Way = { relayed: true };
    const { web, guests, play } = await match(['Ann', 'Bob', 'Cid'], [relayed, relayed, relayed]);
    expect(guests[0]!.now.members.map((m) => m.way)).toEqual(['relayed', 'self', 'relayed', 'relayed']);
    web.posted.length = 0;
    guests[0]!.input = { ...STAND, x: 1 };
    await pass(5500);
    const by = (who: string) => web.posted.filter((p) => p.by === who).length / 5;
    expect(by('host')).toBeGreaterThan(6);
    expect(by('host')).toBeLessThan(7.3);
    expect(by('guest') / 3).toBeLessThan(7.3);
    for (const g of guests) expect(play.night.time - g.sight!.time).toBeLessThan(0.7);
    expect(play.night.places.filter((p) => p[0] === 1).at(-1)![1]).toBeGreaterThan(6);
  });

  it('goes on with a browser that has no quick way', async () => {
    const { guests, play } = await match(['Ann'], [{ quick: false }]);
    guests[0]!.input = { ...STAND, x: 1 };
    await pass(1000);
    expect(play.night.time - guests[0]!.sight!.time).toBeLessThan(0.25);
    expect(play.night.places.at(-1)![1]).toBeGreaterThan(1.7);
  });

  it('gives everybody the gift they have chosen, but not one from another choice', async () => {
    const { host, guests, play } = await match(['Ann']);
    const offers = { 0: [{ gift: 'might', level: 1, max: 5 }], 1: [{ gift: 'swift', level: 1, max: 5 }, { gift: 'crit', level: 2, max: 5 }] } as Choice['offers'];
    play.night.choice = { why: 'level', offers, taken: {}, left: 10 };
    await pass(200);
    guests[0]!.session.choose(1);
    host.session.choose(0);
    host.session.choose(4);
    // The next choice is already open when this answer comes.
    await pass(200);
    expect(play.night.choice.taken).toEqual({ 0: 0, 1: 1 });
    expect(guests[0]!.sight!.choice!.taken).toEqual({ 0: 0, 1: 1 });
    guests[0]!.session.choose(0);
    play.night.choice = { why: 'level', offers: { 1: [{ gift: 'vigor', level: 1, max: 5 }] }, taken: {}, left: 10 };
    await pass(200);
    expect(play.night.choice.taken).toEqual({});
  });

  it('stops for everybody when the host says so, and for nobody else', async () => {
    const { host, guests, play } = await match(['Ann']);
    guests[0]!.session.pause(true);
    await pass(200);
    expect([host.now.paused, guests[0]!.now.paused]).toEqual([false, false]);
    host.session.pause(true);
    await pass(100);
    const { time } = play.night;
    // Longer than a silence that would count as a lost line.
    await pass(30_000);
    expect(play.night.time).toBe(time);
    expect(guests[0]!.now).toMatchObject({ paused: true, away: false, stage: 'match' });
    host.session.pause(false);
    await pass(300);
    expect(guests[0]!.now.paused).toBe(false);
    expect(guests[0]!.sight!.time).toBeGreaterThan(time);
  });

  it('goes on while the host looks at another tab, at the same speed', async () => {
    const page = Object.assign(new EventTarget(), { hidden: false });
    vi.stubGlobal('document', page);
    vi.stubGlobal('window', new EventTarget());
    const { host, guests, play } = await match(['Ann']);
    const before = play.night.time;
    host.looking = false;
    host.input = { ...STAND, x: 1 };
    page.hidden = true;
    page.dispatchEvent(new Event('visibilitychange'));
    await pass(10_000);
    expect(play.night.time - before).toBeGreaterThan(9.7);
    expect(play.night.time - before).toBeLessThan(10.3);
    expect(play.night.inputs.at(-1)![0]).toEqual(STAND);
    expect(guests[0]!.sight!.time).toBeGreaterThan(before + 9);
    // Ten seconds of noise are not kept for later.
    expect(host.session.deeds().length).toBeLessThan(30);
    host.looking = true;
    page.hidden = false;
    const back = play.night.time;
    await pass(1000);
    expect(play.night.time - back).toBeLessThan(1.15);
  });

  it('does not make up for the time in which the whole computer slept, and loses nobody by it', async () => {
    const { host, guests, play } = await match(['Ann']);
    const before = play.night.time;
    const clock = performance.now.bind(performance);
    vi.spyOn(performance, 'now').mockImplementation(() => clock() + 60_000);
    await pass(1000);
    expect(play.night.time - before).toBeLessThan(1.3);
    await pass(10_000);
    expect(host.people).toEqual(['0 Host ready', '1 Ann ready']);
    expect(guests[0]!.now.away).toBe(false);
  });

  it('is not lost by anybody in the lobby either when both computers slept', async () => {
    const { host, guests } = await table(['Ann']);
    guests[0]!.session.ready(true);
    await pass(5000);
    const clock = performance.now.bind(performance);
    vi.spyOn(performance, 'now').mockImplementation(() => clock() + 60_000);
    await pass(5000);
    expect(host.people).toEqual(['0 Host ready', '1 Ann ready']);
    expect(guests[0]!.heard.some((s) => s.away)).toBe(false);
  });

  it('runs at the right speed on a screen that only manages four frames a second', async () => {
    const { host, play } = await match(['Ann']);
    host.looking = false;
    const slow = setInterval(() => host.session.frame(0.24, STAND), 240);
    await pass(480);
    const before = play.night.time;
    await pass(4800);
    clearInterval(slow);
    expect(play.night.time - before).toBeCloseTo(4.8, 0);
  });

  it('stops while the host is the only one left and looks away, and goes on when a friend comes back', async () => {
    const page = Object.assign(new EventTarget(), { hidden: false });
    vi.stubGlobal('document', page);
    vi.stubGlobal('window', new EventTarget());
    const { web, host, guests, play, code } = await match(['Ann']);
    guests[0]!.session.leave();
    host.looking = false;
    page.hidden = true;
    page.dispatchEvent(new Event('visibilitychange'));
    // For a while the friend may still be on the way back.
    await pass(5000);
    expect(host.now.paused).toBe(false);
    await pass(20_000);
    expect(host.now.paused).toBe(true);
    const again = new Person('Ann', web, play.makers);
    await Promise.all([again.session.join(code, 'ranger'), pass(500)]);
    expect(host.now.paused).toBe(false);
    const { time } = play.night;
    await pass(1000);
    expect(play.night.time).toBeGreaterThan(time + 0.8);
  });
});

describe('a line that drops', () => {
  it('leaves the hero waiting and brings the player back to it', async () => {
    const { web, host, guests, play } = await match(['Ann', 'Bob']);
    const [ann] = guests;
    web.lines[0]!.cut();
    await pass(60);
    expect(host.people).toEqual(['0 Host ready', '1 Ann ready away', '2 Bob ready']);
    expect([...play.night.missing]).toEqual([1]);
    expect(ann!.now).toMatchObject({ stage: 'match', away: true, trouble: null });
    expect(play.night.inputs.at(-1)![1]).toBeUndefined();
    await pass(1000);
    expect([...play.night.missing]).toEqual([]);
    expect(ann!.now).toMatchObject({ stage: 'match', away: false });
    expect(ann!.session.seat).toBe(1);
    expect(host.people).toEqual(['0 Host ready', '1 Ann ready', '2 Bob ready']);
    const { time } = play.night;
    await pass(500);
    expect(ann!.sight!.time).toBeGreaterThan(time);
    expect(play.night.places.at(-1)![0]).toBeGreaterThan(0);
  });

  it('is noticed even when it only falls silent', async () => {
    const { web, host, guests } = await match(['Ann']);
    web.lines[0]!.mute = true;
    await pass(7000);
    expect(host.now.members[1]!.here).toBe(true);
    expect(guests[0]!.now.away).toBe(false);
    await pass(1200);
    expect(guests[0]!.now.away).toBe(true);
    await pass(2000);
    expect(host.now.members[1]!.here).toBe(true);
    expect(guests[0]!.now).toMatchObject({ away: false, stage: 'match' });
  });

  it('gives the hero back to a player who has reloaded the page, and to nobody else', async () => {
    const { web, play, host, guests, code } = await match(['Ann']);
    guests[0]!.session.leave();
    await pass(100);
    expect(host.people).toEqual(['0 Host ready', '1 Ann ready away']);
    const eve = new Person('Eve', web, play.makers);
    await Promise.all([eve.session.join(code, 'ranger'), pass(500)]);
    expect(eve.now).toMatchObject({ stage: 'idle', trouble: 'running' });
    const again = new Person('Ann', web, play.makers);
    await Promise.all([again.session.join(code, 'cleric'), pass(500)]);
    expect(again.now).toMatchObject({ stage: 'match', trouble: null });
    expect(again.now.members[1]!.cls).toBe('ranger');
    expect(again.sight!.level).toBe(7);
    expect([...play.night.missing]).toEqual([]);
  });

  it('keeps the place in the lobby for a while, and then no longer', async () => {
    const { web, host, guests } = await table(['Ann', 'Bob']);
    guests[0]!.session.ready(true);
    guests[1]!.session.ready(true);
    await pass(100);
    web.lines[0]!.cut();
    await pass(50);
    host.session.start();
    expect(host.now.stage).toBe('lobby');
    expect(guests[0]!.now).toMatchObject({ stage: 'lobby', away: true });
    await pass(1000);
    expect(host.people).toEqual(['0 Host ready', '1 Ann', '2 Bob ready']);
    web.up = false;
    web.lines.at(-1)!.cut();
    await pass(19_000);
    expect(host.people).toHaveLength(3);
    await pass(2000);
    expect(host.people).toEqual(['0 Host ready', '1 Bob ready']);
    expect(guests[0]!.now).toMatchObject({ stage: 'idle', trouble: 'network' });
  });

  it('lets a second tab of the same player take over, and the first one does not fight for it', async () => {
    const { web, play, host, guests, code } = await match(['Ann']);
    const twin = new Person('Ann', web, play.makers);
    await Promise.all([twin.session.join(code, 'ranger'), pass(500)]);
    expect(twin.now.stage).toBe('match');
    expect(guests[0]!.now).toMatchObject({ stage: 'idle', trouble: null });
    await pass(5000);
    expect(twin.now.stage).toBe('match');
    expect(host.people).toEqual(['0 Host ready', '1 Ann ready']);
  });

  it('is a stranger who only has the secret of the host', async () => {
    const { web, play, host, code } = await table([]);
    const twin = new Person('Twin', web, play.makers, { token: 'secret of Host' });
    await Promise.all([twin.session.join(code, 'ranger'), pass(500)]);
    expect(host.people).toEqual(['0 Host ready', '1 Twin']);
  });
});

describe('the host goes away', () => {
  it('on purpose: the guests hear it at once', async () => {
    const { web, host, guests } = await match(['Ann', 'Bob']);
    host.session.leave();
    await pass(50);
    for (const g of guests) expect(g.now).toMatchObject({ stage: 'idle', trouble: 'hostLeft', code: null });
    expect(guests[0]!.session.frame(0.1, STAND)).toBeNull();
    await pass(500);
    expect(web.places.size).toBe(0);
    expect(host.now).toMatchObject({ stage: 'idle', trouble: null });
  });

  it('for good: the guests look for the way back first', async () => {
    const { web, guests } = await match(['Ann']);
    web.places.clear();
    web.lines[0]!.cut();
    await pass(15_000);
    expect(guests[0]!.now).toMatchObject({ stage: 'match', away: true, trouble: null });
    await pass(6000);
    expect(guests[0]!.now).toMatchObject({ stage: 'idle', trouble: 'hostLeft' });
  });
});

describe('garbage', () => {
  const junk: unknown[] = [null, undefined, 0, 'x', [], {}, { t: 'hello' }, { t: 'hello', v: 1, token: {}, cls: 'ranger' }, { t: 'walk', b: '%%%' }, { t: 'walk', b: 'AAAA' }, { t: 'take', index: 99, gift: 'might' }, { t: 'take', index: 0, gift: 'might' }, { t: 'pick', cls: '__proto__' }, { t: 'start', round: 'x' }, { t: 'news', round: 1, sure: 7, quick: ['AAAA', 7] }, { t: 'room', room: null }, { t: 'face', id: 'x', data: 'javascript:1' }];

  it('from a guest does no harm', async () => {
    const { web, host, play, code } = await match(['Ann']);
    const link = await Promise.all([web.adapter().join(`VATRA${code}`), pass(100)]).then(([l]) => l);
    for (const m of junk) link.send(m);
    link.quick!.send(new Uint8Array(24).fill(255).buffer);
    await pass(200);
    const before = play.night.time;
    await pass(500);
    expect(play.night.time).toBeGreaterThan(before);
    expect(host.people).toEqual(['0 Host ready', '1 Ann ready']);
  });

  it('from a member does no harm either', async () => {
    const { web, host, play, code } = await table([]);
    const [link] = await Promise.all([web.adapter().join(`VATRA${code}`), pass(100)]);
    void link.quick;
    link.send({ t: 'hello', v: 1, token: 'x', name: '<img src=x onerror=alert(1)>', avatar: 7, cls: 'cleric', limits: null, quick: true });
    link.send({ t: 'ready', on: true });
    await pass(100);
    host.session.start();
    for (const m of junk) link.send(m);
    link.quick!.send(new Uint8Array(24).fill(255).buffer);
    link.quick!.send(new ArrayBuffer(3));
    await pass(300);
    expect(host.now.members[1]).toMatchObject({ name: '<img src=x onerr', avatar: 'p0', cls: 'cleric' });
    expect(play.night.places).toEqual([]);
    expect(play.night.time).toBeGreaterThan(0.2);
  });

  it('from a host does no harm to a guest', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const web = new Web();
    let line: Link | null = null;
    const [port] = await Promise.all([web.adapter().host('VATRAAB2CD3'), pass(100)]);
    port.onGuest((l) => (line = l));
    const ann = new Person('Ann', web, stage().makers);
    await Promise.all([ann.session.join('AB2CD3', 'ranger'), pass(200)]);
    for (const m of junk) line!.send(m);
    await pass(100);
    expect(ann.now.stage).toBe('joining');
    line!.send({ t: 'welcome', id: 'a', quick: false });
    for (const m of junk) line!.send(m);
    await pass(100);
    expect(ann.now.stage).toBe('joining');
    // A room that never lets anybody in is given up.
    line!.send({ t: 'bye' });
    await pass(100);
    expect(ann.now).toMatchObject({ stage: 'idle', trouble: 'hostLeft' });
  });

  it('is told from an older version of the game', async () => {
    const { web, code } = await table([]);
    const [link] = await Promise.all([web.adapter().join(`VATRA${code}`), pass(100)]);
    const heard: unknown[] = [];
    link.onData((d) => heard.push(d));
    link.send({ t: 'hello', v: 999 });
    await pass(100);
    expect(heard).toEqual([{ t: 'refused', why: 'version' }]);
  });
});
