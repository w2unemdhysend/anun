import { along, DEEP, endOf, spotOf } from '../maps/passage';
import type { Joint, Spot } from '../world/plan';
import { WorldChunkStreamer } from '../world/streamer';
import { Course, living, masters } from './course';

/** Seconds the first one in the tunnel waits for the others. */
const WAITS = 9;
/** One can walk past most of them here, so each land counts for more than a place elsewhere. */
const COUNTS = 0.6;

/** One land after the other without an end. The tunnel at the end of each is the beginning of the next. */
export class Drift extends Course {
  readonly way: WorldChunkStreamer;
  /** Everybody is in the tunnel: whoever holds the next place may take this one for it. */
  ready = false;
  private readonly out: Joint | null;

  constructor(...a: ConstructorParameters<typeof Course>) {
    super(...a);
    const { r } = this;
    this.way = new WorldChunkStreamer(r.run.seed, r.run.stone.biome);
    this.out = endOf(r.place, 'out');
    this.depth = r.run.step * COUNTS;
  }
  override begin(): void {
    const { r, now } = this;
    now.goal = r.place.boss ? 'seek' : 'reach';
    now.segment = r.run.step;
    now.gate = this.way.toGate(r.run.step);
    now.next = this.way.leg(r.run.step + 1).biome;
  }
  protected override rules(_dt: number): void {
    const { r, now, out } = this;
    const all = living(r);
    now.living = all.length;
    now.masters = r.phase === 'boss' ? masters(r).length : 0;
    const deep = out && r.phase !== 'boss' && r.phase !== 'lost' ? all.filter((h) => along(out, h) >= DEEP) : [];
    now.inside = deep.length;
    if (!deep.length) {
      this.ready = false;
      now.left = 0;
      now.goal = r.phase === 'boss' ? 'master' : r.phase === 'won' || !r.place.boss ? 'reach' : 'seek';
      return;
    }
    if (now.goal !== 'cross') {
      this.set('cross');
      now.left = WAITS;
      r.tell({ e: 'sign', what: 'cross', n: deep.length });
    }
    if (deep.length === all.length) this.ready = true;
    else if (now.left <= 0) {
      // Those who are late find themselves beside the others.
      for (const h of all) if (!deep.includes(h)) r.bring(h, this.inside());
      this.ready = true;
    } else this.ready = false;
  }
  /** Between the two corners of the tunnel. */
  private inside(): Spot {
    const first = living(this.r).find((h) => along(this.out!, h) >= DEEP);
    return first ? { ...first.safe } : spotOf(this.out!, 6.5, 3);
  }
  protected override leave(at: Spot): void {
    const { r } = this;
    r.wayOut(['beacon'], r.place.boss ?? at);
    r.tell({ e: 'sign', what: 'beacon', n: r.run.step + 1 });
  }
}
