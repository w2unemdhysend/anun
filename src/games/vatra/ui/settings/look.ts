import { signal } from '@preact/signals';
import * as perf from '../../../../app/perf';
import { change, graded } from '../../config/graphics';
import { Drift } from '../../modes/drift';
import type { Realm } from '../../realm/realm';
import { crew } from '../../stage/crew';
import { Stage } from '../../stage/stage';
import type { Scenery } from '../../rendering/scenery';
import { graphics } from './kept';

/** Milliseconds before anything changes, so that a slider that is being pulled does not ask for every step. */
const SOON = 60;
/** And before something is built, which takes longer: the hand has to have come to rest. */
const RESTS = 380;
const HERE = { x: 0, y: 0, z: 0 };

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/**
 * Sees to it that the picture is the one the player wishes, while everybody plays. What can change where it stands does so at once. What has to be
 * built is built beside the old picture, in slices, and takes its place within one frame.
 */
export class Look {
  /** Something is being built, and the last thing that was could not be. */
  readonly building = signal(false);
  readonly failed = signal(false);
  /** What is drawn now in dots, and how much of all the dots of the screen that is. */
  readonly size = signal({ w: 0, h: 0, share: 1 });
  private busy = false;
  private asked = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly o: {
      stage(): Stage | null;
      /** The realm on the screen. null while another one is on its way: then this waits, and is asked again when it is there. */
      shown(): Realm | null;
      /** Another stage takes over within this frame, with this place on it. */
      swap(next: Stage, s: Scenery): void;
      /** The same stage has a new picture of the place. */
      again(): void;
      fit(): void;
      /** The world stands still: only the page of settings is looked at. */
      still(): boolean;
    },
  ) {}

  /** Something may have changed. */
  ask(): void {
    this.asked = performance.now();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.run(), SOON);
  }
  stop(): void {
    clearTimeout(this.timer);
    this.making?.dispose(this.o.stage() ?? undefined);
  }
  /** The stage that is being built. */
  private making: Stage | null = null;

  private async run(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      // Whatever is wished while this works is done in the next round.
      for (;;) {
        const [stage, r] = [this.o.stage(), this.o.shown()];
        if (!stage || !r) break;
        const next = graded(perf.plan.peek().tier, graphics.peek());
        const how = change(stage.grade, next);
        if (how === 'same') break;
        if (how === 'live') {
          await stage.regrade(next);
          this.o.fit();
          continue;
        }
        const rest = RESTS - (performance.now() - this.asked);
        if (rest > 0) {
          await wait(rest);
          continue;
        }
        this.building.value = true;
        if (how === 'place') {
          await stage.regrade(next);
          this.o.fit();
          const s = await stage.prepare(r.place, r.terms.light);
          if (this.o.stage() !== stage || this.o.shown() !== r) {
            stage.drop(s);
            continue;
          }
          const was = stage.shown;
          stage.show(s, HERE);
          if (was) stage.drop(was);
          this.o.again();
        } else await this.anew(stage, r);
      }
      this.failed.value = false;
    } catch (e) {
      // The old picture is still there. Nothing is tried again before the player wishes something else.
      if (import.meta.env.DEV) console.error(e);
      this.failed.value = true;
    } finally {
      this.busy = false;
      this.building.value = false;
    }
  }

  private async anew(old: Stage, r: Realm): Promise<void> {
    const stage = (this.making = new Stage(old.canvas, perf.plan.peek(), graphics.peek(), old));
    stage.idle = this.o.still;
    try {
      await stage.load(r.place.biome, crew(r.place, [...new Set(r.heroes.map((h) => h.cls))]), undefined, r.place);
      const s = await stage.prepare(r.place, r.terms.light);
      await stage.rehearse();
      if (r.course instanceof Drift) await stage.stock();
      if (this.o.stage() === old && this.o.shown() === r) {
        this.o.swap(stage, s);
        // Tools, and whoever has come since: they are not needed for the first picture.
        for (const [key, w] of old.wants) if (!stage.wants.has(key)) void stage.need(w.name, w.most, w.stone).catch(() => {});
        return;
      }
    } catch (e) {
      stage.dispose(old);
      throw e;
    } finally {
      this.making = null;
    }
    stage.dispose(old);
  }
}
