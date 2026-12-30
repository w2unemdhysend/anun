import { PATHS, type PathId } from '../classes/paths';
import type { ClassId } from '../player/classes';
import type { Element } from '../player/weave';
import type { Realm } from '../realm/realm';
import type { News } from '../realm/types';
import { ANYWHERE } from './figures';
import { EMBER, HUE, PATH, RAY, type Rgb } from './signs';

/** Seconds the light of a blow lasts. */
export const LIT = 0.12;
/** Seconds between two of them on the same body: less than three a second, however fast somebody strikes. */
export const REST = 0.34;
/** Eye comfort. The body itself takes light only above this, so there it is the rim alone. */
export const SOFT = 0.5;
/** Steel strikes sparks. */
const STEEL: Rgb = [1, 0.54, 0.2];
const STORM: Rgb = [0.74, 0.6, 1];
const WOVEN: Record<Element, Rgb> = { fire: HUE.fire, water: HUE.water, frost: HUE.cold, storm: STORM, force: HUE.arcane };
const HANDS: Partial<Record<ClassId, Rgb>> = { warlock: EMBER, gravimancer: HUE.arcane, cleric: HUE.gold };

/** As bright as any other, and never white: the weakest part is at most 0.6 of the strongest. */
export function tinted([r, g, b]: Rgb): Rgb {
  const top = Math.max(r, g, b);
  const low = Math.min(r, g, b) / top;
  const k = low > 0.6 ? 0.4 / (1 - low + 1e-6) : 1;
  // Grey has no colour that could be made stronger.
  if (low > 0.97) return STEEL;
  const at = (v: number): number => Math.max(0, 1 - (1 - v / top) * k);
  return [at(r), at(g), at(b)];
}
const PATHED = Object.fromEntries((Object.keys(PATHS) as PathId[]).map((p) => [p, tinted(p === 'striker' ? STORM : PATH[p].hue)])) as Record<PathId, Rgb>;
const RAYS = Object.fromEntries(Object.entries({ ...RAY, storm: STORM }).map(([k, v]) => [k, tinted(v)])) as Record<keyof typeof RAY, Rgb>;
const WEAVES = Object.fromEntries(Object.entries(WOVEN).map(([k, v]) => [k, tinted(v)])) as Record<Element, Rgb>;
const HELD = Object.fromEntries(Object.entries(HANDS).map(([k, v]) => [k, tinted(v)])) as typeof HANDS;

/** The colour of what struck. `woven`: the last element a weaver has called. */
export function hueOf(r: Pick<Realm, 'hero' | 'beams'>, e: Extract<News, { e: 'hit' }>, woven?: Element): Rgb {
  if (e.how === 'splat' || e.how === 'bowl') return STEEL;
  for (const b of r.beams) if (b.id === e.by) return RAYS[b.el];
  const h = r.hero(e.by);
  if (!h) return e.how === 'burn' ? WEAVES.fire : STEEL;
  if (h.cls === 'weaver' && woven) return WEAVES[woven];
  return h.path ? PATHED[h.path] : (HELD[h.cls] ?? STEEL);
}

/** The light a blow leaves on a body for a moment: a rim on the side it came from. */
export class Struck {
  /** 1 to 0. */
  power = 0;
  private rest = 0;
  readonly blow: [number, number, number, number] = [ANYWHERE, 1, 0.54, 0.2];
  /** From where, as a direction in the world, and in which colour. */
  from(x: number, z: number, hue: Rgb): void {
    this.blow[0] = x || z ? Math.atan2(z, x) : ANYWHERE;
    [this.blow[1], this.blow[2], this.blow[3]] = hue;
  }
  /** False: too soon after the last one. */
  hit(calm: boolean): boolean {
    if (this.rest > 0) return false;
    this.power = calm ? SOFT : 1;
    this.rest = REST;
    return true;
  }
  step(dt: number, calm: boolean): void {
    this.rest -= dt;
    this.power = Math.max(0, this.power - (dt / LIT) * (calm ? SOFT : 1));
  }
}
