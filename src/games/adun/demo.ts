import { shown, wear } from '../../app/profile';
import { calm } from '../../app/settings';
import { sfx } from '../../audio/sfx';
import type { Arena } from '../../scene/arena';
import { cardId, COLORS, colorOf, DRAW2, rankOf, REVERSE, SKIP, WILD, WILD4, type Color } from './engine';
import { landed, repainted, reversed, shouted, skipped, stacked } from './moments';
import { T } from './timing';

/** One of everything, so a deck shows all it can do. */
const HAND = [cardId(0, 7), cardId(1, SKIP), cardId(2, 3), cardId(null, WILD), cardId(3, REVERSE), cardId(0, DRAW2), cardId(null, WILD4)];
const NEXT = [cardId(2, DRAW2), cardId(3, 5), cardId(1, REVERSE), cardId(0, 1), cardId(null, WILD, 1), cardId(3, SKIP), cardId(1, 8), cardId(2, 0), cardId(null, WILD4, 1), ...HAND];
const TESTS = ['color', 'stack', 'reverse', 'skip'] as const;

/** The table with no match on it: the main menu and the studio show the player's own design here. */
export class Demo {
  /** Bumped when the table is dealt anew, so that steps still under way stop touching it. */
  private deal = 0;
  private busy = false;
  private drawn = 0;
  private test = 0;
  private shouts = 0;
  private color: Color = 0;
  private dir: 1 | -1 = 1;
  private mood = 0;
  private bare = false;
  private shows = 0;

  constructor(private readonly arena: Arena) {}

  /** Clears the table for a game that has no cards, and deals again afterwards. */
  hide(bare: boolean): void {
    if (bare === this.bare) return;
    this.bare = bare;
    if (this.arena.menu) this.open();
  }

  open(): void {
    const a = this.arena;
    this.deal++;
    this.busy = false;
    a.reset(4, Array(4).fill(wear.peek()));
    a.menu = true;
    a.ring.visible(!this.bare);
    a.spotlight(null);
    a.recolor(-1, 0);
    if (this.bare) return;
    a.sync([HAND.length, 5, 7, 6], HAND, 34, [cardId(3, 9), cardId(1, 4), cardId(0, 5)]);
    a.relayout(true);
    a.ring.setDir((this.dir = 1), false);
  }

  /** Throws a card from the hand and draws another one. */
  async play(i: number): Promise<void> {
    const a = this.arena;
    const id = a.hands[0]?.[i]?.id;
    if (id === undefined || this.busy) return;
    const { deal } = this;
    this.busy = true;
    sfx.whoosh();
    await a.throwCard(0, id);
    if (deal !== this.deal) return;
    this.busy = false;
    landed(a, id);
    const rank = rankOf(id);
    const color = colorOf(id);
    if (color === null) this.show('color');
    else {
      a.recolor(color, 0.5);
      this.color = color;
      if (rank === DRAW2) this.show('stack');
      else if (rank === SKIP) this.show('skip');
      else if (rank === REVERSE) this.show('reverse');
      this.settle();
    }
    const held = new Set([...a.hands[0]!, ...a.discard].map((c) => c.id));
    for (let k = 0; k < NEXT.length && held.has(NEXT[this.drawn % NEXT.length]!); k++) this.drawn++;
    void a.drawTo(0, NEXT[this.drawn++ % NEXT.length]!);
  }

  /** The piles have just moved: a card is played and another one drawn, so that both ways can be seen. */
  async showPiles(): Promise<void> {
    const { deal } = this;
    const turn = ++this.shows;
    await this.arena.wait(0.6);
    if (deal !== this.deal || turn !== this.shows || this.bare) return;
    // A plain number, so that no effect covers what this is about.
    const hand = this.arena.hands[0] ?? [];
    const plain = hand.findIndex((c) => colorOf(c.id) !== null && rankOf(c.id) < 10);
    await this.play(Math.max(0, plain));
    if (deal === this.deal && turn === this.shows) void this.arena.drawTo(2, -1);
  }

  /** Every press shows the chosen effect at another special moment. */
  testEffect(): void {
    this.show(TESTS[this.test++ % TESTS.length]!);
  }

  testCall(): void {
    const { call, shout } = shown.peek();
    shouted(this.arena, call, shout, this.shouts++, calm.peek());
  }

  private show(moment: (typeof TESTS)[number]): void {
    const a = this.arena;
    if (moment === 'color') void this.wild();
    else if (moment === 'stack') stacked(a, 6, this.color);
    else if (moment === 'skip') {
      a.sign('skip', this.color);
      void skipped(a, 2);
    } else reversed(a, (this.dir = this.dir === 1 ? -1 : 1));
    this.settle();
  }

  /** The wheel of a wild card, and the new colour when it has come down. */
  private async wild(): Promise<void> {
    const a = this.arena;
    const { deal } = this;
    this.color = COLORS[(this.color + 1) % 4]!;
    if (a.wheel(this.color, T.wheel)) await a.wait(T.wheel);
    if (deal === this.deal) repainted(a, this.color);
  }

  /** The table goes back to its own colour once things have been quiet for a while. */
  private settle(): void {
    const mine = ++this.mood;
    const { deal } = this;
    void this.arena.wait(2.6).then(() => {
      if (mine !== this.mood || deal !== this.deal) return;
      this.arena.setDanger(0);
      this.arena.recolor(-1, 0.3);
    });
  }
}
