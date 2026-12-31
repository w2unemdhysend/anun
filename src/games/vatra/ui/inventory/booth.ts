import { signal } from '@preact/signals';
import type { Hero } from '../../realm/types';
import type { Stage } from '../../stage/stage';
import { hold } from './art';
import { Studio, type Frame } from './studio';

/** Seconds a blow is seen at the edge of the page. */
const SMARTS = 0.5;
/** Milliseconds after the first picture of a stage until the slab and the hall behind it are fetched, where nothing was done behind a loading screen. */
const LATER = 2500;
/** A hand that rested this many milliseconds has stopped, and how fast a swing may be, radians in a second. */
const STILL = 70;
const FAST = 7;
/** The longest a loading screen stays for them. */
const WAITS = 2500;

/** Stands between the page of the bag and the picture: who is on the slab, where on the page there is room for them, and who turns them. */
export class Booth {
  /** The piece of the page the hero is seen through. */
  window: HTMLElement | null = null;
  readonly level = signal(1);
  /** The own health, 0 to 1, for the thin line while the fight goes on. */
  readonly life = signal(1);
  readonly hurt = signal(false);
  /** A key or a stick that turns the hero, -1 to 1. */
  turn = 0;
  private studio: Studio | null = null;
  private since = 0;
  private hp = 0;
  private sore = 0;
  private hand: number | null = null;
  private last = 0;
  /** How quickly the hand goes, radians in a second, and when it went last. */
  private swing = 0;
  private moved = 0;
  private readonly at: Frame = { x: 0.5, y: 0.5, w: 0.4, h: 0.8 };

  /** Gets everything ready while nobody waits for it. */
  ready(stage: Stage): void {
    if (this.studio?.stage === stage) return;
    this.studio?.dispose();
    this.studio = null;
    if (!this.since) this.since = performance.now();
    if (performance.now() - this.since < LATER) return;
    this.make(stage);
  }
  /** Behind a loading screen: everything is fetched, and one picture is drawn that nobody sees. So the page comes at once when it is opened first. */
  async rehearse(stage: Stage, h: Hero | undefined): Promise<void> {
    if (this.studio?.stage === stage || !h) return;
    this.studio?.dispose();
    const s = this.make(stage);
    await Promise.race([Promise.all([s.ready, hold()]), new Promise((go) => setTimeout(go, WAITS))]);
    if (s.gone || this.studio !== s) return;
    s.draw({ h, level: 1, loop: 0 }, this.at, 0.016);
    s.leave();
  }
  private make(stage: Stage): Studio {
    this.since = 0;
    return (this.studio = new Studio(stage));
  }

  /** What has to be known of the own hero while the page is open. */
  feel(h: Hero, level: number, dt: number): void {
    this.level.value = level;
    const life = Math.max(0, Math.round((h.hp / Math.max(1, h.max)) * 100) / 100);
    if (h.hp < this.hp - h.max * 0.01) this.sore = SMARTS;
    this.hp = h.hp;
    this.sore = Math.max(0, this.sore - dt);
    this.life.value = life;
    this.hurt.value = this.sore > 0;
  }

  grab(x: number): void {
    this.hand = this.last = x;
    this.swing = 0;
    this.moved = performance.now();
    this.studio?.hold();
  }
  /** Once across its window is one whole turn. */
  pull(x: number, wide: number): void {
    if (this.hand === null) return;
    const by = ((x - this.last) / Math.max(120, wide)) * Math.PI * 1.5;
    this.last = x;
    if (!by) return;
    const now = performance.now();
    this.swing += (by / Math.max(0.004, (now - this.moved) / 1000) - this.swing) * 0.4;
    this.moved = now;
    this.studio?.push(by);
  }
  let(): void {
    // Whoever has stopped before letting go wants the hero to stand just so.
    if (this.hand !== null && performance.now() - this.moved < STILL) this.studio?.fling(Math.max(-FAST, Math.min(FAST, this.swing)));
    this.hand = null;
  }

  /** false: there is no room for a hero on the page, and the world is drawn as ever. */
  draw(stage: Stage, h: Hero, level: number, loop: number, dt: number, calm: boolean): boolean {
    const { window: win, at } = this;
    if (!win) return false;
    const s = this.studio?.stage === stage ? this.studio : this.make(stage);
    const [a, b] = [win.getBoundingClientRect(), stage.renderer.domElement.getBoundingClientRect()];
    if (!a.width || !b.width) return false;
    at.x = (a.left + a.width / 2 - b.left) / b.width;
    at.y = (a.top + a.height / 2 - b.top) / b.height;
    at.w = a.width / b.width;
    at.h = a.height / b.height;
    if (this.turn) s.lean(this.turn, dt);
    s.draw({ h, level, loop }, at, dt, calm);
    return true;
  }
  shut(): void {
    this.turn = 0;
    this.hand = null;
    this.studio?.leave();
  }
  dispose(): void {
    this.studio?.dispose();
    this.studio = null;
  }
}
