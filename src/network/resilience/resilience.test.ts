import { describe, expect, it } from 'vitest';
import { applyAction, chooseAction, createMatch, DRAW2, viewFor, type Action, type GameState } from '../../games/anun/engine';
import { HeartbeatMonitor, toSignal, type PeerState } from './heartbeatMonitor';
import {
  candidateFor,
  electionOrder,
  HostMigration,
  makeRoster,
  meetingCode,
  TurnInbox,
  TurnOutbox,
  type Effect,
  type MigrationMessage,
  type OwnedTurn,
  type PeerFacts,
  type Phase,
  type Roster,
  type Turn,
} from './hostMigration';
import { keepPiece, openBackup, sealBackup, type BackupPiece } from './sealedBackup';
import { LEASE, SeatLedger, SessionIdentity, type TextStore } from './sessionIdentity';
import { applyPatch, compareStamps, diff, SnapshotGuest, SnapshotHost, type Stamp, type SyncMessage } from './snapshotSync';

/* ------------------------------------------------------------ helpers */

function memory(): TextStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}
const broken: TextStore = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('full');
  },
  removeItem: () => {
    throw new Error('blocked');
  },
};

/** One browser: every tab has its own sessionStorage, and they all share localStorage. */
function browser() {
  const shared = memory();
  const clock = { now: 1_000_000 };
  let ids = 0;
  const open = (tab: TextStore | null = memory(), local: TextStore | null = shared) =>
    new SessionIdentity({ tab, browser: local, now: () => clock.now, newId: () => `id-${++ids}` });
  return { clock, open };
}

/* ------------------------------------------------------------ who is who */

describe('identity of a player', () => {
  it('survives a reload, and a tab that was closed and opened again', () => {
    const b = browser();
    const tab = memory();
    const first = b.open(tab);
    const me = first.in('ROOM42');
    expect(b.open(tab).in('ROOM42')).toEqual(me);

    const closing = b.open(tab);
    closing.in('ROOM42');
    closing.release();
    expect(b.open().in('ROOM42')).toEqual(me);
  });

  it('gives a second tab that is open at the same time a player of its own', () => {
    const b = browser();
    const one = b.open().in('ROOM42');
    const two = b.open().in('ROOM42');
    expect(two.playerId).not.toBe(one.playerId);
    expect(two.sessionToken).not.toBe(one.sessionToken);
  });

  it('lets only the newest of two copies of one tab go on', () => {
    const b = browser();
    const tab = memory();
    const original = b.open(tab);
    const me = original.in('ROOM42');
    // "Duplicate tab" copies sessionStorage.
    const copy = b.open({ ...memory(), getItem: tab.getItem });
    expect(copy.in('ROOM42')).toEqual(me);
    expect(copy.beat()).toBe(true);
    expect(original.beat()).toBe(false);
    original.take();
    expect([original.beat(), copy.beat()]).toEqual([true, false]);
  });

  it('takes over from a tab that has been silent for long', () => {
    const b = browser();
    const me = b.open().in('ROOM42');
    b.clock.now += LEASE + 1;
    expect(b.open().in('ROOM42')).toEqual(me);
  });

  it('takes over at once from a tab that was killed without a goodbye, but never from one that is still there', () => {
    const b = browser();
    const [killed, alive] = [b.open(), b.open()];
    const [mine, other] = [killed.in('ROOM42'), alive.in('ROOM42')];
    const next = b.open();
    next.sweep(new Set([alive.page, next.page]));
    expect(next.in('ROOM42')).toEqual(mine);
    expect(alive.beat()).toBe(true);
    expect(alive.in('ROOM42')).toEqual(other);
  });

  it('uses another secret in every room, so that one host cannot pose as the player elsewhere', () => {
    const me = browser().open();
    const [a, b] = [me.in('AAAAAA'), me.in('BBBBBB')];
    expect(a.playerId).toBe(b.playerId);
    expect(a.sessionToken).not.toBe(b.sessionToken);
    expect(me.in('AAAAAA')).toEqual(a);
  });

  it('never loses the secret of a room it is still in', () => {
    const b = browser();
    const me = b.open();
    const seat = me.in('ROOM42');
    for (let hour = 0; hour < 30; hour++) {
      b.clock.now += 3_600_000;
      me.beat();
    }
    expect(me.in('ROOM42')).toEqual(seat);
  });

  it('works without any storage, and with rubbish in it', () => {
    const b = browser();
    for (const store of [null, broken]) {
      const me = b.open(store, store);
      expect(me.in('ROOM42')).toEqual(me.in('ROOM42'));
      expect(me.beat()).toBe(true);
      me.release();
    }
    const odd = memory();
    odd.setItem('anun.player', '{"id":7}');
    odd.setItem('anun.players', '[null,{"id":"x","tokens":3}]');
    expect(b.open(odd, odd).in('ROOM42').playerId).toMatch(/^id-/);
  });
});

describe('seats of a room', () => {
  const ann = { playerId: 'ann', sessionToken: 'secret-a' };

  it('gives a returning player the same seat and hangs up the old line', () => {
    const seats = new SeatLedger<string>();
    expect(seats.claim(ann, 'line-1')).toEqual({ kind: 'unknown' });
    seats.assign('seat-3', ann, 'line-1');
    expect(seats.claim(ann, 'line-2')).toEqual({ kind: 'returned', seat: 'seat-3', replaced: 'line-1' });
    // The old line closes late. That must not take the seat away from the new one.
    expect(seats.drop('seat-3', 'line-1')).toBe(false);
    expect(seats.drop('seat-3', 'line-2')).toBe(true);
    expect(seats.claim(ann, 'line-3')).toEqual({ kind: 'returned', seat: 'seat-3', replaced: null });
  });

  it('refuses a known player id without its secret, and leaves the owner alone', () => {
    const seats = new SeatLedger<string>();
    seats.assign('seat-3', ann, 'line-1');
    for (const sessionToken of ['guess', '', undefined, 7]) {
      expect(seats.claim({ playerId: 'ann', sessionToken }, 'thief').kind).toBe('refused');
    }
    expect(seats.drop('seat-3', 'line-1')).toBe(true);
  });

  it('still knows older tabs, which send a token only', () => {
    const seats = new SeatLedger<string>();
    seats.assign('seat-1', { sessionToken: 'old-tab' }, 'line-1');
    expect(seats.claim({ sessionToken: 'old-tab' }, 'line-2')).toMatchObject({ kind: 'returned', seat: 'seat-1' });
    // The same tab, reloaded into the newer version.
    expect(seats.claim({ playerId: 'bob', sessionToken: 'old-tab' }, 'line-3')).toMatchObject({ kind: 'returned', seat: 'seat-1' });
    expect(seats.claim({ playerId: 'bob', sessionToken: 'other' }, 'line-4').kind).toBe('refused');
  });

  it('remembers everybody when the room moves to another host, and forgets who was removed', () => {
    const seats = new SeatLedger<string>();
    seats.assign('seat-3', ann, 'line-1');
    const moved = new SeatLedger<string>(JSON.parse(JSON.stringify(seats.save())));
    expect(moved.claim(ann, 'line-9')).toEqual({ kind: 'returned', seat: 'seat-3', replaced: null });
    moved.forget('seat-3');
    expect(moved.claim(ann, 'line-10')).toEqual({ kind: 'unknown' });
  });
});

/* ------------------------------------------------------------ heartbeat */

describe('heartbeat', () => {
  function line() {
    const clock = { now: 0 };
    const m = new HeartbeatMonitor(() => clock.now);
    m.add('host');
    const pass = (ms: number) => {
      for (let left = ms; left > 0; left -= 1000) {
        clock.now += Math.min(1000, left);
        m.check();
      }
    };
    /** One question answered after `ms`. */
    const answer = (ms: number) => {
      const id = m.ping('host');
      pass(ms);
      m.pong('host', id);
    };
    const state = () => m.health('host')!.state;
    return { m, clock, pass, answer, state };
  }

  it('goes from strong to weak to reconnecting to offline, and back', () => {
    const { m, pass, answer, state } = line();
    const seen: PeerState[] = [state()];
    const step = (does: () => void) => {
      does();
      seen.push(state());
    };
    step(() => answer(40));
    step(() => [600, 600, 600].forEach(answer));
    m.ping('host');
    step(() => pass(5500));
    step(() => pass(9000));
    step(() => answer(40));
    expect(seen).toEqual(['reconnecting', 'strong', 'weak', 'reconnecting', 'offline', 'weak']);
  });

  it('measures the round trip and how much it wobbles', () => {
    const { m, answer } = line();
    [100, 100, 100].forEach(answer);
    expect(m.health('host')).toMatchObject({ rttMs: 100, jitterMs: 0 });
    [40, 400, 40, 400, 40, 400].forEach(answer);
    const h = m.health('host')!;
    expect(h.jitterMs).toBeGreaterThan(100);
    expect(h.state).toBe('weak');
  });

  it('does not flicker around a limit', () => {
    const { answer, state } = line();
    answer(400);
    const seen = new Set<PeerState>();
    for (const ms of [240, 260, 235, 265, 245]) {
      answer(ms);
      seen.add(state());
    }
    expect([...seen]).toEqual(['weak']);

    // Answers that are always just too late: alive, but not back.
    const slow = line();
    slow.answer(50);
    seen.clear();
    for (let i = 0; i < 4; i++) {
      slow.m.ping('host');
      slow.pass(5100);
      seen.add(slow.state());
      slow.m.pong('host');
      seen.add(slow.state());
    }
    expect([...seen]).toEqual(['reconnecting']);
  });

  it('forgives one slow answer among quick ones', () => {
    const { answer, state } = line();
    for (const ms of [40, 40, 40, 420, 40]) {
      answer(ms);
      expect(state(), `${ms} ms`).toBe('strong');
    }
  });

  it('reports each change once, and a closed channel at once', () => {
    const { m, clock, answer } = line();
    m.check();
    answer(40);
    expect(m.check()).toEqual([{ peer: 'host', was: 'reconnecting', state: 'strong' }]);
    expect(m.check()).toEqual([]);
    m.closed('host');
    expect(m.check()).toEqual([{ peer: 'host', was: 'strong', state: 'reconnecting' }]);
    for (let i = 0; i < 15; i++) {
      clock.now += 1000;
      m.check();
    }
    expect(m.health('host')!.state).toBe('offline');
  });

  it('does not blame others for the time this device was asleep', () => {
    const { m, clock, answer, state } = line();
    answer(40);
    m.ping('host');
    clock.now += 10 * 60_000;
    m.check();
    expect(state()).toBe('reconnecting');
    answer(40);
    expect(state()).toBe('strong');
  });

  it('speaks the language of the Wi-Fi sign', () => {
    const { m, answer } = line();
    expect(toSignal(m.health('host')!)).toBe('connecting');
    answer(40);
    expect(toSignal(m.health('host')!)).toBe('strong');
    [900, 900, 900, 900, 900].forEach(answer);
    expect(m.health('host')!.state).toBe('weak');
    expect(toSignal(m.health('host')!)).toBe('poor');
    expect(toSignal({ state: 'offline', poor: false })).toBe('offline');
  });
});

/* ------------------------------------------------------------ catching up */

describe('snapshots', () => {
  interface View {
    hand: number[];
    counts: number[];
    turn: number;
    result: { winner: number } | null;
    log: string[];
  }
  const viewAt = (n: number): View => ({
    hand: Array.from({ length: 7 + (n % 3) }, (_, i) => i * 3 + n),
    counts: [7, 7 + (n % 3), 7],
    turn: n % 3,
    result: n % 5 === 4 ? { winner: n } : null,
    log: Array.from({ length: 40 }, (_, i) => `a line that never changes ${i}`),
  });
  /** Everything travels as JSON, like on the relay. */
  const wire = <T>(m: T): T => JSON.parse(JSON.stringify(m)) as T;

  function table(keep?: number) {
    const host = new SnapshotHost<View>({ term: 0, version: 0 }, keep);
    let n = 0;
    const move = (): SyncMessage<View> => wire(host.publish(new Map([['ann', viewAt(++n)]])).get('ann')!);
    return { host, move, now: () => viewAt(n) };
  }

  it('sends the whole view once and then only what changed', () => {
    const { move, now } = table();
    const ann = new SnapshotGuest<View>();
    const first = move();
    expect(first.t).toBe('full');
    expect(ann.take(first)).toMatchObject({ kind: 'applied', state: now() });
    for (let i = 0; i < 8; i++) {
      const m = move();
      expect(m.t).toBe('delta');
      expect(JSON.stringify(m).length).toBeLessThan(JSON.stringify(first).length / 3);
      expect(ann.take(m)).toMatchObject({ kind: 'applied', state: now() });
    }
    expect(ann.stamp).toEqual({ term: 0, version: 9 });
  });

  it('brings a peer that was away up to date with a single message', () => {
    const { host, move, now } = table();
    const ann = new SnapshotGuest<View>();
    ann.take(move());
    for (let i = 0; i < 5; i++) move();
    const m = wire(host.catchUp('ann', ann.stamp)!);
    expect(m.t).toBe('delta');
    expect(ann.take(m)).toMatchObject({ kind: 'applied', state: now() });
    // Nothing missed: the answer is as short as it can be.
    expect(host.catchUp('ann', ann.stamp)).toMatchObject({ t: 'delta', patch: [] });
  });

  it('falls back to the whole view when the history does not reach back far enough', () => {
    const { host, move, now } = table(4);
    const ann = new SnapshotGuest<View>();
    ann.take(move());
    for (let i = 0; i < 4; i++) move();
    const m = wire(host.catchUp('ann', ann.stamp)!);
    expect(m.t).toBe('full');
    expect(ann.take(m)).toMatchObject({ kind: 'applied', state: now() });
    expect(host.catchUp('ann', null)?.t).toBe('full');
    expect(host.catchUp('nobody', null)).toBeNull();
  });

  it('rejects old, repeated and out-of-order versions without touching the picture', () => {
    const { host, move } = table();
    const ann = new SnapshotGuest<View>();
    const [one, two, three, four] = [move(), move(), move(), move()];
    ann.take(one);
    ann.take(two);
    // The third is still on its way when the fourth arrives.
    expect(ann.take(four)).toEqual({ kind: 'gap', have: { term: 0, version: 2 } });
    expect(ann.state).toEqual(viewAt(2));
    expect(ann.take(wire(host.catchUp('ann', ann.stamp)!)).kind).toBe('applied');
    for (const late of [one, two, three, four]) expect(ann.take(late)).toEqual({ kind: 'stale' });
    expect(ann.stamp).toEqual({ term: 0, version: 4 });
    expect(ann.state).toEqual(viewAt(4));
  });

  it('notices when its own copy went wrong, and heals', () => {
    const { host, move, now } = table();
    const ann = new SnapshotGuest<View>();
    ann.take(move());
    ann.state!.turn = 99;
    ann.state!.log[3] = 'not what the host has';
    expect(ann.take(move())).toEqual({ kind: 'gap', have: null });
    expect(ann.take(wire(host.catchUp('ann', null)!))).toMatchObject({ kind: 'applied', state: now() });
  });

  it('follows a new host even when it restarts from a lower version, and never goes back to the old one', () => {
    const { move } = table();
    const ann = new SnapshotGuest<View>();
    const old = [move(), move(), move()];
    old.forEach((m) => ann.take(m));
    const next = new SnapshotHost<View>({ term: 1, version: 1 });
    expect(ann.take(wire(next.publish(new Map([['ann', viewAt(70)]])).get('ann')!))).toMatchObject({ kind: 'applied', state: viewAt(70) });
    expect(ann.take(move())).toEqual({ kind: 'stale' });
    expect(compareStamps({ term: 1, version: 2 }, { term: 0, version: 900 })).toBeGreaterThan(0);
  });

  it('lets a host that reloaded with a slightly older table be believed again', () => {
    const { move } = table();
    const ann = new SnapshotGuest<View>();
    for (let i = 0; i < 6; i++) ann.take(move());
    const back = new SnapshotHost<View>({ term: 0, version: 4 });
    back.publish(new Map([['ann', viewAt(50)]]));
    expect(ann.take(wire(back.catchUp('ann', ann.stamp)!))).toMatchObject({ kind: 'applied', state: viewAt(50) });
    expect(ann.take(wire(back.publish(new Map([['ann', viewAt(51)]])).get('ann')!))).toMatchObject({ kind: 'applied', state: viewAt(51) });
    // A made-up number cannot run the counter away.
    back.catchUp('ann', { term: 0, version: 1e12 });
    expect(back.stamp.version).toBeLessThan(100);
  });

  it('turns any value into any other', () => {
    let seed = 7;
    const dice = (n: number): number => (seed = (seed * 48271) % 2147483647) % n;
    const make = (depth: number): unknown => {
      const kind = dice(depth > 0 ? 6 : 4);
      if (kind === 0) return null;
      if (kind === 1) return dice(4);
      if (kind === 2) return `s${dice(3)}`;
      if (kind === 3) return dice(2) === 0;
      if (kind === 4) return Array.from({ length: dice(5) }, () => make(depth - 1));
      return Object.fromEntries(Array.from({ length: dice(5) }, () => [`k${dice(5)}`, make(depth - 1)]));
    };
    for (let i = 0; i < 400; i++) {
      const [a, b] = [make(3), make(3)];
      const before = JSON.stringify(a);
      expect(applyPatch(a, wire(diff(a, b)))).toEqual(b);
      expect(JSON.stringify(a)).toBe(before);
    }
    expect(() => applyPatch({}, [{ at: ['__proto__', 'x'], set: 1 }])).toThrow();
  });
});

/* ------------------------------------------------------------ the sealed backup */

describe('sealed backup', () => {
  const secret = { hands: [[1, 2, 3], [40, 41]], note: 'карти' };
  const at: Stamp = { term: 0, version: 12 };

  it('opens for a majority of its keepers and for nobody alone', async () => {
    const pieces = await sealBackup(secret, at, ['ann', 'bob', 'cat']);
    const [a, b, c] = [pieces.get('ann')!, pieces.get('bob')!, pieces.get('cat')!];
    for (const pair of [[a, b], [b, c], [c, a], [a, b, c]]) expect(await openBackup(pair)).toEqual(secret);
    for (const one of [a, b, c]) {
      expect(await openBackup([one])).toBeNull();
      expect(await openBackup([one, one])).toBeNull();
      // Claiming that one share is enough does not make it so.
      expect(await openBackup([{ ...one, need: 1 }])).toBeNull();
      expect(JSON.stringify(one)).not.toContain('карти');
    }
  });

  it('does not open when a share or the content was changed', async () => {
    const pieces = await sealBackup(secret, at, ['ann', 'bob']);
    const other = await sealBackup(secret, at, ['ann', 'bob']);
    const [a, b] = [pieces.get('ann')!, pieces.get('bob')!];
    expect(await openBackup([a, { ...b, share: other.get('bob')!.share }])).toBeNull();
    expect(await openBackup([a, b].map((p) => ({ ...p, stamp: { term: 0, version: 99 } })))).toBeNull();
    expect(await openBackup([a, { ...b, share: '???' }])).toBeNull();
  });

  it('keeps the last few versions, newest last', async () => {
    let kept: BackupPiece[] = [];
    for (const version of [1, 2, 4, 3, 5]) kept = keepPiece(kept, (await sealBackup(secret, { term: 0, version }, ['ann', 'bob'])).get('ann')!);
    expect(kept.map((p) => p.stamp.version)).toEqual([3, 4, 5]);
  });
});

/* ------------------------------------------------------------ a new host */

const facts = (id: string, more: Partial<PeerFacts> = {}): PeerFacts => ({ id, human: true, online: true, rttMs: 40, since: 0, ...more });
const roster = (peers: PeerFacts[], more: Partial<Roster> = {}): Roster => makeRoster(peers, { term: 0, version: 1, host: 'host', door: 'k3y', loneGuest: false, ...more });

describe('election', () => {
  it('prefers a quick line, then whoever has been here longest, then the id', () => {
    const r = roster([
      facts('host'),
      facts('slow', { rttMs: 400, since: 1 }),
      facts('young', { rttMs: 35, since: 9 }),
      facts('old', { rttMs: 45, since: 2 }),
      facts('b-twin', { rttMs: 90, since: 5 }),
      facts('a-twin', { rttMs: 90, since: 5 }),
    ]);
    // A few milliseconds decide nothing.
    expect(electionOrder(r)).toEqual(['old', 'young', 'a-twin', 'b-twin', 'slow']);
    // One candidate per term. After the last one it is the first one's turn again.
    expect([1, 2, 5, 6].map((term) => candidateFor(r, term))).toEqual(['old', 'young', 'slow', 'old']);
  });

  it('gives everybody the same answer, whatever order they know each other in', () => {
    const peers = ['host', 'ann', 'bob', 'cat', 'dan'].map((id, i) => facts(id, { rttMs: 30 * i, since: 50 - i }));
    const order = electionOrder(roster(peers));
    for (let i = 0; i < peers.length; i++) expect(electionOrder(roster([...peers.slice(i), ...peers.slice(0, i)]))).toEqual(order);
  });

  it('never chooses a bot or somebody who is away', () => {
    const r = roster([facts('host'), facts('bot', { human: false, rttMs: 0 }), facts('away', { online: false, rttMs: 1 }), facts('ann'), facts('bob')]);
    expect(electionOrder(r)).toEqual(['ann', 'bob']);
  });

  it('trusts a single guest with the whole table only when asked to', () => {
    const two = [facts('host'), facts('ann'), facts('bot', { human: false })];
    expect(roster(two)).toMatchObject({ need: 0 });
    expect(candidateFor(roster(two), 1)).toBe('host');
    expect(roster(two, { loneGuest: true })).toMatchObject({ need: 1 });
    expect(candidateFor(roster(two, { loneGuest: true }), 1)).toBe('ann');
  });

  it('meets where only the players of this room can find each other', () => {
    const r = roster([facts('host'), facts('ann'), facts('bob')]);
    expect(meetingCode('ROOM42', r, 'ann')).toMatch(/^ROOM42-[\w-]+$/);
    expect(new Set([meetingCode('ROOM42', r, 'ann'), meetingCode('ROOM42', r, 'bob'), meetingCode('ROOM42', { ...r, door: 'other' }, 'ann')]).size).toBe(3);
    // Whoever noticed the loss later is a few terms behind, and still has to find the others.
    expect(meetingCode('ROOM42', { ...r, term: 7 }, 'ann')).toBe(meetingCode('ROOM42', r, 'ann'));
  });
});

describe('numbered turns', () => {
  const seen: Stamp = { term: 0, version: 4 };

  it('are played once, however often they arrive', () => {
    const out = new TurnOutbox('run-1');
    const box = new TurnInbox();
    const [one, two] = [out.add({ type: 'draw' }, seen), out.add({ type: 'pass' }, seen)];
    expect([box.accept('ann', one), box.accept('ann', two), box.accept('ann', one), box.accept('ann', two)]).toEqual([true, true, false, false]);
    expect(box.accept('bob', one)).toBe(true);
    // The numbers move to the next host together with the table.
    const next = new TurnInbox(JSON.parse(JSON.stringify(box.save())));
    expect(out.recent().filter((t) => next.accept('ann', t))).toEqual([]);
    // A reloaded page counts from one again. Older tabs do not count at all.
    expect(next.accept('ann', new TurnOutbox('run-2').add({ type: 'draw' }, seen))).toBe(true);
    expect(next.accept('ann', undefined)).toBe(true);
  });

  it('are not offered again once the rules have refused them', () => {
    const out = new TurnOutbox('run-1');
    const turn = out.add({ type: 'draw' }, seen);
    out.refused(turn.n);
    expect(out.recent()).toEqual([]);
  });
});

/** Everything that a table is, as the host seals it. */
interface Match {
  game: GameState;
  played: ReturnType<TurnInbox['save']>;
}
type Wire = { k: 'machine'; m: MigrationMessage } | { k: 'piece'; piece: BackupPiece } | { k: 'seen'; stamp: Stamp } | { k: 'turn'; turn: Turn };

/** One browser at the table, wired up the way the game would do it. */
class Seat {
  alive = true;
  /** Hosts and lets the match go on. */
  running = false;
  match: Match | null = null;
  stamp: Stamp = { term: 0, version: 0 };
  taken: { stamp: Stamp; match: Match } | null = null;
  pieces: BackupPiece[] = [];
  /** The page at the other end of the line to the host. */
  line: Seat | null = null;
  /** Turns that arrived while the host stands still. */
  waiting: OwnedTurn[] = [];
  /** The table on this player's screen. */
  seen: Stamp = { term: 0, version: 0 };
  gaveUp = false;
  path: Phase[] = [];
  outbox: TurnOutbox;
  machine: HostMigration;
  heart: HeartbeatMonitor;

  constructor(
    readonly id: string,
    readonly world: World,
    first: Roster,
    returning = false,
  ) {
    this.outbox = new TurnOutbox(`${id}-${world.now}`);
    this.heart = new HeartbeatMonitor(() => world.now);
    this.machine = new HostMigration(
      id,
      first,
      { pieces: () => this.pieces, turns: () => this.outbox.recent(), played: () => this.stamp.version },
      { returning },
    );
    this.running = this.machine.leading && this.machine.phase === 'stable';
    this.watch();
  }

  private watch(): void {
    for (const id of this.world.names) this.heart.remove(id);
    const { roster: r, leading } = this.machine;
    for (const p of r.peers) if (p.human && p.id !== this.id && (leading || p.id === r.host)) this.heart.add(p.id);
  }

  async run(effects: Effect[]): Promise<void> {
    for (const e of effects) {
      if (e.do === 'send') this.world.post(this.id, e.to, { k: 'machine', m: e.message });
      if (e.do === 'pause') this.running = false;
      if (e.do === 'resume') {
        this.running = true;
        for (const t of this.waiting.splice(0)) await this.playNow(t);
      }
      if (e.do === 'term') this.stamp = { ...this.stamp, term: e.term };
      if (e.do === 'giveUp') this.gaveUp = true;
      if (e.do === 'take') {
        const match = await openBackup<Match>(e.pieces);
        if (!match) await this.run(this.machine.failed(e.term, this.world.now));
        else {
          const box = new TurnInbox(match.played);
          let { game } = match;
          for (const t of e.turns) game = this.play(box, game, t) ?? game;
          this.taken = { stamp: e.stamp, match: { game, played: box.save() } };
          await this.run(this.machine.ready(e.term, this.world.now));
        }
      }
      if (e.do === 'lead') {
        this.match = this.taken!.match;
        this.stamp = { term: e.term, version: this.taken!.stamp.version };
        this.running = true;
        this.watch();
        await this.publish();
        // Moves of its own, made while nobody was there to take them.
        for (const t of this.outbox.recent()) await this.playNow({ ...t, player: this.id });
      }
      if (e.do === 'follow') {
        this.match = null;
        this.running = false;
        this.waiting = [];
        this.line = null;
        this.watch();
      }
      if (this.path.at(-1) !== this.machine.phase) this.path.push(this.machine.phase);
    }
    if (this.path.at(-1) !== this.machine.phase) this.path.push(this.machine.phase);
  }

  private play(box: TurnInbox, game: GameState, t: OwnedTurn): GameState | null {
    if (!box.accept(t.player, t)) return null;
    const r = applyAction(game, { ...(t.action as Action), seat: this.world.names.indexOf(t.player) } as Action);
    return r.ok ? r.state : null;
  }

  /** Every change of the table: one sealed piece for each keeper, and the news for everybody. */
  async publish(): Promise<void> {
    this.stamp = { ...this.stamp, version: this.stamp.version + 1 };
    const { peers, need } = this.machine.roster;
    const sealed = await sealBackup(this.match, this.stamp, peers.filter((p) => p.keeper).map((p) => p.id), need);
    for (const [id, piece] of sealed) this.world.post(this.id, id, { k: 'piece', piece });
    for (const p of peers) if (p.human && p.id !== this.id) this.world.post(this.id, p.id, { k: 'seen', stamp: this.stamp });
  }

  async hear(from: string, w: Wire): Promise<void> {
    this.heart.heard(from);
    if (w.k === 'machine') await this.run(this.machine.receive(from, w.m, this.world.now));
    else if (w.k === 'piece') this.pieces = keepPiece(this.pieces, w.piece);
    else if (w.k === 'seen') this.seen = compareStamps(w.stamp, this.seen) > 0 ? w.stamp : this.seen;
    else await this.playNow({ ...w.turn, player: from });
  }

  private async playNow(t: OwnedTurn): Promise<void> {
    if (!this.running) return void (this.machine.leading && this.waiting.push(t));
    const box = new TurnInbox(this.match!.played);
    const game = this.play(box, this.match!.game, t);
    if (!game) return;
    this.match = { game, played: box.save() };
    await this.publish();
  }

  async act(action: object): Promise<void> {
    const turn = this.outbox.add(action, this.machine.leading ? this.stamp : this.seen);
    if (this.machine.leading) await this.playNow({ ...turn, player: this.id });
    else if (this.line) this.world.post(this.id, this.line.id, { k: 'turn', turn });
  }

  /** Every new line starts with a hello and the moves that may have been lost with the last one. */
  private dial(): void {
    const { host, leading } = this.machine;
    const there = host && !leading && this.world.reach(this.id, host) ? this.world.at(host) : null;
    if (there && there !== this.line) for (const turn of this.outbox.recent()) this.world.post(this.id, there.id, { k: 'turn', turn });
    this.line = there;
  }

  async beat(): Promise<void> {
    const changes = this.heart.check();
    for (const c of changes) await this.run(this.machine.contact(c.peer, c.state, this.world.now));
    if (this.machine.leading && changes.length) {
      const keepers = (): string => this.machine.roster.peers.filter((p) => p.keeper).map((p) => p.id).join();
      const before = keepers();
      const now = this.machine.roster.peers.map((p) => {
        const h = this.heart.health(p.id);
        // Silence for a moment changes nothing yet, in either direction.
        return h ? { ...p, online: h.state === 'reconnecting' ? p.online : h.state !== 'offline', rttMs: h.rttMs } : p;
      });
      await this.run(this.machine.update(now));
      // The old pieces belong to people who may be gone.
      if (keepers() !== before) await this.publish();
    }
    await this.run(this.machine.tick(this.world.now));
    this.dial();
  }
}

const STEP = 500;

/** A table with a clock that only moves when told to, and a network that takes one step per message. */
class World {
  now = 0;
  seats = new Map<string, Seat>();
  /** Pairs that cannot reach each other. */
  cut: (a: string, b: string) => boolean = () => false;
  private mail: { from: string; to: string; w: Wire }[] = [];

  constructor(
    readonly names: string[],
    more: Partial<Roster> = {},
    bots: string[] = [],
  ) {
    const peers = [...names, ...bots].map((id, i) => facts(id, { human: !bots.includes(id), since: i }));
    const first = roster(peers, { host: names[0]!, ...more });
    for (const id of names) this.seats.set(id, new Seat(id, this, first));
  }

  static async open(names: string[], more: Partial<Roster> = {}, bots: string[] = []): Promise<World> {
    const w = new World(names, more, bots);
    const host = w.at(names[0]!);
    host.match = { game: createMatch({ players: names.length + bots.length, rules: { sevenZero: false }, seed: 11 }).state, played: {} };
    await host.publish();
    await w.pass(3000);
    return w;
  }

  at(id: string): Seat {
    return this.seats.get(id)!;
  }

  post(from: string, to: string, w: Wire): void {
    if (this.at(from).alive) this.mail.push(JSON.parse(JSON.stringify({ from, to, w })) as { from: string; to: string; w: Wire });
  }

  reach(a: string, b: string): boolean {
    return !!this.seats.get(a)?.alive && !!this.seats.get(b)?.alive && !this.cut(a, b) && !this.cut(b, a);
  }

  async pass(ms: number, until: () => boolean = () => false): Promise<void> {
    for (const end = this.now + ms; this.now < end && !until(); ) {
      this.now += STEP;
      const mail = this.mail;
      this.mail = [];
      for (const { from, to, w } of mail) if (this.reach(from, to)) await this.at(to).hear(from, w);
      for (const s of this.seats.values()) {
        if (!s.alive) continue;
        if (this.now % 2000 === 0) {
          for (const id of this.names) {
            const n = s.heart.health(id) && s.heart.ping(id);
            if (n && this.reach(s.id, id)) s.heart.pong(id, n);
          }
        }
        await s.beat();
      }
    }
  }

  kill(...ids: string[]): void {
    for (const id of ids) Object.assign(this.at(id), { alive: false, running: false });
  }

  /** The page of a host comes back from its own save. */
  reload(id: string): void {
    const old = this.at(id);
    const s = new Seat(id, this, old.machine.roster, true);
    Object.assign(s, { match: old.match, stamp: old.stamp, pieces: old.pieces });
    this.seats.set(id, s);
  }

  hosts(): string[] {
    return [...this.seats.values()].filter((s) => s.alive && s.running).map((s) => s.id);
  }

  /** Whom every living player follows. */
  views(): (string | null)[] {
    return [...this.seats.values()].filter((s) => s.alive).map((s) => s.machine.host);
  }

  /** The move that a sensible player would make now. */
  move(game: GameState): { who: string; action: Action } {
    return { who: this.names[game.turn]!, action: chooseAction(viewFor(game, game.turn), 'smart', () => 0.5) };
  }
}

describe('a new host takes over', () => {
  const FOUR = ['host', 'ann', 'bob', 'cat'];

  it('replays lost turns in the order in which they were made', async () => {
    const r = roster([facts('host'), facts('ann'), facts('bob')]);
    const pieces = await sealBackup({}, { term: 2, version: 3 }, ['ann', 'bob'], r.need);
    const turn = (n: number, term: number, version: number): Turn => ({ run: 'x', n, base: { term, version }, action: n });
    const supply = { pieces: () => [pieces.get('ann')!], turns: () => [turn(1, 1, 30), turn(2, 2, 3), turn(3, 1, 31)], played: () => 0 };
    const ann = new HostMigration('ann', r, supply);
    ann.contact('host', 'offline', 0);
    // bob saw a table of a later term, although its number is lower. And ann's third move stays her third.
    const ballot = { t: 'ballot', term: 1, roster: r, pieces: [pieces.get('bob')!], turns: [turn(1, 2, 2)] };
    const take = ann.receive('bob', ballot, 0).find((e) => e.do === 'take')!;
    expect(take.turns.map((t) => `${t.player}${t.n}`)).toEqual(['ann1', 'bob1', 'ann2', 'ann3']);
  });

  it('waits out a short silence without any election', async () => {
    const w = await World.open(FOUR);
    w.cut = (a) => a === 'host';
    await w.pass(9000);
    expect(w.at('ann').machine.phase).toBe('host_suspected');
    // The host stands still as well, so that bots do not play for people who are about to be back.
    expect(w.hosts()).toEqual([]);
    w.cut = () => false;
    await w.pass(5000);
    expect(w.views()).toEqual(['host', 'host', 'host', 'host']);
    expect(w.hosts()).toEqual(['host']);
    expect(w.at('ann').path).toEqual(['stable', 'host_suspected', 'stable']);
    expect(w.at('ann').machine.term).toBe(0);
  });

  it('continues with the same hands, turn, direction and pending cards', async () => {
    const w = await World.open(FOUR, {}, ['robot']);
    const host = w.at('host');
    host.match!.game = { ...host.match!.game, turn: 2, dir: -1, stack: 4, stackRank: DRAW2, phase: 'play' };
    await host.publish();
    await w.pass(1000);
    const before = structuredClone(host.match!.game);
    w.kill('host');
    await w.pass(30_000);
    expect(w.views()).toEqual(['ann', 'ann', 'ann']);
    expect(w.hosts()).toEqual(['ann']);
    expect(w.at('ann').match!.game).toEqual(before);
    expect(w.at('ann').machine.term).toBe(1);
    for (const id of ['ann', 'bob', 'cat']) expect(w.at(id).path, id).toEqual(['stable', 'host_suspected', 'electing', 'migrating', 'stable']);
  });

  it('plays a move that was on its way to the dying host exactly once', async () => {
    const w = await World.open(FOUR);
    const host = w.at('host');
    host.match!.game = { ...host.match!.game, turn: 1, stack: 0, phase: 'play' };
    await host.publish();
    await w.pass(1000);
    const { who, action } = w.move(host.match!.game);
    const want = applyAction(host.match!.game, action);
    await w.at(who).act(action);
    w.kill('host');
    await w.pass(40_000);
    expect(want.ok && w.at('ann').match!.game).toEqual(want.ok && want.state);

    // This one arrives, and must not be played again after the next change of hosts.
    const next = w.move(w.at('ann').match!.game);
    await w.at(next.who).act(next.action);
    await w.pass(2000);
    const after = structuredClone(w.at('ann').match!.game);
    w.kill('ann');
    await w.pass(40_000);
    expect(w.hosts()).toEqual(['bob']);
    expect(w.at('bob').match!.game).toEqual(after);
  });

  it('passes over a candidate who vanished together with the host', async () => {
    const w = await World.open(FOUR);
    const before = structuredClone(w.at('host').match!.game);
    w.kill('host', 'ann');
    await w.pass(40_000);
    expect(w.views()).toEqual(['bob', 'bob']);
    expect(w.hosts()).toEqual(['bob']);
    expect(w.at('bob').match!.game).toEqual(before);
  });

  it('chooses again when the candidate dies while taking over', async () => {
    const w = await World.open(FOUR);
    const before = structuredClone(w.at('host').match!.game);
    w.kill('host');
    await w.pass(30_000, () => w.at('bob').machine.phase === 'migrating');
    expect(w.at('bob').machine.phase).toBe('migrating');
    w.kill('ann');
    await w.pass(40_000);
    expect(w.views()).toEqual(['bob', 'bob']);
    expect(w.at('bob').match!.game).toEqual(before);
    expect(w.at('bob').machine.term).toBe(2);
  });

  it('hands over in peace when the old host comes back in the middle', async () => {
    for (const moment of ['electing', 'migrating'] as const) {
      const w = await World.open(FOUR);
      const before = structuredClone(w.at('host').match!.game);
      w.cut = (a) => a === 'host';
      await w.pass(40_000, () => w.at('ann').machine.phase === moment);
      expect(w.at('ann').machine.phase, moment).toBe(moment);
      w.cut = () => false;
      await w.pass(30_000);
      expect(new Set(w.views()).size, moment).toBe(1);
      expect(w.hosts(), moment).toHaveLength(1);
      expect(w.at(w.hosts()[0]!).match!.game, moment).toEqual(before);
    }
  });

  it('calls back a guest who was drawn into an election while the host is there', async () => {
    const w = await World.open(FOUR);
    const ann = w.at('ann');
    await ann.run(ann.machine.contact('host', 'reconnecting', w.now));
    await ann.run(ann.machine.receive('bob', { t: 'ballot', term: 1, roster: ann.machine.roster, pieces: [], turns: [] }, w.now));
    expect(ann.machine.phase).toBe('electing');
    await w.pass(10_000);
    expect(w.views()).toEqual(['host', 'host', 'host', 'host']);
    expect(w.hosts()).toEqual(['host']);
  });

  it('turns the old host into a guest when it comes back too late', async () => {
    const w = await World.open(FOUR);
    w.kill('host');
    await w.pass(40_000);
    w.reload('host');
    // It does not play on by itself before it knows whether the others are still with it.
    expect(w.at('host').running).toBe(false);
    await w.pass(10_000);
    expect(w.views()).toEqual(['ann', 'ann', 'ann', 'ann']);
    expect(w.hosts()).toEqual(['ann']);
    expect(w.at('host').machine.term).toBe(1);
  });

  it('comes together again after the room was split in two, around the bigger half', async () => {
    const w = await World.open([...FOUR, 'dan']);
    const side = (id: string): boolean => id === 'host' || id === 'cat';
    w.cut = (a, b) => side(a) !== side(b);
    await w.pass(40_000);
    expect(w.views()).toEqual(['host', 'ann', 'ann', 'host', 'ann']);
    const host = w.at('host');
    w.cut = () => false;
    await w.pass(10_000, () => host.machine.host === 'ann');
    expect(host.machine.host).toBe('ann');
    // The guest who had stayed with it is cut off for a moment, too short to miss anybody, and never hears the goodbye.
    w.cut = (a, b) => a === 'cat' || b === 'cat';
    await w.pass(1000);
    w.cut = () => false;
    await w.pass(10_000);
    expect(new Set(w.views())).toEqual(new Set(['ann']));
    expect(w.hosts()).toEqual(['ann']);
  });

  it('still finds the others when the old host was alone for long and then reloaded', async () => {
    const w = await World.open(FOUR);
    w.cut = (a) => a === 'host';
    await w.pass(40_000);
    // It has given everybody up and plays on with bots, and that is what its save says.
    expect(w.hosts()).toEqual(['host', 'ann']);
    w.reload('host');
    w.cut = () => false;
    await w.pass(20_000);
    expect(w.views()).toEqual(['ann', 'ann', 'ann', 'ann']);
    expect(w.hosts()).toEqual(['ann']);
  });

  it('waits for the old host when too few are left to open the backup', async () => {
    const w = await World.open(FOUR);
    const before = structuredClone(w.at('host').match!.game);
    w.kill('host', 'ann', 'bob');
    await w.pass(45_000);
    expect(w.hosts()).toEqual([]);
    w.reload('host');
    await w.pass(30_000);
    expect(new Set(w.views()).size).toBe(1);
    expect(w.hosts()).toHaveLength(1);
    expect(w.at(w.hosts()[0]!).match!.game).toEqual(before);
  });

  it('gives up after a while when nobody is coming', async () => {
    const w = await World.open(FOUR);
    w.kill('host', 'ann', 'bob');
    await w.pass(150_000);
    expect(w.at('cat').gaveUp).toBe(true);
  });

  it('does not let a guest who only lost their own connection take the room along', async () => {
    const w = await World.open(FOUR);
    w.cut = (a) => a === 'cat';
    await w.pass(60_000);
    expect(w.at('cat').machine.phase).toBe('electing');
    expect(w.hosts()).toEqual(['host']);
    w.cut = () => false;
    await w.pass(10_000);
    expect(w.views()).toEqual(['host', 'host', 'host', 'host']);
    expect(w.at('host').machine.term).toBe(0);
    expect(w.at('host').path).not.toContain('electing');
  });

  it('goes to the heir at once when the host leaves on purpose', async () => {
    const w = await World.open(FOUR);
    const [host, bob] = [w.at('host'), w.at('bob')];
    const before = structuredClone(host.match!.game);
    const will = host.machine.bequeath('bob');
    // The host is still there to hand over the table itself, so nobody has to vote or to open a backup.
    bob.taken = { stamp: host.stamp, match: host.match! };
    await bob.run(bob.machine.inherit(will, w.now));
    // The others are on their way. Until they are here, no bot plays for them.
    expect(bob.running).toBe(false);
    host.running = false;
    for (const id of ['ann', 'cat']) w.post('host', id, { k: 'machine', m: { t: 'roster', roster: will, crew: [], played: 0 } });
    await w.pass(500);
    w.kill('host');
    await w.pass(4000);
    expect(w.views()).toEqual(['bob', 'bob', 'bob']);
    expect(w.hosts()).toEqual(['bob']);
    expect(bob.match!.game).toEqual(before);
    expect(bob.machine.term).toBe(1);
    expect(bob.machine.roster.peers.map((p) => p.id)).toEqual(['ann', 'bob', 'cat']);
    // And the new host can be replaced like any other.
    w.kill('bob');
    await w.pass(150_000);
    expect(w.hosts()).toEqual([expect.stringMatching(/ann|cat/)]);
  });

  it('starts without waiting for people who left together with the old host', async () => {
    const w = await World.open(FOUR);
    const [host, ann] = [w.at('host'), w.at('ann')];
    ann.taken = { stamp: host.stamp, match: host.match! };
    await ann.run(ann.machine.inherit(host.machine.bequeath('ann'), w.now));
    w.kill('host', 'bob', 'cat');
    await w.pass(20_000);
    expect(w.hosts()).toEqual(['ann']);
  });

  it('inherits only what was left to it, and only from a later term', async () => {
    const w = await World.open(FOUR);
    const { machine } = w.at('ann');
    const will = w.at('host').machine.bequeath('bob');
    for (const junk of [null, will, { ...will, host: 'ann', term: 0 }, { ...will, host: 'ann', term: 2 ** 39 }]) expect(machine.inherit(junk, w.now)).toEqual([]);
    expect(machine.host).toBe('host');
  });

  it('does not believe a single guest who claims to be the new host', async () => {
    const w = await World.open(FOUR);
    const { machine } = w.at('host');
    const forged = { t: 'roster', roster: makeRoster(machine.roster.peers, { ...machine.roster, term: 5, host: 'cat' }), crew: FOUR, played: 999 };
    await w.at('host').run(machine.receive('cat', forged, w.now));
    // Nor can they push the host so far ahead that the others no longer believe it.
    for (let i = 0; i < 3; i++) await w.at('host').run(machine.receive('cat', { t: 'newer', term: machine.term + 1000 }, w.now));
    await w.at('host').run(machine.receive('cat', { ...forged, roster: { ...forged.roster, term: 2 ** 39 } }, w.now));
    await w.at('ann').run(w.at('ann').machine.receive('cat', forged, w.now));
    for (const junk of [null, 7, {}, { t: 'ballot' }, { t: 'roster', roster: { peers: 3 } }, { t: 'newer', term: 1e300 }]) {
      expect(machine.receive('cat', junk, w.now)).toEqual([]);
    }
    await w.pass(3000);
    expect(w.views()).toEqual(['host', 'host', 'host', 'host']);
    expect(w.hosts()).toEqual(['host']);
    expect(w.at('ann').machine.term).toBe(machine.term);
  });
});
