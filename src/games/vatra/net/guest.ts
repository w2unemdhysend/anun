import { NetError, type Link } from '../../../net/adapter';
import type { ClassId, Deed, Input, Limits, Sight } from '../types';
import { BACK, LAST_WORDS, NAP, now, Pace, PING_GAP, PLAIN_GAP, PROOF, QUICK_GAP, RELAY_GAP, SILENCE, type Copy, type Ending, type Makers, type Me, type Side } from './side';
import { fromText, packWalk, readHost, toText, unsealed, VERSION, type FromGuest, type FromHost, type Room } from './talk';

/** Between two tries to get back into the room. */
const RETRY = 1200;
const IDLE: Input = { x: 0, z: 0, aim: null, act: false };

/** The room and the night as a guest sees them. It has a copy of the night, and only its own hero is moved right here. */
export class GuestSide implements Side {
  room: Room = { members: [], playing: false, paused: false };
  mine = '';
  away = false;
  readonly company = true;
  private copy: Copy | null = null;
  private round = 0;
  private link: Link | null = null;
  /** Both ends have opened the quick way. */
  private quick = false;
  private heard = 0;
  private said = 0;
  private beaten = now();
  private closed = false;
  private readonly faces = new Map<string, string>();
  private pace = new Pace(QUICK_GAP);
  private steps = 0;
  private taps = 0;
  private hands = IDLE;
  /** The end of the search for a way back. */
  private patience: ReturnType<typeof setTimeout> | undefined;
  private problem: Ending = 'hostLeft';
  private warned = false;

  constructor(
    private readonly o: { me: Me; cls: ClassId; limits: Limits; makers: Makers; join(): Promise<Link>; changed(): void; over(why: Ending): void },
  ) {}

  get sight(): Sight | null {
    return this.copy;
  }

  /** The first way in. It is not tried twice: whoever has mistyped the code wants to know at once. */
  async enter(): Promise<void> {
    try {
      const link = await this.o.join();
      if (this.closed) link.close();
      else this.hold(link);
    } catch (e) {
      this.end(e instanceof NetError ? e.code : 'network');
    }
  }

  private hold(link: Link): void {
    this.link = link;
    this.heard = this.said = now();
    this.quick = false;
    link.onData((raw) => {
      if (this.link !== link) return;
      this.heard = now();
      const m = readHost(raw);
      if (m) this.hear(m);
    });
    link.onClose(() => {
      if (this.link !== link) return;
      this.link = null;
      // Never let in: there is no place to come back to.
      if (!this.mine) this.end('network');
      else void this.comeBack();
    });
    const quick = link.relayed ? undefined : link.quick;
    quick?.onData((packet) => {
      if (this.link !== link) return;
      this.heard = now();
      this.glimpse(packet);
    });
    this.say({ t: 'hello', v: VERSION, ...this.o.me, cls: this.o.cls, limits: this.o.limits, quick: !!quick });
  }

  private async comeBack(): Promise<void> {
    if (!this.away) {
      this.away = true;
      this.problem = 'hostLeft';
      this.patience = setTimeout(() => this.end(this.problem), BACK);
      this.o.changed();
    }
    for (let pause = 200; ; pause = RETRY) {
      await new Promise((r) => setTimeout(r, pause));
      if (this.closed) return;
      try {
        const link = await this.o.join();
        if (this.closed) return link.close();
        return this.hold(link);
      } catch (e) {
        // Without internet here nobody can answer. That is something else than a host who has gone.
        this.problem = e instanceof NetError && e.code !== 'notFound' ? e.code : 'hostLeft';
      }
    }
  }

  private say(m: FromGuest): void {
    this.said = now();
    this.link?.send(m);
  }

  /* ------------------------------------------------------------ what the host says */

  private hear(m: FromHost): void {
    if (m.t === 'welcome') {
      this.mine = m.id;
      this.quick = m.quick;
      this.pace = new Pace(this.link!.relayed ? RELAY_GAP : m.quick ? QUICK_GAP : PLAIN_GAP);
      this.faces.set(m.id, this.o.me.avatar);
    } else if (m.t === 'refused') this.end(m.why);
    else if (m.t === 'bye') this.end('hostLeft');
    else if (!this.mine) return;
    else if (m.t === 'face') {
      this.faces.set(m.id, m.data);
      this.enterRoom(this.room);
    } else if (m.t === 'room') {
      if (!m.room.playing) this.copy = null;
      // The night itself comes with its own word.
      if (m.room.playing === (this.copy !== null)) this.settle();
      this.enterRoom(m.room);
    } else if (m.t === 'start') this.begin(m);
    else if (m.t === 'news' && m.round === this.round) {
      if (m.sure !== null) this.safely((c) => c.sure(m.sure));
      for (const b of m.quick) this.glimpse(fromText(b));
    }
  }

  private begin({ round, room, whole }: Extract<FromHost, { t: 'start' }>): void {
    const seat = room.members.find((m) => m.id === this.mine)?.seat;
    if (seat === undefined) return;
    this.round = round;
    this.copy = this.o.makers.copy(seat);
    this.steps = this.taps = 0;
    this.hands = IDLE;
    this.safely((c) => c.sure(whole));
    this.settle();
    this.enterRoom(room);
  }

  private settle(): void {
    clearTimeout(this.patience);
    this.away = false;
  }

  private enterRoom(room: Room): void {
    const { relayed } = this.link ?? {};
    this.room = {
      ...room,
      members: room.members.map((m) => ({
        ...m,
        // The rest of a picture that is still on its way, or never came.
        avatar: m.avatar === 'img' ? (this.faces.get(m.id) ?? 'p0') : m.avatar,
        way: m.id === this.mine ? 'self' : m.host ? (relayed ? 'relayed' : 'direct') : m.way,
      })),
    };
    this.o.changed();
  }

  private glimpse(packet: ArrayBuffer | null): void {
    const bytes = packet && unsealed(this.round, packet);
    if (bytes) this.safely((c) => c.quick(bytes));
  }

  /** A host can send anything. The worst that may happen is that one piece of news is missing. */
  private safely(tell: (c: Copy) => void): void {
    if (!this.copy) return;
    try {
      tell(this.copy);
    } catch (e) {
      if (!this.warned) console.warn('VATRA: news that cannot be read', e);
      this.warned = true;
    }
  }

  /* ------------------------------------------------------------ the night */

  advance(dt: number, input: Input): void {
    // Without a line everything would only run on into nowhere.
    if (!this.copy || this.away || this.room.paused) return;
    if (input.act && !this.hands.act) this.taps++;
    this.hands = input;
    this.copy.step(dt, input);
    if (this.pace.due(now())) this.stride();
  }

  private stride(): void {
    const { aim, act } = this.hands;
    const bytes = packWalk({ ...this.copy!.here(), round: this.round, n: ++this.steps, aim, act, taps: this.taps });
    const quick = this.quick ? this.link?.quick : undefined;
    if (!quick?.open) return this.say({ t: 'walk', b: toText(bytes) });
    this.said = now();
    quick.send(bytes);
  }

  beat(at: number): void {
    if (at - this.beaten > NAP) this.heard = Math.max(this.heard, at - SILENCE + PROOF);
    this.beaten = at;
    if (!this.link) return;
    if (at - this.heard > SILENCE) this.link.close();
    else if (at - this.said > PING_GAP) this.say({ t: 'ping' });
  }

  deeds(): Deed[] {
    return this.copy?.deeds() ?? [];
  }

  /* ------------------------------------------------------------ what the player does */

  /** Shows it at once. The host has the last word a moment later. */
  private change(p: { cls: ClassId } | { ready: boolean }): void {
    this.room = { ...this.room, members: this.room.members.map((m) => (m.id === this.mine ? { ...m, ...p } : m)) };
    this.o.changed();
  }

  pick(cls: ClassId): void {
    if (this.copy) return;
    this.o.cls = cls;
    this.say({ t: 'pick', cls });
    this.change({ cls });
  }

  ready(on: boolean): void {
    if (this.copy) return;
    this.say({ t: 'ready', on });
    this.change({ ready: on });
  }

  choose(index: number): void {
    const seat = this.room.members.find((m) => m.id === this.mine)?.seat ?? -1;
    const gift = this.copy?.choice?.offers[seat]?.[index]?.gift;
    if (gift) this.say({ t: 'take', index, gift });
  }

  /** Only the host can do these. */
  start(): void {}
  again(): void {}
  pause(): void {}
  doze(): void {}

  leave(): void {
    const link = this.stop();
    if (!link) return;
    link.send({ t: 'bye' } satisfies FromGuest);
    setTimeout(() => link.close(), LAST_WORDS);
  }

  private stop(): Link | null {
    const { link } = this;
    this.closed = true;
    this.link = null;
    clearTimeout(this.patience);
    return link;
  }

  private end(why: Ending): void {
    if (this.closed) return;
    this.stop()?.close();
    this.o.over(why);
  }
}
