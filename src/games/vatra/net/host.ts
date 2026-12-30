import type { HostPort, Link } from '../../../net/adapter';
import { isPicture } from '../../../profile/bundle';
import { VERSION as SANCTUARY } from '../link/talk';
import type { ClassId, Deed, Input, Limits, Sight } from '../types';
import { BACK, LAST_WORDS, NAP, now, Pace, PING_GAP, PLAIN_GAP, PROOF, QUICK_GAP, RELAY_GAP, SILENCE, type Makers, type Me, type Post, type Side } from './side';
import { cleanAvatar, cleanName, fromText, PLAYERS, readGuest, readWalk, sealed, toText, type FromGuest, type FromHost, type Hello, type Member, type Refusal, type Room, type Walk } from './talk';

/** A short press of the skill counts for so long: at 144 frames a second a single one may be shorter than a step of the rules. */
const TAP = 120;
/** Whoever has not said who they are by then is not a player. */
const HELLO = 10_000;

/** One connection of a guest. Somebody who comes back gets another one. */
interface Line {
  link: Link;
  /** Both ends have opened the quick way. */
  quick: boolean;
  heard: number;
  said: number;
  /** Everybody gets news of their own: over a slower line one has heard less, and needs more at once. null in the lobby. */
  post: Post | null;
  over: boolean;
}

interface Guest {
  member: Member;
  token: string;
  limits: Limits;
  /** null while the player is away. */
  line: Line | null;
  lost: number;
  walk: Walk | null;
  /** Until when a press of the skill still counts. */
  tapped: number;
}

const newId = (): string => crypto.randomUUID().slice(0, 8);
const seedOf = (): number => crypto.getRandomValues(new Uint32Array(1))[0]!;

/** The room and the night in the browser of the host. Alone it is the same thing without a port. */
export class HostSide implements Side {
  readonly mine = newId();
  readonly away = false;
  private readonly me: Member;
  private guests: Guest[] = [];
  private night: ReturnType<Makers['night']> | null = null;
  private round = 0;
  private paused = false;
  /** Nobody could see the page, so it paused by itself. */
  private dozing = false;
  private closed = false;
  private beaten = now();
  private readonly paces = { quick: new Pace(QUICK_GAP), plain: new Pace(PLAIN_GAP), relay: new Pace(RELAY_GAP) };
  /** Whose turn it was last on the backup path. */
  private turn = 0;

  constructor(
    private readonly o: { me: Me; cls: ClassId; limits: Limits; port: HostPort | null; makers: Makers; changed(): void },
  ) {
    this.me = { id: this.mine, seat: 0, name: cleanName(o.me.name), avatar: cleanAvatar(o.me.avatar), cls: o.cls, ready: true, host: true, here: true, way: 'self' };
    o.port?.onGuest((link) => this.accept(link));
    if (!o.port) this.start();
  }

  get room(): Room {
    return { members: [this.me, ...this.guests.map((g) => g.member)].map((m) => ({ ...m })), playing: this.night !== null, paused: this.paused };
  }

  get sight(): Sight | null {
    return this.night?.world ?? null;
  }

  get company(): boolean {
    return this.guests.some((g) => g.line !== null || now() - g.lost < BACK);
  }

  /* ------------------------------------------------------------ who is here */

  private accept(link: Link): void {
    if (this.closed) return link.close();
    const line: Line = { link, quick: false, heard: now(), said: now(), post: null, over: false };
    let guest: Guest | null = null;
    const late = setTimeout(() => guest || link.close(), HELLO);
    link.onData((raw) => {
      if (line.over || this.closed) return;
      line.heard = now();
      const m = readGuest(raw);
      if (!m) return;
      if (guest) this.hear(guest, line, m);
      else if (m.t === 'old') this.refuse(line, (raw as { v: unknown }).v === SANCTUARY ? 'night' : 'version');
      else if (m.t === 'hello') {
        clearTimeout(late);
        guest = this.enter(line, m);
      }
    });
    link.onClose(() => {
      clearTimeout(late);
      if (guest?.line === line) this.drop(guest);
    });
  }

  /** Somebody who has looked for a sanctuary behind this code hears that it is the night, and comes again through its door. */
  private refuse(line: Line, why: Refusal | 'night'): null {
    if (why === 'night') line.link.send({ t: 'refused', why });
    else this.say(line, { t: 'refused', why });
    this.hangUp(line);
    return null;
  }

  private hangUp(line: Line): void {
    line.over = true;
    setTimeout(() => line.link.close(), LAST_WORDS);
  }

  private enter(line: Line, m: Hello): Guest | null {
    let guest = this.guests.find((g) => g.token === m.token);
    if (!guest && this.night) return this.refuse(line, 'running');
    if (!guest && this.guests.length + 1 >= PLAYERS) return this.refuse(line, 'full');
    // The newest line counts. The old one is dead, or it belongs to another tab with the same player.
    if (guest?.line) this.refuse(guest.line, 'elsewhere');
    if (!guest) {
      guest = { member: { id: newId(), seat: 0, name: '', avatar: '', cls: m.cls, ready: false, host: false, here: true, way: 'direct' }, token: m.token, limits: m.limits, line, lost: 0, walk: null, tapped: 0 };
      this.guests.push(guest);
    }
    Object.assign(guest, { line, limits: m.limits, walk: null, tapped: 0 });
    Object.assign(guest.member, { avatar: m.avatar, here: true, way: line.link.relayed ? 'relayed' : 'direct' });
    // The hero in the vault keeps the name and the class it went in with.
    if (!this.night) Object.assign(guest.member, { name: m.name, cls: m.cls });
    this.seat();
    line.quick = m.quick && !!line.link.quick;
    if (line.quick) line.link.quick!.onData((bytes) => this.stride(guest, line, bytes));
    this.say(line, { t: 'welcome', id: guest.member.id, quick: line.quick });
    this.showFaces(guest, line);
    if (this.night) {
      this.night.world.gone(guest.member.seat, false);
      if (this.dozing) this.paused = this.dozing = false;
      this.let(line);
    }
    this.tell();
    return guest;
  }

  /** Pictures that players have made go out once, and not with every change of the room. */
  private showFaces(guest: Guest, line: Line): void {
    const face = (m: Member): FromHost => ({ t: 'face', id: m.id, data: m.avatar });
    for (const m of this.room.members) if (m.id !== guest.member.id && isPicture(m.avatar)) this.say(line, face(m));
    if (isPicture(guest.member.avatar)) for (const g of this.guests) if (g !== guest && g.line) this.say(g.line, face(guest.member));
  }

  private drop(guest: Guest): void {
    const { line } = guest;
    if (!line) return;
    line.over = true;
    Object.assign(guest, { line: null, lost: now(), walk: null });
    guest.member.here = false;
    if (this.night) this.night.world.gone(guest.member.seat, true);
    else guest.member.ready = false;
    line.link.close();
    this.tell();
  }

  private remove(gone: (g: Guest) => boolean): void {
    this.guests = this.guests.filter((g) => !gone(g));
    this.seat();
    this.tell();
  }

  /** No gaps between the seats. In a match everybody keeps theirs. */
  private seat(): void {
    if (!this.night) this.guests.forEach((g, i) => (g.member.seat = i + 1));
  }

  /* ------------------------------------------------------------ talking */

  private say(line: Line, m: FromHost): void {
    line.said = now();
    line.link.send(m);
  }

  private forGuests(): Room {
    const room = this.room;
    for (const m of room.members) if (isPicture(m.avatar)) m.avatar = 'img';
    return room;
  }

  /** Tells everybody how the room looks now. */
  private tell(): void {
    const room = this.forGuests();
    for (const g of this.guests) if (g.line) this.say(g.line, { t: 'room', room });
    this.o.changed();
  }

  /** Into the vault, at the beginning or later. */
  private let(line: Line): void {
    line.post = this.night!.post();
    this.say(line, { t: 'start', round: this.round, room: this.forGuests(), whole: line.post.whole() });
  }

  private hear(guest: Guest, line: Line, m: FromGuest | { t: 'old' }): void {
    if (m.t === 'bye') {
      this.drop(guest);
      if (!this.night) this.remove((g) => g === guest);
    } else if (m.t === 'pick' && !this.night) {
      guest.member.cls = m.cls;
      this.tell();
    } else if (m.t === 'ready' && !this.night) {
      guest.member.ready = m.on;
      this.tell();
    } else if (m.t === 'take') this.take(guest.member.seat, m.index, m.gift);
    else if (m.t === 'walk') {
      const bytes = fromText(m.b);
      if (bytes) this.stride(guest, line, bytes);
    }
  }

  /** A guest has taken a step. Packets may come twice, late, or in the wrong order. The rules set him back themselves when he cannot be there. */
  private stride(guest: Guest, line: Line, bytes: ArrayBuffer): void {
    if (line.over) return;
    line.heard = now();
    const w = readWalk(bytes);
    const last = guest.walk;
    if (!w || !this.night || w.round !== (this.round & 255) || (last && w.n <= last.n)) return;
    if (w.taps !== (last?.taps ?? 0)) guest.tapped = now() + TAP;
    guest.walk = w;
    if (!this.paused) this.night.world.place(guest.member.seat, w.x, w.z, w.face, w.moving);
  }

  private take(seat: number, index: number, gift: string): void {
    const choice = this.night?.world.choice;
    if (!choice || choice.taken[seat] !== undefined || choice.offers[seat]?.[index]?.gift !== gift) return;
    this.night!.world.take(seat, index);
  }

  /* ------------------------------------------------------------ the night */

  advance(dt: number, input: Input): void {
    if (!this.night || this.paused) return;
    const at = now();
    const inputs: Partial<Record<number, Input>> = { [this.me.seat]: input };
    // Guests walk by themselves, so only their hands are asked for here.
    for (const { member, walk, tapped } of this.guests) if (walk) inputs[member.seat] = { x: 0, z: 0, aim: walk.aim, act: walk.act || at < tapped };
    this.night.world.step(dt, inputs);
    this.send(at);
  }

  private send(at: number): void {
    const lines = this.guests.flatMap((g) => g.line ?? []);
    const relayed = lines.filter((l) => l.link.relayed);
    const direct = lines.filter((l) => !l.link.relayed);
    const [quickDue, plainDue] = [this.paces.quick.due(at), this.paces.plain.due(at)];
    for (const l of direct) {
      const quick = l.quick ? l.link.quick : undefined;
      if (!quick?.open) this.news(l, plainDue);
      else {
        this.news(l, false);
        if (!quickDue) continue;
        l.said = at;
        for (const b of l.post!.quick()) quick.send(sealed(this.round, b));
      }
    }
    // They share one line to the relay, so they take turns, and everything that has come up goes at once.
    if (relayed.length && this.paces.relay.due(at)) this.news(relayed[++this.turn % relayed.length]!, true);
  }

  /** What must arrive, and where there is no quick way the rest as well. */
  private news(line: Line, all: boolean): void {
    const sure = line.post!.sure();
    const quick = all ? line.post!.quick().map((b) => toText(sealed(this.round, b))) : [];
    if (sure !== null || quick.length) this.say(line, { t: 'news', round: this.round, sure, quick });
  }

  beat(at: number): void {
    const napped = at - this.beaten > NAP;
    this.beaten = at;
    for (const { line } of this.guests) {
      if (!line) continue;
      if (napped) line.heard = Math.max(line.heard, at - SILENCE + PROOF);
      if (at - line.said > PING_GAP) this.say(line, { t: 'ping' });
    }
    for (const g of this.guests) if (g.line && at - g.line.heard > SILENCE) this.drop(g);
    const forgotten = (g: Guest): boolean => !g.line && at - g.lost > BACK;
    if (!this.night && this.guests.some(forgotten)) this.remove(forgotten);
  }

  deeds(): Deed[] {
    return this.night?.world.deeds() ?? [];
  }

  /* ------------------------------------------------------------ what the player of the host does */

  pick(cls: ClassId): void {
    if (this.night && this.o.port) return;
    this.me.cls = cls;
    this.tell();
  }

  /** The host is always ready. */
  ready(): void {}

  start(): void {
    if (this.night || this.guests.some((g) => !g.line || !g.member.ready)) return;
    const all = [this.o.limits, ...this.guests.map((g) => g.limits)];
    const limits: Limits = { foes: Math.min(...all.map((l) => l.foes)), souls: Math.min(...all.map((l) => l.souls)) };
    this.round++;
    this.paused = this.dozing = false;
    const heroes = [this.me, ...this.guests.map((g) => g.member)].map(({ seat, cls, name }) => ({ id: seat, cls, name }));
    this.night = this.o.makers.night({ seed: seedOf(), heroes, limits });
    for (const g of this.guests) {
      Object.assign(g, { walk: null, tapped: 0 });
      this.let(g.line!);
    }
    this.tell();
  }

  again(): void {
    this.night = null;
    this.paused = this.dozing = false;
    if (!this.o.port) return this.start();
    for (const g of this.guests) g.member.ready = false;
    // Whoever is not here now has left for good.
    this.remove((g) => !g.line);
  }

  pause(on: boolean): void {
    if (!this.night || this.paused === on) return;
    this.paused = on;
    this.dozing = false;
    this.tell();
  }

  doze(): void {
    if (!this.night || this.paused || this.company) return;
    this.pause(true);
    this.dozing = true;
  }

  choose(index: number): void {
    const gift = this.night?.world.choice?.offers[this.me.seat]?.[index]?.gift;
    if (gift) this.take(this.me.seat, index, gift);
  }

  leave(): void {
    if (this.closed) return;
    this.closed = true;
    const lines = this.guests.flatMap((g) => g.line ?? []);
    for (const l of lines) {
      l.over = true;
      this.say(l, { t: 'bye' });
    }
    setTimeout(() => {
      for (const l of lines) l.link.close();
      this.o.port?.close();
    }, LAST_WORDS);
  }
}
