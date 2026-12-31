import { isBoss } from '../realm/kinds';
import type { Harm, Realm } from '../realm/realm';
import type { Foe, Hero } from '../realm/types';
import type { Gain } from '../items/items';
import type { GearSlot } from './types';

/**
 * What a legendary piece does besides its numbers. Each of them asks for another way to fight. `numbers` are the ones its
 * words show, and the rules below read the same ones.
 */
export interface Power {
  /** Where it can be found: a ring counts as `ring1`. */
  slots: readonly GearSlot[];
  numbers: readonly number[];
  /** What it changes in what one has. Everything else is done by the hooks of `Powers`. */
  gain?(g: Gain): void;
}
/** Hundredths. */
const part = (n: number): number => n / 100;

export const POWERS = {
  /** Harder from far away, weaker from close by: percent, metres, percent, metres. */
  farsight: { slots: ['head'], numbers: [35, 10, 15, 4] },
  /** A critical blow sends lightning to others: how many, harm, seconds until the next. */
  stormcrown: { slots: ['head'], numbers: [3, 30, 1] },
  /** Flasks do not heal any more. Each of the dead gives back a part of the health. */
  bloodprice: { slots: ['chest'], numbers: [3], gain: (g) => ([g.heal, g.leech] = [0, g.leech + part(3)]) },
  /** Whoever stands still and is not hit has a shield: seconds, percent of the health. */
  stonewill: { slots: ['shoulders'], numbers: [1, 20] },
  /** A dodge leaves burning ground behind: harm a second, seconds. */
  firewake: { slots: ['cloak'], numbers: [18, 3] },
  /** Every so many blows one of them falls twice: how many, percent of the blow. */
  twinblow: { slots: ['main'], numbers: [5, 80] },
  /** After seconds without a blow the next one does so much less. */
  bulwark: { slots: ['off'], numbers: [8, 70] },
  /** Whoever is thrown into a wall stuns those around: metres, seconds. */
  wallbreaker: { slots: ['hands'], numbers: [3.5, 0.8] },
  /** A plunge leaves a ring of fire: metres, harm a second, seconds. */
  cometfall: { slots: ['feet'], numbers: [4, 26, 4] },
  /** One dodge more, and a kick off a wall gives one back: how many, how many. */
  springheel: { slots: ['feet'], numbers: [1, 1], gain: (g) => (g.rolls += 1) },
  /** What goes off does more, but what was laid on them lasts shorter: percent, percent. */
  powder: { slots: ['belt'], numbers: [60, 40], gain: (g) => ((g.burst += part(60)), (g.last *= 1 - part(40))) },
  /** Everybody who stands close by makes one stronger: percent each, metres, how many count. */
  cornered: { slots: ['ring1'], numbers: [5, 4, 5] },
  /** Below a part of the health blows come faster: percent of the health, percent. */
  lastlight: { slots: ['ring1'], numbers: [35, 25] },
} as const satisfies Record<string, Power>;
export type PowerId = keyof typeof POWERS;
export const POWER_IDS = Object.keys(POWERS) as PowerId[];
export const powerOf = (id: PowerId): Power => POWERS[id];
export const isPower = (v: unknown): v is PowerId => typeof v === 'string' && Object.hasOwn(POWERS, v);
export const powersIn = (slot: GearSlot): PowerId[] => POWER_IDS.filter((id) => (POWERS[id].slots as readonly GearSlot[]).includes(slot === 'ring2' ? 'ring1' : slot));

/** What the powers remember of one hero. */
interface Mind {
  has: ReadonlySet<PowerId>;
  blows: number;
  still: number;
  storm: number;
  rolling: boolean;
  plunging: boolean;
  kicked: number;
}
/** The hooks. items/procChain.ts asks them where it works out a blow, and once a step for everybody. */
export class Powers {
  private readonly minds = new Map<number, Mind>();
  constructor(private readonly r: Realm) {}

  private of(h: Hero): Mind {
    let m = this.minds.get(h.id);
    if (!m) this.minds.set(h.id, (m = { has: new Set(), blows: 0, still: 0, storm: 0, rolling: false, plunging: false, kicked: 9 }));
    return m;
  }
  /** Worked out anew only when somebody has put something on or taken it off. */
  learn(h: Hero, has: ReadonlySet<PowerId>): void {
    this.of(h).has = has;
  }
  has(h: Hero, id: PowerId): boolean {
    return this.minds.get(h.id)?.has.has(id) ?? false;
  }

  /** Times the harm of a hero. */
  might(h: Hero): number {
    if (!this.has(h, 'cornered')) return 1;
    const [each, far, most] = POWERS.cornered.numbers;
    let n = 0;
    for (const f of this.r.foes) if (f.hp > 0 && f.act !== 'sleep' && f.act !== 'dive' && f.kind !== 'dummy' && Math.hypot(f.x - h.x, f.z - h.z) < far + f.r && Math.abs(f.y - h.y) < 3) if (++n >= most) break;
    return 1 + part(each) * n;
  }
  /** Times the harm to this one. */
  against(f: Foe, h: Hero): number {
    if (!this.has(h, 'farsight')) return 1;
    const [more, far, less, near] = POWERS.farsight.numbers;
    const d = Math.hypot(f.x - h.x, f.z - h.z);
    return d > far ? 1 + part(more) : d < near ? 1 - part(less) : 1;
  }
  haste(h: Hero): number {
    return this.has(h, 'lastlight') && h.hp < h.max * part(POWERS.lastlight.numbers[0]) ? part(POWERS.lastlight.numbers[1]) : 0;
  }
  /** Times what is left of a blow for a hero who has not been hit for `calm` seconds. */
  guarded(h: Hero, calm: number): number {
    return this.has(h, 'bulwark') && calm > POWERS.bulwark.numbers[0] ? 1 - part(POWERS.bulwark.numbers[1]) : 1;
  }
  /** A blow by hand has met. Gives back what has to happen after it: blows are never dealt inside of one another. */
  struck(h: Hero, base: number, o: Harm, crit: boolean): { twice: number; storm: boolean } | null {
    const m = this.of(h);
    if (!m.has.size) return null;
    let twice = 0;
    // A beam bites often: five of its bites are one blow.
    if (m.has.has('twinblow') && (m.blows += o.soft ? 0.2 : o.tool ? 0 : 1) >= POWERS.twinblow.numbers[0]) [m.blows, twice] = [0, base * part(POWERS.twinblow.numbers[1])];
    const storm = crit && m.has.has('stormcrown') && this.r.time >= m.storm;
    if (storm) m.storm = this.r.time + POWERS.stormcrown.numbers[2];
    return twice || storm ? { twice, storm } : null;
  }
  /** Somebody was thrown into a wall. */
  walled(f: Foe, h: Hero): void {
    if (!this.has(h, 'wallbreaker')) return;
    const [far, long] = POWERS.wallbreaker.numbers;
    for (const o of this.r.near(f.x, f.z, far)) if (o !== f && Math.abs(o.y - f.y) < 2.5) o.stun = Math.max(o.stun, long * (isBoss(o.kind) ? 0.25 : 1));
    this.r.tell({ e: 'nova', x: f.x, y: f.y, z: f.z, r: far, how: 'slam', by: h.id });
  }

  /** Once a step, on both ends of a line. `calm`: seconds since the last hit. */
  keeps(h: Hero, dt: number, calm: number): void {
    const m = this.of(h);
    const { r } = this;
    const { roll, plunge, kicked } = h.m;
    const rolls = roll > 0 && !m.rolling;
    const fell = plunge === null && m.plunging;
    const kicks = kicked < m.kicked && kicked < 0.1;
    m.rolling = roll > 0;
    m.plunging = plunge !== null;
    m.kicked = kicked;
    if (!m.has.size || h.down || h.gone) return void (m.still = 0);
    if (m.has.has('springheel') && kicks) h.m.charges = Math.min(3 + h.boon.rolls, h.m.charges + POWERS.springheel.numbers[1]);
    if (!r.auth) return;
    if (m.has.has('firewake') && rolls && h.grounded) {
      const [dps, long] = POWERS.firewake.numbers;
      r.zone({ x: h.x, y: h.y, z: h.z }, 'fire', 1.7, long, dps, 0, h.id);
    }
    if (m.has.has('cometfall') && fell && h.grounded) {
      const [far, dps, long] = POWERS.cometfall.numbers;
      r.zone({ x: h.x, y: h.y, z: h.z }, 'fire', far, long, dps, 0, h.id);
    }
    if (!m.has.has('stonewill')) return;
    // A hit begins the count anew, or nobody could ever be hurt who does not move.
    m.still = Math.hypot(h.vx, h.vz) < 0.4 && h.grounded && roll <= 0 ? Math.min(calm, m.still + dt) : 0;
    if (m.still > POWERS.stonewill.numbers[0]) h.shield = Math.max(h.shield, h.max * part(POWERS.stonewill.numbers[1]));
  }
}
