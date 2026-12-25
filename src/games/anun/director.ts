import { calm, settings, t } from '../../app/settings';
import { effect } from '@preact/signals';
import { covers, layout, lobby } from '../../app/state';
import { sfx } from '../../audio/sfx';
import type { Arena, Wear } from '../../scene/arena';
import { SUITS } from '../../scene/palette';
import type { Mood } from '../../scene/reaction';
import { stickers } from '../../stickers/pack';
import { backOf, callOf, coverOf, shoutOf, skinOf, type Flair } from '../../net/protocol';
import * as fx from '../../ui/fx';
import type { GameMessage } from '../types';
import { paceOf } from './blitz';
import {
  canJumpIn,
  canPlay,
  colorOf,
  decksFor,
  DECK_SIZE,
  DRAW2,
  rankOf,
  sortHand,
  type GameEvent,
  type PlayerView,
} from './engine';
import { charged, landed, raised, repainted, reversed, shouted, skipped, stacked } from './moments';
import { clock, hud, patchHud, prompt, scoreboard, tx, wordAbove } from './state';
import { T } from './timing';

/** The only moments worth an emoji of their own, and the faces that fit them. */
const MOMENTS = {
  won: { mood: 'win', faces: ['party', 'shades'] },
  busted: { mood: 'oops', faces: ['instant-regret-with-hands-on-head', 'oops-i-did-it-again'] },
  misjudged: { mood: 'oops', faces: ['facepalm', 'freaked-out'] },
  buried: { mood: 'pain', faces: ['tears', 'stare'] },
} satisfies Record<string, { mood: Mood; faces: string[] }>;
const BURIED = 6;
const QUIET = 14000;

type Message = GameMessage<PlayerView, GameEvent>;

/**
 * Turns engine events into choreography. Messages queue up and play in order; the queue speeds up
 * when it falls behind and is skipped entirely while the tab is hidden.
 */
export class Director {
  private queue: Message[] = [];
  private running = false;
  private dead = false;
  private me = 0;
  private n = 2;
  private mine: number[] = [];
  private quietUntil = 0;
  /** Who has just played. The turn goes on from there, whoever's it was. */
  private actor = -1;
  /** The card just played has raised its sign, so it needs no words. */
  private shown = false;
  /** The designs the table was last dressed in, and how to stop following them. */
  private dressed = '';
  private readonly undress: () => void;

  constructor(private readonly arena: Arena) {
    if (settings.value.auto) for (const m of Object.values(MOMENTS)) for (const id of m.faces) void arena.reaction.load(this.picture(id));
    document.addEventListener('visibilitychange', this.away);
    arena.callout.onShow = (up) => void (wordAbove.value = up);
    // Somebody changes their cards in the middle of a match, or the picture of their back arrives late.
    this.undress = effect(() => {
      const wears = this.wears();
      const key = JSON.stringify(wears.map((w) => [w.back, w.skin, w.cover?.id]));
      if (key === this.dressed || arena.menu || arena.hands.length !== this.n) return;
      this.dressed = key;
      arena.wear(wears);
    });
  }

  /**
   * A hidden page draws no frames, and the table's time runs on frames. Whatever was in the air comes down at once,
   * so that a turn reaches the player (and Lazy Mode) wherever they are looking.
   */
  private readonly away = (): void => {
    if (!document.hidden || !this.running || this.dead) return;
    this.arena.finish();
    setTimeout(this.away, 50);
  };

  private picture(id: string): string {
    return stickers.value.find((s) => s.id === id)?.url ?? '';
  }

  dispose(): void {
    this.dead = true;
    this.undress();
    document.removeEventListener('visibilitychange', this.away);
    this.queue = [];
    this.arena.beckon(false);
    this.arena.callout.onShow = () => {};
    wordAbove.value = false;
    fx.clearFx();
  }

  push(m: Message): void {
    if (m.resync) this.queue = [];
    this.queue.push(m);
    if (!this.running) void this.run();
  }

  private async run(): Promise<void> {
    this.running = true;
    while (this.queue.length && !this.dead) {
      const m = this.queue.shift()!;
      this.arena.timeScale = paceOf(m.view.rules) * (1 + Math.min(3, Math.max(0, this.queue.length - 1) * 0.8));
      const skip = m.resync || document.hidden || this.queue.length > 6 || !(hud.value || m.events[0]?.t === 'deal');
      try {
        if (!skip) await this.perform(m);
      } catch (e) {
        // Leaving mid-animation pulls the table away from under a running step.
        if (!this.dead) console.error(e);
      }
      if (!this.dead) this.commit(m, skip);
    }
    this.arena.timeScale = 1;
    this.running = false;
  }

  rel(seat: number): number {
    return (((seat - this.me) % this.n) + this.n) % this.n;
  }

  /** Screen position of a seat's badge: stickers and stamps start here. */
  seatPx(seat: number): { x: number; y: number } {
    const l = layout.value;
    if (!l) return { x: innerWidth / 2, y: innerHeight - 80 };
    const s = l.seats[this.rel(seat) - 1];
    if (s) return { x: s.badge.x + s.badge.w / 2, y: s.badge.y + s.badge.h - l.avatar * 0.5 };
    const dock = l.docks[0]!;
    return l.portrait ? { x: 40, y: dock.y + dock.h / 2 } : { x: dock.x + dock.w * 0.42, y: dock.y + dock.h - 56 };
  }

  private handPx(seat: number): { x: number; y: number } {
    const l = layout.value!;
    const s = l.seats[this.rel(seat) - 1];
    return s ? { x: s.hand.x + s.hand.w / 2, y: s.hand.y + s.hand.h / 2 } : { x: l.W / 2, y: l.hand.bottom - l.hand.budget * 0.62 };
  }

  private pan(seat: number): number {
    return (this.handPx(seat).x / innerWidth) * 2 - 1;
  }

  /**
   * A single emoji steps onto the table for the player it happened to. Everything but a verdict or a
   * win also needs a quiet spell since the last one, so reactions stay an event.
   */
  private react(seat: number, moment: keyof typeof MOMENTS, always = false): void {
    if (!settings.value.auto || (!always && performance.now() < this.quietUntil)) return;
    const { mood, faces } = MOMENTS[moment];
    const url = this.picture(faces[Math.floor(Math.random() * faces.length)]!);
    if (!url) return;
    this.quietUntil = performance.now() + QUIET;
    const pan = this.pan(seat);
    if (calm.value) return fx.note(url, this.seatPx(seat));
    this.arena.react(this.rel(seat), this.seatPx(seat), url, mood, (n) => sfx.bounce(n, pan));
  }

  private name(seat: number): string {
    return seat === this.me ? t.value.common.you : (lobby.value?.seats[seat]?.name ?? '');
  }

  private count(seat: number, delta: number): void {
    const counts = [...(hud.value?.counts ?? [])];
    counts[seat] = Math.max(0, (counts[seat] ?? 0) + delta);
    patchHud({ counts });
  }

  /* ------------------------------------------------------------ settle on the truth */

  private commit(m: Message, hard: boolean): void {
    const v = m.view;
    const a = this.arena;
    const fresh = this.me !== v.me || this.n !== v.counts.length || !hud.value;
    this.me = v.me;
    this.n = v.counts.length;
    if (hard && (fresh || a.hands.length !== this.n || a.menu)) a.reset(this.n, this.wears());
    this.mine = v.hand;
    a.sync(
      v.counts.map((_, i) => v.counts[(this.me + i) % this.n]!),
      sortHand(v.hand),
      v.drawCount,
      v.discard,
    );
    if (hard) a.relayout(true);
    a.ring.visible(v.phase !== 'roundEnd' && v.phase !== 'matchEnd');
    a.ring.setDir(v.dir, false);
    a.recolor(v.phase === 'openingColor' ? -1 : v.color, 0.25);
    a.setDanger(v.stack);
    if (v.stack > 0) a.hold(`+${v.stack}`, v.color);
    const ended = v.phase === 'roundEnd' || v.phase === 'matchEnd';
    a.spotlight(ended ? null : this.rel(v.turn));
    const more = this.queue.length > 0;
    hud.value = { view: v, counts: v.counts, turn: v.turn, stack: v.stack, pile: v.drawCount, color: v.color, settled: !more };
    clock.value = m.left === null ? null : { end: m.at + m.left, total: v.phase === 'roundEnd' ? 16000 : v.rules.timer * 1000 };
    if (ended) scoreboard.value = true;
    if (prompt.value && (!v.hand.includes(prompt.value.card) || v.turn !== v.me)) prompt.value = null;
    this.markPlayable(v);
  }

  markPlayable(v: PlayerView): void {
    const my = v.turn === v.me;
    const set = new Set(v.hand.filter((id) => (my && canPlay(v, v.hand, id)) || canJumpIn(v, id)));
    this.arena.mark(set, my && (v.phase === 'play' || v.phase === 'drawn'));
    this.arena.beckon(my && v.phase === 'play' && v.stack === 0 && !set.size);
  }

  /** The cards of every player in their own design, the viewer's first. */
  private wears(): Wear[] {
    const seats = lobby.value?.seats ?? [];
    return Array.from({ length: this.n }, (_, i) => {
      const seat = seats[(this.me + i) % this.n];
      if (!seat) return { back: backOf({} as Flair) };
      const id = coverOf(seat);
      const data = id && covers.value[seat.id];
      return { back: backOf(seat), skin: skinOf(seat), cover: id && data ? { id, data } : null };
    });
  }

  /* ------------------------------------------------------------ choreography */

  private async perform(m: Message): Promise<void> {
    this.me = m.view.me;
    this.n = m.view.counts.length;
    if (hud.value) patchHud({ settled: false });
    this.arena.mark(new Set(), false);
    this.arena.beckon(false);
    for (const e of m.events) {
      if (this.dead || document.hidden) return;
      await this.step(e, m);
    }
  }

  private async step(e: GameEvent, m: Message): Promise<void> {
    const a = this.arena;
    const tr = tx.value;
    switch (e.t) {
      case 'deal':
        return this.deal(e.dealer, e.each, m);

      case 'open': {
        this.pileDelta(-1);
        await a.openCard(e.card);
        sfx.slap(0.8);
        a.impact(0.25);
        const c = colorOf(e.card);
        if (c !== null) a.recolor(c, 0.5);
        this.shown = raised(a, e.card);
        return;
      }

      case 'play': {
        const rank = rankOf(e.card);
        const rel = this.rel(e.seat);
        this.actor = e.seat;
        if (e.jump) {
          fx.bolt(this.handPx(e.seat), a.toScreen(a.layout.discardPos));
          fx.banner(tr.call.jumpIn, 'yellow', 900);
          sfx.jumpIn();
          a.impact(0.5);
          await a.wait(T.jump * 0.5);
        } else sfx.whoosh(this.pan(e.seat));
        if (this.dead) return;
        const counts = [...hud.value!.counts];
        counts[e.seat] = e.left;
        patchHud({ counts });
        this.mine = rel === 0 ? this.mine.filter((id) => id !== e.card) : this.mine;
        await a.throwCard(rel, e.card, e.jump ? { dur: 0.28, arc: 0.7, hand: 'slap' } : { dur: T.throw, arc: 1.5 });
        this.shown = landed(a, e.card, e.jump);
        if (e.stack > 0 && (rank === DRAW2 || colorOf(e.card) === null)) {
          patchHud({ stack: e.stack });
          stacked(a, e.stack, colorOf(e.card));
        }
        return;
      }

      case 'color': {
        const at = a.toScreen(a.layout.discardPos);
        if (!e.wild) {
          a.recolor(e.color, 0.3);
          patchHud({ color: e.color });
          return;
        }
        const solid = a.wheel(e.color, T.wheel);
        if (!solid) fx.wheel(e.color, at, (T.wheel * 1000) / paceOf(m.view.rules));
        for (let i = 0; i < 6; i++) void a.wait(i * 0.09).then(() => sfx.colorTick(i));
        await a.wait(T.wheel);
        patchHud({ color: e.color });
        repainted(a, e.color);
        if (hud.value?.stack) a.sign(`+${hud.value.stack}`, e.color, true);
        if (!solid) fx.banner(tr.call.color(tr.colors[e.color]!), (['red', 'blue', 'green', 'yellow'] as const)[e.color], 900);
        await a.wait(T.shock);
        return;
      }

      case 'draw':
        return this.draw(e);

      case 'reshuffle':
        fx.banner(tr.call.reshuffle, 'ink', 900);
        await a.reshuffle(e.count);
        patchHud({ pile: e.count });
        return;

      case 'skip': {
        const rel = this.rel(e.seat);
        await skipped(a, rel, () => {
          // Something solid flew over already, or has just brought the cards.
          if (!this.dead && !a.solid) fx.stamp('skip', this.handPx(e.seat), rel === 0 ? Math.min(150, layout.value!.hand.budget * 0.9) : Math.max(44, layout.value!.avatar * 1.4));
        });
        await a.wait(T.skip);
        return;
      }

      case 'reverse':
        reversed(a, e.dir);
        if (!this.shown) fx.banner(tr.call.reverse, 'blue', 900);
        await a.wait(T.reverse);
        return;

      case 'swap': {
        const [x, y] = [this.rel(e.a), this.rel(e.b)];
        const map = Array.from({ length: this.n }, (_, i) => (i === x ? y : i === y ? x : i));
        sfx.swap();
        fx.banner(tr.call.swap, 'green', 1000);
        const counts = [...hud.value!.counts];
        [counts[e.a], counts[e.b]] = [counts[e.b]!, counts[e.a]!];
        await a.moveHands(map, sortHand(m.view.hand));
        this.mine = m.view.hand;
        patchHud({ counts });
        a.impact(0.35);
        return;
      }

      case 'rotate': {
        const map = Array.from({ length: this.n }, (_, i) => (i + e.dir + this.n) % this.n);
        sfx.swap();
        fx.banner(tr.call.rotate, 'green', 1100);
        const counts = hud.value!.counts.map((_, i, all) => all[(i - e.dir + this.n) % this.n]!);
        await a.moveHands(map, sortHand(m.view.hand), 0.02);
        this.mine = m.view.hand;
        patchHud({ counts });
        a.impact(0.35);
        return;
      }

      case 'anun': {
        const seat = lobby.value?.seats[e.seat] ?? {};
        shouted(a, callOf(seat), shoutOf(seat), m.view.round * 5 + m.view.drawCount + e.seat, calm.value);
        const p = this.seatPx(e.seat);
        fx.floatText(this.name(e.seat), { x: p.x, y: p.y - 10 }, '#ffe15a');
        await a.wait(T.call);
        return;
      }

      case 'catch':
        fx.stamp('caught', this.handPx(e.target), Math.max(80, layout.value!.avatar * 1.7));
        fx.banner(tr.call.caught, 'yellow');
        sfx.caught();
        a.impact(0.8);
        await a.wait(T.caught);
        return;

      case 'challenge': {
        fx.dim(true);
        fx.banner(tr.call.challenge, 'ink', 900);
        sfx.challenge();
        patchHud({ stack: 0 });
        const back = await a.reveal(this.rel(e.target), sortHand(e.hand), (id) => colorOf(id) === e.against);
        await a.wait(0.35);
        fx.verdict(e.bluff ? tr.call.bluff : tr.call.honest, e.bluff);
        sfx.verdict(e.bluff);
        a.impact(1);
        await a.wait(1.25);
        fx.dim(false);
        a.setDanger(0);
        this.react(e.bluff ? e.target : e.by, e.bluff ? 'busted' : 'misjudged', true);
        await back();
        return;
      }

      case 'turn': {
        const from = this.actor < 0 ? hud.value!.turn : this.actor;
        this.actor = -1;
        if (from >= 0 && from !== e.seat) void a.pass(this.rel(from), this.rel(e.seat), m.view.dir, '#ffe08a');
        patchHud({ turn: e.seat });
        a.ring.visible(true);
        a.spotlight(this.rel(e.seat));
        if (e.seat === this.me) sfx.myTurn();
        return;
      }

      case 'roundEnd': {
        a.ring.visible(false);
        a.spotlight(null);
        a.setDanger(0);
        const mine = e.result.winner === this.me;
        mine ? sfx.win() : sfx.lose();
        if (!mine) void a.wait(0.4).then(() => sfx.win());
        a.celebrate();
        a.impact(1);
        this.react(e.result.winner, 'won', true);
        for (let i = 0; i < 5; i++) {
          void a.wait(i * 0.28).then(() =>
            a.particles.emit({ at: a.layout.discardPos.clone().set((Math.random() - 0.5) * 7, 0.4, (Math.random() - 0.5) * 3), count: 46, colors: SUITS.map((s) => s.base), sprite: 'paper', speed: 9, up: 1.3, spread: 0.6, gravity: 5.5, size: 0.14, life: 2.1, light: 0, drag: 1.1 }),
          );
        }
        await a.wait(T.finale);
        return;
      }

      case 'keep':
      case 'matchEnd':
        return;
    }
  }

  private pileDelta(d: number): void {
    patchHud({ pile: Math.max(0, (hud.value?.pile ?? 0) + d) });
  }

  private async deal(dealer: number, each: number, m: Message): Promise<void> {
    const a = this.arena;
    const v = m.view;
    scoreboard.value = false;
    prompt.value = null;
    clock.value = null;
    // My opening hand is what I hold now minus anything the opening card made me draw. It comes in the order it was dealt.
    const later = new Set(m.events.flatMap((e) => (e.t === 'draw' && e.seat === this.me ? (e.cards ?? []) : [])));
    const start = v.hand.filter((id) => !later.has(id));
    this.mine = start;
    sfx.rehearse((lobby.peek()?.seats ?? []).map(callOf));
    const total = decksFor(this.n) * DECK_SIZE;
    a.reset(this.n, this.wears());
    a.recolor(-1, 0.4);
    a.setPile(total);
    hud.value = { view: { ...v, hand: [], discard: [], phase: 'play', stack: 0, challengeable: -1, turn: -1, result: null }, counts: v.counts.map(() => 0), turn: -1, stack: 0, pile: total, color: 0, settled: false };
    this.actor = -1;
    sfx.riffle();
    await a.riffle(T.riffle);
    if (this.dead) return;
    const cards = this.n * each;
    const gap = Math.min(0.07, T.dealTotal / cards);
    const flights: Promise<void>[] = [];
    let mine = 0;
    for (let i = 0; i < cards; i++) {
      const seat = (dealer + 1 + (i % this.n)) % this.n;
      const rel = this.rel(seat);
      // Nobody deals like a clock.
      const delay = Math.max(0, i * gap + Math.sin(i * 12.9) * gap * 0.3);
      void a.wait(delay).then(() => {
        sfx.deal(i);
        this.pileDelta(-1);
      });
      flights.push(a.drawTo(rel, rel === 0 ? start[mine++]! : -1, { delay, dur: T.dealCard, arc: 1.5, hand: 'deal', onLand: () => this.count(seat, 1) }));
    }
    await Promise.all(flights);
    if (this.dead) return;
    this.mine = sortHand(start);
    sfx.rustle(0);
    await a.gather(this.mine, T.gather);
  }

  private async draw(e: Extract<GameEvent, { t: 'draw' }>): Promise<void> {
    const a = this.arena;
    const rel = this.rel(e.seat);
    const penalty = e.reason !== 'turn';
    const gap = penalty ? T.shotGap : T.drawGap;
    const pan = this.pan(e.seat);
    if (penalty) {
      patchHud({ stack: 0 });
      a.setDanger(0);
      // Being caught has nothing to do with the colour in play.
      if (!charged(a, rel, e.count, e.reason === 'caught' ? 3 : hud.value!.color)) fx.floatText(`+${e.count}`, this.handPx(e.seat), '#ff5a4d', true);
      if (e.count >= BURIED) this.react(e.seat, 'buried');
    }
    const flights: Promise<void>[] = [];
    for (let i = 0; i < e.count; i++) {
      const delay = Math.min(i, 24) * gap;
      void a.wait(delay).then(() => {
        if (penalty) sfx.shot(i, pan);
        else sfx.rustle(pan);
        this.pileDelta(-1);
      });
      flights.push(
        a.drawTo(rel, e.cards?.[i] ?? -1, {
          delay,
          dur: penalty ? 0.34 : T.draw,
          arc: penalty ? 0.9 : undefined,
          hand: penalty ? 'deal' : 'pull',
          // Penalty cards fan out on their way and come down on the hand from both sides.
          bow: penalty ? ((i % 3) - 1) * 0.8 : undefined,
          trail: penalty ? '#ff6a3c' : undefined,
          onLand: () => {
            this.count(e.seat, 1);
            if (penalty) {
              a.impact(0.16);
              a.particles.emit({ at: a.seatPoint(rel, 0.7), count: 6, colors: ['#ff5a3c', '#ffe15a'], sprite: 'streak', speed: 3.5, size: 0.14, life: 0.4 });
            }
          },
        }),
      );
    }
    await Promise.all(flights);
    if (rel === 0 && e.cards && !this.dead) {
      this.mine = [...this.mine, ...e.cards];
      a.syncLocal(sortHand(this.mine));
    }
  }
}

