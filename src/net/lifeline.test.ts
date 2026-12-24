import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NetError, type Link } from './adapter';
import { Lifeline } from './lifeline';
import type { ToGuest, ToHost } from './protocol';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const second = 1000;

/** A guest, and a room that can be cut off, shut or answer late. */
function guest() {
  const world = { up: true, answers: true, online: true, mine: true, patient: false, slow: 0, onJoin: () => {} };
  const said: ToHost[] = [];
  const heard: ToGuest[] = [];
  const news: string[] = [];
  let joins = 0;
  let open = 0;
  let cut = () => {};
  let speak: (m: ToGuest) => void = () => {};
  const join = async (): Promise<Link> => {
    joins++;
    world.onJoin();
    if (world.slow) await new Promise((r) => setTimeout(r, world.slow));
    if (!world.up) throw new NetError('notFound');
    let alive = true;
    let hear: (d: unknown) => void = () => {};
    let closed = () => {};
    open++;
    const close = () => {
      if (!alive) return;
      alive = false;
      open--;
      closed();
    };
    cut = close;
    speak = (m) => alive && hear(m);
    return {
      send: (m) => {
        said.push(m as ToHost);
        if ((m as ToHost).t === 'ping' && world.answers && alive) hear({ t: 'pong' });
      },
      onData: (cb) => void (hear = cb),
      onClose: (cb) => void (closed = cb),
      close,
    };
  };
  const line = new Lifeline({
    join,
    hello: () => ({ t: 'hello', v: 4, token: 'secret', player: 'ann', profile: {} as never }),
    receive: (m) => void heard.push(m),
    mine: () => world.mine,
    online: () => world.online,
    patient: () => world.patient,
    away: () => void news.push('away'),
    over: (why) => void news.push(why),
    tick: () => {},
  });
  const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
  return { world, line, said, heard, news, pass, joins: () => joins, open: () => open, cut: () => cut(), speak: (m: ToGuest) => speak(m), hellos: () => said.filter((m) => m.t === 'hello').length };
}

describe('moving to another host', () => {
  it('lets go of the old line without a goodbye and says hello on the new one', async () => {
    const g = guest();
    await g.line.enter();
    g.line.move();
    expect(g.line.open).toBe(false);
    await g.pass(second);
    expect([g.line.open, g.open(), g.hellos()]).toEqual([true, 1, 2]);
    expect(g.said.some((m) => m.t === 'bye')).toBe(false);
    expect(g.news).toEqual(['away']);
  });

  it('does not wait for a try that still leads to the old host', async () => {
    const g = guest();
    await g.line.enter();
    g.world.slow = 16 * second;
    g.cut();
    await g.pass(100);
    g.world.slow = 0;
    g.line.move();
    await g.pass(100);
    expect([g.open(), g.joins(), g.hellos()]).toEqual([1, 3, 2]);
    // The old host answers after all. Too late.
    await g.pass(20 * second);
    expect([g.open(), g.joins(), g.hellos()]).toEqual([1, 3, 2]);
  });

  it('keeps looking for as long as a new host is being chosen', async () => {
    const g = guest();
    await g.line.enter();
    g.world.up = false;
    g.world.patient = true;
    g.cut();
    await g.pass(150 * second);
    expect(g.news).toEqual(['away']);
    g.line.giveUp();
    expect(g.news).toEqual(['away', 'lost']);
    await g.pass(20 * second);
    expect(g.news).toEqual(['away', 'lost']);
  });

  it('ends without a word when this player hosts the table now', async () => {
    const g = guest();
    await g.line.enter();
    g.line.abandon();
    await g.pass(20 * second);
    expect(g.said.some((m) => m.t === 'bye')).toBe(false);
    expect([g.open(), g.joins(), g.news]).toEqual([0, 1, []]);
  });

  it('has one last word for the old host, and does not come back when that one hangs up', async () => {
    const g = guest();
    await g.line.enter();
    const say = g.line.finish();
    g.speak({ t: 'welcome', id: 'x' });
    expect(g.heard).toEqual([]);
    await g.pass(second);
    say({ t: 'crowned' });
    expect([g.said.at(-1), g.open()]).toEqual([{ t: 'crowned' }, 1]);
    g.cut();
    await g.pass(20 * second);
    expect([g.open(), g.joins(), g.news]).toEqual([0, 1, []]);
    // And if the old host never hangs up, this end does.
    const h = guest();
    await h.line.enter();
    h.line.finish()({ t: 'crowned' });
    await h.pass(5 * second);
    expect(h.open()).toBe(0);
  });
});

describe('a guest’s line to the room', () => {
  it('says hello, keeps asking and passes everything on but the answers to its own questions', async () => {
    const g = guest();
    await g.line.enter();
    expect(g.said.map((m) => m.t)).toEqual(['hello', 'ping']);
    g.speak({ t: 'welcome', id: 'x' });
    await g.pass(12 * second);
    expect(g.said.filter((m) => m.t === 'ping').length).toBeGreaterThanOrEqual(3);
    expect(g.heard).toEqual([{ t: 'welcome', id: 'x' }]);
    expect(g.line.health()).toMatchObject({ state: 'strong' });
    expect(g.news).toEqual([]);
  });

  it('tells the caller when there is no such room, and does not go on trying', async () => {
    const g = guest();
    g.world.up = false;
    await expect(g.line.enter()).rejects.toMatchObject({ code: 'notFound' });
    await g.pass(60 * second);
    expect(g.joins()).toBe(1);
  });

  it('comes back by itself after a cut, with the same hello', async () => {
    const g = guest();
    await g.line.enter();
    g.cut();
    expect(g.news).toEqual(['away']);
    await g.pass(second);
    expect(g.hellos()).toBe(2);
    expect(g.open()).toBe(1);
    expect(g.line.health()?.state).toBe('strong');
  });

  it('notices a line that died without a word', async () => {
    const g = guest();
    await g.line.enter();
    g.world.answers = false;
    await g.pass(25 * second);
    expect(g.news[0]).toBe('away');
    expect(g.hellos()).toBeGreaterThan(1);
    expect(g.open()).toBe(1);
  });

  it('gives up after about a minute of a room that does not answer', async () => {
    const g = guest();
    await g.line.enter();
    g.world.up = false;
    g.cut();
    await g.pass(40 * second);
    expect(g.news).toEqual(['away']);
    await g.pass(40 * second);
    expect(g.news).toEqual(['away', 'lost']);
    const tries = g.joins();
    await g.pass(60 * second);
    expect(g.joins()).toBe(tries);
  });

  it('waits for as long as this device has no internet, and tries at once when it is back', async () => {
    const g = guest();
    await g.line.enter();
    Object.assign(g.world, { up: false, online: false });
    g.cut();
    await g.pass(10 * 60 * second);
    expect(g.news).toEqual(['away']);
    Object.assign(g.world, { up: true, online: true });
    g.line.nudge();
    await g.pass(10);
    expect(g.open()).toBe(1);
  });

  it('finds out quickly whether the line has survived a nap', async () => {
    const g = guest();
    await g.line.enter();
    await g.pass(8 * second);
    g.world.answers = false;
    vi.setSystemTime(Date.now() + 5 * 60 * second);
    await g.pass(6 * second);
    expect(g.news).toEqual(['away']);
    expect(g.hellos()).toBe(2);
  });

  it('keeps a line that still works after a nap, also in a hidden tab that may only run once a minute', async () => {
    const g = guest();
    await g.line.enter();
    for (let i = 0; i < 10; i++) {
      vi.setSystemTime(Date.now() + 59 * second);
      await g.pass(second);
    }
    g.line.nudge();
    await g.pass(10 * second);
    expect(g.news).toEqual([]);
    expect(g.hellos()).toBe(1);
  });

  it('stops when another tab plays as this player, and does not fight for the seat', async () => {
    const g = guest();
    await g.line.enter();
    g.world.mine = false;
    g.cut();
    await g.pass(60 * second);
    expect(g.news.at(-1)).toBe('elsewhere');
    expect([g.hellos(), g.open()]).toEqual([1, 0]);

    // The other tab came in while this one was still knocking.
    const slow = guest();
    await slow.line.enter();
    slow.world.onJoin = () => (slow.world.mine = false);
    slow.cut();
    await slow.pass(second);
    expect(slow.news).toEqual(['away', 'elsewhere']);
    expect([slow.hellos(), slow.open()]).toEqual([1, 0]);

    const quiet = guest();
    await quiet.line.enter();
    quiet.world.mine = false;
    await quiet.pass(5 * second);
    expect(quiet.news).toEqual(['elsewhere']);
    expect(quiet.open()).toBe(0);
    expect(quiet.said.some((m) => m.t === 'bye')).toBe(false);
  });

  it('says goodbye when it is closed, and never comes back after that', async () => {
    const g = guest();
    await g.line.enter();
    g.line.close();
    await g.pass(60 * second);
    expect(g.said.at(-1)).toEqual({ t: 'bye' });
    expect([g.open(), g.joins()]).toEqual([0, 1]);
    expect(g.news).toEqual([]);

    // Closed while the room was still being looked for.
    const early = guest();
    const entering = early.line.enter();
    early.line.close();
    await entering;
    expect([early.open(), early.hellos()]).toEqual([0, 0]);
  });
});
