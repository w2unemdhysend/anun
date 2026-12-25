import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlayerView } from '../games/anun/engine';
import { chooseAction } from '../games/anun/engine';
import { NetError, type HostPort, type Link, type NetworkAdapter } from './adapter';
import { HostGame, savedHost, type Snapshot } from './host';
import { PROTOCOL, type LobbyState, type Profile, type ToGuest, type ToHost } from './protocol';
import { Room } from './room';

/* ------------------------------------------------------------ a small internet */

const LAG = 20;

class Web {
  /** Who answers at which address. */
  readonly places = new Map<string, { owner: Browser; arrive: (l: Link) => void; open: boolean }>();
  /** The broker needs a moment before it notices that somebody is gone. */
  readonly busy = new Map<string, number>();

  adapter(me: Browser): NetworkAdapter {
    return {
      name: 'test',
      host: async (code) => {
        await wait(100);
        if (this.places.has(code) || (this.busy.get(code) ?? 0) > Date.now()) throw new NetError('taken');
        const place = { owner: me, arrive: (_: Link) => {}, open: true };
        const links: Link[] = [];
        this.places.set(code, place);
        const port: HostPort = {
          onGuest: (cb) =>
            void (place.arrive = (l) => {
              links.push(l);
              cb(l);
            }),
          close: () => {
            if (this.places.get(code) === place) this.places.delete(code);
            links.forEach((l) => l.close());
          },
        };
        return port;
      },
      join: async (code) => {
        await wait(200);
        const place = this.places.get(code);
        if (!place || !place.owner.alive || !place.owner.awake || !me.awake) throw new NetError('notFound');
        const [mine, theirs] = pair(me, place.owner);
        place.arrive(theirs);
        return mine;
      },
    };
  }

  /** The page is gone. Its lines close, or just fall silent. Returns what its tab still remembers. */
  kill(b: Browser, quietly = false, broker = 3000): Snapshot | null {
    b.alive = false;
    b.room.suspend();
    const saved = savedHost();
    clearInterval((b.room as unknown as { beat: ReturnType<typeof setInterval> }).beat);
    if (b.host) b.host.watch = null;
    b.host?.retire();
    for (const [code, p] of this.places)
      if (p.owner === b) {
        this.places.delete(code);
        this.busy.set(code, Date.now() + broker);
      }
    if (!quietly) for (const l of [...b.links]) l.cut();
    return saved;
  }
}

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

type End = Link & { cut(): void };

function pair(a: Browser, b: Browser): [Link, Link] {
  let open = true;
  const make = (me: Browser, other: Browser): { end: End; take: (d: unknown) => void; closed: () => void } => {
    const data: ((d: unknown) => void)[] = [];
    const closers: (() => void)[] = [];
    const end: End = {
      send: (d) => {
        if (!open || !me.alive || !me.awake) return;
        const text = JSON.stringify(d);
        me.sent.push(d as ToHost);
        setTimeout(() => open && other.alive && other.awake && far(end).take(JSON.parse(text)), LAG);
      },
      onData: (cb) => void data.push(cb),
      onClose: (cb) => void closers.push(cb),
      close: () => me.alive && end.cut(),
      cut: () => {
        if (!open) return;
        open = false;
        for (const s of [one, two]) {
          s.closed();
          a.links.delete(s.end);
          b.links.delete(s.end);
        }
      },
    };
    me.links.add(end);
    return { end, take: (d) => data.forEach((cb) => cb(d)), closed: () => closers.forEach((cb) => cb()) };
  };
  const far = (end: End) => (end === one.end ? two : one);
  const one = make(a, b);
  const two = make(b, a);
  return [one.end, two.end];
}

/* ------------------------------------------------------------ a browser with one tab */

const profile = (name: string): Profile => ({ name, avatar: 'e1', back: 'ember', frame: 'none', title: 'rookie', level: 1, medal: null });
const CODE = 'ROOM42';

class Browser {
  alive = true;
  /** false: the lid is closed. Nothing runs, nothing comes in. */
  awake = true;
  readonly links = new Set<End>();
  readonly sent: ToHost[] = [];
  got: ToGuest[] = [];
  host: HostGame | null = null;
  news: string[] = [];
  room: Room;

  constructor(
    readonly name: string,
    readonly web: Web,
    game = 'anun',
    rules: Record<string, unknown> = {},
  ) {
    const net = web.adapter(this);
    this.room = new Room(CODE, {
      net: async () => net,
      who: () => ({ token: `secret-${name}`, player: name }),
      profile: () => profile(name),
      setup: () => ({ game, rules }),
      lang: () => 'en',
      greet: () => {},
      receive: (m) => {
        this.got.push(JSON.parse(JSON.stringify(m)) as ToGuest);
        // As the session does it: whoever is turned away is out of the room.
        if (m.t !== 'refused' && m.t !== 'bye') return;
        this.news.push(m.t === 'refused' ? m.reason : m.t);
        this.room.leave();
      },
      pictures: () => ({}),
      covers: () => ({}),
      mine: () => true,
      online: () => true,
      hosting: (g) => void (this.host = g),
      waiting: (what) => void this.news.push(what),
      over: (why) => void this.news.push(why),
      tick: () => {},
    });
  }

  async open(saved: Snapshot | null = null): Promise<void> {
    this.room.host(await this.web.adapter(this).host(CODE), saved);
  }

  get id(): string {
    return (this.got.filter((m) => m.t === 'welcome').at(-1) as { id: string }).id;
  }
  get lobby(): LobbyState {
    return (this.got.filter((m) => m.t === 'lobby').at(-1) as { lobby: LobbyState }).lobby;
  }
  get game() {
    return this.got.filter((m) => m.t === 'game').at(-1) as Extract<ToGuest, { t: 'game' }>;
  }
  get view(): PlayerView {
    return this.game.view as PlayerView;
  }
  /** Name of the host as this player sees it. */
  get boss(): string {
    return this.lobby.seats.find((s) => s.host)!.name;
  }
  act(action: unknown): void {
    this.room.act(action);
  }
}

/** Encryption takes real time and does not run on the clock of these tests. */
let sealing = 0;
function countSealing(): void {
  for (const step of ['importKey', 'encrypt', 'decrypt'] as const) {
    const real = (crypto.subtle[step] as (...a: unknown[]) => Promise<unknown>).bind(crypto.subtle);
    vi.spyOn(crypto.subtle, step).mockImplementation(((...a: unknown[]) => {
      sealing++;
      return real(...a).finally(() => sealing--);
    }) as never);
  }
}

/** The clock moves in small steps and waits for the encryption after each, however slow the machine is. */
async function pass(ms: number, until: () => boolean = () => false): Promise<void> {
  for (let t = 0; t < ms && !until(); t += 50) {
    await vi.advanceTimersByTimeAsync(50);
    do await new Promise((r) => setImmediate(r));
    while (sealing);
  }
}

async function table(names: string[], game = 'anun', rules: Record<string, unknown> = { anun: { timer: 0 } }) {
  const web = new Web();
  const all = names.map((n) => new Browser(n, web, game, rules));
  const [host, ...guests] = all as [Browser, ...Browser[]];
  void host.open();
  await pass(300);
  for (const g of guests) {
    void g.room.join();
    await pass(400);
  }
  await pass(5000);
  return { web, host, guests, all };
}

/** Starts a match and plays until it is a guest's turn, with nothing to answer: from here on the table only moves when somebody does. */
async function play(all: Browser[]): Promise<void> {
  const [host] = all as [Browser];
  host.host!.start();
  await pass(1000);
  for (;;) {
    const { turn, stack, phase } = host.view;
    if (turn && !stack && phase === 'play') return;
    const who = all.find((b) => b.view.me === turn)!;
    who.act(chooseAction(who.view, 'smart', () => 0.5));
    await pass(2500);
  }
}

const secrets = (b: Browser) => {
  const { state } = b.host!.copy();
  return state;
};
const bosses = (list: Browser[]): string[] => [...new Set(list.map((b) => b.boss))];

const store = new Map<string, string>();
beforeEach(() => {
  countSealing();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
  vi.stubGlobal('sessionStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  store.clear();
});

const FOUR = ['Host', 'Ann', 'Bob', 'Cat'];

describe('when the host’s browser is gone for good', () => {
  it('somebody else takes over, with the same hands, scores and turn', async () => {
    const { web, host, guests } = await table(FOUR);
    await play([host, ...guests]);
    const before = secrets(host);
    const views = guests.map((g) => g.view);
    web.kill(host);
    await pass(40_000);
    expect(bosses(guests)).toHaveLength(1);
    const next = guests.filter((g) => g.host);
    expect(next.map((g) => g.name)).toEqual(bosses(guests));
    expect(secrets(next[0]!)).toEqual(before);
    expect(guests.map((g) => g.view)).toEqual(views);
    expect(next[0]!.lobby.seats.map((s) => [s.name, s.online])).toEqual([['Host', false], ['Ann', true], ['Bob', true], ['Cat', true]]);
    // The old code works for newcomers and for people who come back.
    const late = new Browser('Dan', web);
    void late.room.join();
    await pass(2000);
    expect(late.got.at(-1)).toEqual({ t: 'refused', reason: 'playing' });
    for (const g of guests) expect(g.news.filter((n) => n === 'lost' || n === 'elsewhere')).toEqual([]);
  });

  it('plays on: everybody can move, and the next host can be lost as well', async () => {
    const { web, host, guests } = await table([...FOUR, 'Dan']);
    await play([host, ...guests]);
    web.kill(host);
    await pass(40_000);
    let boss = guests.find((g) => g.host)!;
    const others = guests.filter((g) => g !== boss);
    for (let i = 0; i < 12; i++) {
      const seen = boss.view;
      const who = guests.find((g) => g.view.me === seen.turn);
      if (who) who.act(chooseAction(who.view, 'smart', () => 0.5));
      await pass(2500);
    }
    expect(boss.game.seq).toBeGreaterThan(20);
    const before = secrets(boss);
    web.kill(boss);
    await pass(40_000);
    expect(bosses(others)).toHaveLength(1);
    boss = others.find((g) => g.host)!;
    // Meanwhile a bot may have played for those who are gone, but nobody lost a card out of thin air.
    expect((secrets(boss) as { round: number }).round).toBe((before as { round: number }).round);
    expect(others.every((g) => g.game.term === 2)).toBe(true);
  });

  it('lets the old host come back later as an ordinary player, to the same seat', async () => {
    const { web, host, guests } = await table(FOUR);
    await play([host, ...guests]);
    const hand = host.view.hand;
    const id = host.id;
    const saved = web.kill(host)!;
    await pass(40_000);
    const boss = bosses(guests)[0]!;
    // The page is opened again and finds its own save.
    const again = new Browser('Host', web);
    void again.room.resume(saved);
    await pass(8000);
    expect(again.host).toBe(null);
    expect([again.id, again.boss]).toEqual([id, boss]);
    expect(again.view.hand).toEqual(hand);
    expect(guests[0]!.lobby.seats[0]).toMatchObject({ name: 'Host', online: true, host: false });
  });

  it('changes nothing about a reload of the host’s page', async () => {
    const { web, host, guests } = await table(FOUR);
    await play([host, ...guests]);
    const before = secrets(host);
    const saved = web.kill(host)!;
    await pass(1500);
    const again = new Browser('Host', web);
    void again.room.resume(saved);
    await pass(12_000);
    expect(again.host).not.toBe(null);
    expect(bosses([again, ...guests])).toEqual(['Host']);
    expect(secrets(again)).toEqual(before);
    expect(guests.map((g) => g.news)).toEqual([['host'], ['host'], ['host']]);
    // And it stays that way.
    await pass(30_000);
    expect(bosses([again, ...guests])).toEqual(['Host']);
    expect(again.game.term).toBe(undefined);
  });

  it('stands still after a reload until somebody is back, but not for ever', async () => {
    const { web, host, guests } = await table(FOUR);
    await play([host, ...guests]);
    const before = secrets(host);
    const saved = web.kill(host, true)!;
    for (const g of guests) g.awake = false;
    await pass(1500);
    const again = new Browser('Host', web);
    void again.room.resume(saved);
    await pass(12_000);
    expect(again.game.still).toBe(true);
    expect(secrets(again)).toEqual(before);
    await pass(14_000);
    expect(again.game.still).toBe(undefined);
    expect(secrets(again)).not.toEqual(before);
  });

  // Before the others have noticed, in the middle of the election, and right after it.
  for (const [after, broker] of [[13_000, 0], [15_000, 0], [16_500, 9000], [18_000, 0], [21_000, 25_000], [27_000, 60_000]] as const)
    it(`ends up with one host when the old one is back after ${after / 1000} seconds`, async () => {
      const { web, host, guests } = await table(FOUR);
      await play([host, ...guests]);
      const before = secrets(host);
      const saved = web.kill(host, false, broker)!;
      await pass(after);
      const again = new Browser('Host', web);
      void again.room.resume(saved);
      await pass(75_000);
      const all = [again, ...guests];
      expect(all.filter((b) => b.host).map((b) => b.name)).toEqual(bosses(all));
      expect(secrets(all.find((b) => b.host)!)).toEqual(before);
      expect(all[0]!.lobby.seats.every((s) => s.online)).toBe(true);
      expect(web.places.get(CODE)!.owner.host).not.toBe(null);
    });

  it('brings those together who have noticed it at different times', async () => {
    const { web, host, guests } = await table([...FOUR, 'Dan']);
    const [ann, bob, cat, dan] = guests as [Browser, Browser, Browser, Browser];
    await play([host, ...guests]);
    cat.awake = false;
    await pass(12_000);
    web.kill(host);
    await pass(3500);
    web.kill(ann);
    await pass(4000);
    cat.awake = true;
    await pass(60_000);
    const rest = [bob, cat, dan];
    expect(rest.filter((b) => b.host).map((b) => b.name)).toEqual(bosses(rest));
    expect(rest.map((b) => b.news.includes('lost'))).toEqual([false, false, false]);
  });

  it('works in the lobby as well', async () => {
    const { web, host, guests } = await table(FOUR);
    host.host!.addBot('chill');
    await pass(1000);
    web.kill(host);
    await pass(100_000);
    expect(bosses(guests)).toHaveLength(1);
    // The place of the old host was kept for a minute, like any other.
    expect(guests[0]!.lobby.seats.map((s) => s.name)).toEqual(['Ann', 'Bob', 'Cat', expect.any(String)]);
    const late = new Browser('Dan', web);
    void late.room.join();
    await pass(2000);
    expect(late.boss).toBe(guests[0]!.boss);
  });

  it('needs both guests when there are three people', async () => {
    const { web, host, guests } = await table(['Host', 'Ann', 'Bob']);
    await play([host, ...guests]);
    const before = secrets(host);
    web.kill(host);
    await pass(40_000);
    expect(bosses(guests)).toHaveLength(1);
    expect(secrets(guests.find((g) => g.host)!)).toEqual(before);
  });

  it('ends after a while when only two played: a single guest never gets a copy of the host’s cards', async () => {
    const { web, host, guests } = await table(['Host', 'Ann']);
    await play([host, ...guests]);
    web.kill(host);
    await pass(120_000);
    expect(guests[0]!.news).toEqual(['host', 'lost']);
    expect(guests[0]!.host).toBe(null);
    expect(host.sent.some((m) => (m as { t: string }).t === 'piece')).toBe(false);
  });

  it('plays a move that was on its way to the dying host exactly once', async () => {
    const { web, host, guests } = await table(FOUR);
    await play([host, ...guests]);
    const guest = guests.find((g) => g.view.me === g.view.turn)!;
    const cards = guest.view.hand.length;
    web.kill(host, true);
    guest.act({ type: 'draw' });
    await pass(45_000);
    expect(bosses(guests)).toHaveLength(1);
    expect(guest.view.hand).toHaveLength(cards + 1);
    // Every new line starts with the last few moves. Nothing of that is played again.
    for (const l of [...guest.links]) l.cut();
    await pass(5000);
    expect(guest.view.hand).toHaveLength(cards + 1);
  });
});

describe('when the host was only asleep', () => {
  it('it finds the others playing without it, and sits down with them', async () => {
    const { host, guests, web } = await table(FOUR);
    await play([host, ...guests]);
    const id = host.id;
    // The lid closes: its timers go on in this test, but nothing it says gets out, and nothing comes in.
    host.awake = false;
    await pass(40_000);
    const boss = bosses(guests)[0]!;
    expect(boss).not.toBe('Host');
    host.awake = true;
    await pass(40_000);
    expect(bosses([host, ...guests])).toEqual([boss]);
    expect(host.host).toBe(null);
    expect(host.id).toBe(id);
    expect(web.places.get(CODE)!.owner.name).toBe(boss);
  });
});

describe('when the host leaves on purpose', () => {
  for (const names of [FOUR, FOUR.slice(0, 3), FOUR.slice(0, 2)])
    it(`hands the table over at once, with ${names.length} people`, async () => {
      const { host, guests, web } = await table(names);
      await play([host, ...guests]);
      const before = secrets(host) as { seats: { hand: number[] }[] };
      const heard = host.got.length;
      host.room.leave();
      await pass(6000);
      expect(bosses(guests)).toHaveLength(1);
      const boss = guests.find((g) => g.host)!;
      const after = secrets(boss) as typeof before;
      for (const [i, s] of before.seats.entries()) if (i) expect(after.seats[i]!.hand).toEqual(s.hand);
      expect(boss.lobby.seats[0]).toMatchObject({ name: 'Host', online: false, host: false });
      expect(guests.flatMap((g) => g.news).filter((n) => n !== 'host' && n !== 'election')).toEqual([]);
      expect(host.got.length).toBe(heard);
      // Whoever has left can change their mind.
      await pass(5000);
      expect(web.places.get(CODE)!.owner).toBe(boss);
      const again = new Browser('Host', web);
      void again.room.join();
      await pass(2000);
      expect(again.boss).toBe(boss.name);
      expect(again.view.me).toBe(0);
    });

  it('hands over a lobby, too, and leaves no empty seat behind', async () => {
    const { host, guests } = await table(FOUR.slice(0, 3));
    host.room.leave();
    await pass(6000);
    expect(bosses(guests)).toHaveLength(1);
    expect(guests[0]!.lobby.seats.map((s) => s.name)).toEqual(['Ann', 'Bob']);
  });

  it('closes the room when nobody is there to take it', async () => {
    const { host, web } = await table(['Host']);
    host.host!.addBot('smart');
    host.host!.start();
    host.room.leave();
    await pass(1000);
    expect(web.places.size).toBe(0);
  });

  it('leaves the choice to the others when the one it had picked does not answer', async () => {
    const { host, guests, web } = await table(FOUR);
    await play([host, ...guests]);
    // They vanish in the same moment, and nobody notices in time.
    const pick = (host.room as unknown as { heir(): string }).heir();
    const picked = guests.find((g) => g.id === pick)!;
    web.kill(picked, true);
    host.room.leave();
    await pass(70_000);
    const rest = guests.filter((g) => g !== picked);
    expect(bosses(rest)).toHaveLength(1);
    expect(rest.filter((g) => g.host)).toHaveLength(1);
  });
});

describe('secrets on the way', () => {
  it('never shows SpyGrid’s key to somebody who is not a captain, in the open or in a backup', async () => {
    const { host, guests, web, all } = await table([...FOUR, 'Dan', 'Eve'], 'spygrid', {});
    const roles = ['c0', 'a0', 'a0', 'c1', 'a1', 'a1'];
    for (const [i, b] of all.entries()) b.room.send({ t: 'role', role: roles[i]! });
    await pass(1000);
    host.host!.start();
    await pass(2000);
    const key = (secrets(host) as { key: unknown }).key;
    const wire = JSON.stringify(key);
    expect(wire.length).toBeGreaterThan(20);
    const agents = [guests[0]!, guests[1]!, guests[3]!, guests[4]!];
    for (const a of agents) expect(JSON.stringify(a.game)).not.toContain(wire);
    // What was sent includes everything the browser threw away.
    const pieces = host.sent.filter((m) => (m as { t: string }).t === 'piece');
    expect(pieces.length).toBeGreaterThan(0);
    expect(JSON.stringify(pieces)).not.toContain('"key"');
    web.kill(host);
    await pass(45_000);
    const boss = guests.find((g) => g.host)!;
    expect(bosses(guests)).toEqual([boss.name]);
    expect((secrets(boss) as { key: unknown }).key).toEqual(key);
    for (const a of agents) if (a !== boss) expect(JSON.stringify(a.game)).not.toContain(wire);
    expect(guests.map((g) => (g.game.view as { me: number }).me)).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('tabs of different versions', () => {
  /** A guest whose page was loaded before any of this existed. */
  async function oldTab(web: Web, name: string) {
    const b = new Browser(name, web);
    const net = web.adapter(b);
    let link: Link | null = null;
    const enter = async () => {
      link = await net.join(CODE);
      link.onData((d) => void b.got.push(d as ToGuest));
      link.onClose(() => (link = null));
      link.send({ t: 'hello', v: PROTOCOL, token: `secret-${name}`, player: name, profile: profile(name) });
    };
    setInterval(() => (link ? link.send({ t: 'ping' }) : void enter().catch(() => undefined)), 4000);
    void enter();
    await pass(400);
    return b;
  }

  it('an old tab hears nothing new, and still finds the next host under the same code', async () => {
    const { web, host, guests } = await table(FOUR);
    const old = await oldTab(web, 'Old');
    await pass(3000);
    host.host!.start();
    await pass(2000);
    const known = new Set(['welcome', 'lobby', 'avatar', 'game', 'art', 'sticker', 'reject', 'refused', 'pong', 'bye']);
    expect(old.got.filter((m) => !known.has(m.t))).toEqual([]);
    const hand = old.view.hand;
    web.kill(host);
    await pass(60_000);
    expect(bosses([...guests, old])).toHaveLength(1);
    // A bot may have played one card for it in the meantime.
    expect(hand.filter((c) => old.view.hand.includes(c)).length).toBeGreaterThanOrEqual(hand.length - 1);
    expect(old.got.filter((m) => !known.has(m.t))).toEqual([]);
    const boss = guests.find((g) => g.host)!;
    boss.room.leave();
    await pass(20_000);
    expect(bosses([...guests.filter((g) => g !== boss), old])).toHaveLength(1);
    expect(old.boss).not.toBe(boss.name);
  });

  it('a new tab behaves as before when the host’s tab is old', async () => {
    const web = new Web();
    const old = new Browser('Host', web);
    const opening = web.adapter(old).host(CODE);
    await pass(200);
    const game = new HostGame(CODE, await opening, { game: 'anun', rules: {} });
    game.attachLocal('secret-Host', profile('Host'), () => {});
    const guests = ['Ann', 'Bob', 'Cat'].map((n) => new Browser(n, web));
    for (const g of guests) void g.room.join();
    await pass(1000);
    game.start();
    await pass(1000);
    expect(guests.map((g) => g.view.me)).toEqual([1, 2, 3]);
    web.kill(old);
    await pass(120_000);
    expect(guests.map((g) => g.news)).toEqual([['host', 'lost'], ['host', 'lost'], ['host', 'lost']]);
  });
});
