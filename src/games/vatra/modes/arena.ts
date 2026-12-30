import { BiomeRegistry } from '../world/biomes/registry';
import type { Foe, Hero } from '../realm/types';
import { Course, living, masters } from './course';
import { called, dismiss, master, Patience, send } from './waves';

/** Metres of the dome, and seconds it takes one hero to call the way out. */
export const DOME = 18;
export const CHARGE = 75;
/** Each friend in the dome makes it so much faster. */
const EACH = 0.2;
/** Seconds between two waves, and how near a hand has to be. */
const EVERY = 8;
export const HAND = 3.6;

/** One wide ground. What stands in its middle calls the way out, and everybody who sleeps here hears it, too. */
export class Arena extends Course {
  private due = 0;
  private half = false;
  private full = false;
  private readonly patience = new Patience();

  override begin(): void {
    const d = this.r.place.device!;
    Object.assign(this.now, { goal: 'call', x: d.x, y: d.y, z: d.z });
  }
  override use(h: Hero): boolean {
    const { r, now } = this;
    if (now.goal !== 'call' || Math.hypot(h.x - now.x, h.z - now.z) > HAND || Math.abs(h.y - now.y) > 2) return false;
    this.set('hold');
    now.r = DOME;
    this.due = 2;
    r.tell({ e: 'sign', what: 'called', n: 0 });
    return true;
  }
  protected override rules(dt: number): void {
    const { r, now } = this;
    const all = living(r);
    now.living = all.length;
    now.masters = masters(r).length;
    now.foes = called(r);
    if (now.goal === 'leave' || now.goal === 'call') return;
    now.inside = all.filter((h) => Math.hypot(h.x - now.x, h.z - now.z) < now.r && Math.abs(h.y - now.y) < 6).length;
    if (now.inside && now.charge < 1) now.charge = Math.min(1, now.charge + (dt * (1 + EACH * (now.inside - 1))) / CHARGE);
    if (!this.half && now.charge >= 0.5) {
      this.half = true;
      r.tell({ e: 'sign', what: 'half', n: 0 });
      for (let n = r.sealed('swarms') || r.run.loop > 1 ? 2 : 1; n > 0; n--) master(r, BiomeRegistry[r.place.biome].boss, r.place.device!, 13);
    }
    if (now.charge >= 1 && !this.full) {
      this.full = true;
      r.tell({ e: 'sign', what: 'charged', n: 0 });
      // One of them may still be on its feet: then it is about it alone.
      this.set(masters(r).length ? 'master' : 'hold');
    }
    if (this.full) {
      if (!now.masters) this.done();
      else if (all.length) this.patience.step(r, all[0]!, now.masters, dt);
      return;
    }
    if ((this.due -= dt) > 0 || !all.length) return;
    this.due = EVERY * (now.masters ? 1.6 : 1);
    now.wave++;
    const { heat } = r;
    const n = Math.round((5 + r.terms.order.tier / 3 + now.charge * 4) * heat.many);
    // From two sides at once, and one in four times with a champion in front.
    const a = r.rnd() * 6.28;
    for (const side of [0, Math.PI * (0.6 + r.rnd() * 0.8)]) {
      const at = { x: now.x + Math.cos(a + side) * 26, y: now.y, z: now.z + Math.sin(a + side) * 26 };
      const champion = r.rnd() < 0.22 + heat.elites ? 1 : 0;
      if (!send(r, at, Math.ceil(n / 2), 1, 8, champion)) send(r, r.place.device!, Math.ceil(n / 2), 16, 30, champion);
    }
  }
  private done(): void {
    const { r, now } = this;
    dismiss(r);
    r.finish(true);
    Object.assign(now, { r: 0, inside: 0, left: 0 });
    this.set('leave');
    r.drop('chest', 1, { x: now.x + 3, y: now.y, z: now.z });
    r.wayOut(['home', 'loop'], { x: now.x, y: now.y, z: now.z });
  }
  /** The way out is what counts here, and not the master alone. */
  override mastered(_f: Foe): void {}
}
