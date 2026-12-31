import { Powers, POWERS } from '../equipment/powers';
import { against, EMBER as STONES, powersOf, type Bane } from '../equipment/stats';
import { gainOf, EMBER } from './cards';
import { DODGE, DROP, DRUM, EVERY, foeGains, ITEM_IDS, LIMITS, ODDS, SPARE, type FoeGain, type Gain, type ItemId } from './items';
import { isBoss } from '../realm/kinds';
import type { Harm, Realm } from '../realm/realm';
import type { Foe, Hero, News, Shot } from '../realm/types';
import { sees } from '../world/ground';
import type { Spot } from '../world/plan';

/**
 * What a blow sets off, and what that sets off in turn. A blow only throws the dice here. What comes of it waits in a row
 * and happens at the end of the step, so nothing ever runs inside of something else, and the same steps with the same
 * wishes always end the same way.
 */
export interface Chain {
  /** Items that have done their thing in this chain already. None of them does it twice. */
  mask: number;
  depth: number;
  /** How strong it still is: times every chance. */
  k: number;
}
const FRESH: Chain = { mask: 0, depth: 0, k: 1 };
/** Deeper than this nothing sets off anything. */
export const DEEP = 4;
/** What is left of the strength from one link to the next. */
const FADES = 0.5;
/**
 * So many blows out of chains in one step, and so many pictures of them between two times somebody looks. Over the first
 * the harm is still done, as one sum to whoever was hit. Over the second it only is not shown.
 */
export const BUDGET = { step: 220, show: 90 } as const;

const FIRES = ['cinder', 'rime', 'thunderstone', 'wasplamp', 'sluicekey', 'coil', 'prism', 'icecore', 'backspring', 'lens', 'echoshell', 'pitchflask', 'starshard', 'soles', 'thorns', 'owl'] as const satisfies readonly ItemId[];
/** What comes out of gear and not out of the satchel. It follows the same rules. */
const WORN = ['brand', 'slash', 'twinblow', 'stormcrown', 'answer'] as const;
type Firing = (typeof FIRES)[number] | (typeof WORN)[number];
export const BIT = Object.fromEntries([...FIRES, ...WORN].map((id, i) => [id, 1 << i])) as Record<Firing, number>;

/** How much a blow counts for what lies in the satchel: all of it for a heavy one, a fifth for one tick of a beam. */
export const weightOf = (o: Pick<Harm, 'k' | 'soft' | 'tool' | 'heavy'>): number => o.k ?? (o.soft ? 0.2 : o.tool ? 0.25 : o.heavy ? 1 : 0.7);

/** What the chains remember of one hero. */
interface Pulse {
  /** Blows until the coil, and of the dead until the star. */
  hits: number;
  kills: number;
  drum: number;
  drumLeft: number;
  /** Seconds since the last blow taken, and until the owl shoots. */
  calm: number;
  owl: number;
  /** Seconds in which the first blow after a roll does more, and the step in which it fell. */
  dodge: number;
  dodged: number;
  rolling: boolean;
  /** The swing that has struck behind already. */
  back: number;
  /** The highest point since the feet left the ground, how deep the last fall was, and when it ended. */
  top: number;
  fell: number;
  fellAt: number;
  grit: boolean;
  gain: Gain;
  stamp: number;
  cards: unknown;
  worn: unknown;
}

export class Chains {
  private readonly pulses = new Map<number, Pulse>();
  private row: (() => void)[] = [];
  private readonly shots = new WeakMap<Shot, Chain>();
  /** Blows out of chains in this step. */
  private spent = 0;
  private shown = 0;
  /** What went over the budget, and what was dealt without a number yet. */
  private readonly owed = new Map<Foe, { n: number; by: Hero }>();
  private readonly told = new Map<Foe, { n: number; by: number; how: 'hit' | 'crit' | 'splat' | 'burn' | 'bowl' }>();
  private step = 0;
  foe: FoeGain = foeGains({});
  private foeStamp = 0;
  /** For the tests and for measuring: how often each has fired. */
  readonly fired: Partial<Record<Firing, number>> = {};
  most = { row: 0, blows: 0, owed: 0 };
  /** What the legendary pieces do. */
  readonly powers: Powers;

  constructor(private readonly r: Realm) {
    this.powers = new Powers(r);
  }

  private of(h: Hero): Pulse {
    let p = this.pulses.get(h.id);
    if (!p) this.pulses.set(h.id, (p = { hits: 0, kills: 0, drum: 0, drumLeft: 0, calm: 0, owl: EVERY.owl, dodge: 0, dodged: -1, rolling: false, back: -1, top: h.y, fell: 0, fellAt: -9, grit: false, gain: gainOf({}, {}, h.cls, h.path), stamp: -1, cards: null, worn: null }));
    return p;
  }

  /* ------------------------------------------------------------ what everybody has */

  /** Everything the satchel, the cards and the clothes give to one hero. Worked out anew only when something has changed. */
  gain(h: Hero): Gain {
    const { items } = this.r;
    const p = this.of(h);
    let stamp = (h.path?.length ?? 0) * 7 + h.cls.length;
    for (let i = 0; i < ITEM_IDS.length; i++) stamp = (Math.imul(stamp, 31) + (items[ITEM_IDS[i]!] ?? 0)) | 0;
    if (stamp !== p.stamp || p.cards !== h.cards || p.worn !== h.worn) {
      Object.assign(p, { stamp, cards: h.cards, worn: h.worn, gain: gainOf(items, h.cards, h.cls, h.path, h.worn) });
      this.powers.learn(h, powersOf(h.worn, h.cls));
    }
    return p.gain;
  }
  /** At the beginning of a step. */
  begin(): void {
    this.step++;
    for (const h of this.r.heroes) h.boon = this.gain(h);
    const { foeItems } = this.r;
    let stamp = 0;
    for (const id of ITEM_IDS) stamp = (Math.imul(stamp, 31) + (foeItems[id] ?? 0)) | 0;
    if (stamp !== this.foeStamp) [this.foe, this.foeStamp] = [foeGains(foeItems), stamp];
  }
  /** Times the speed of blows, with the drum in it. */
  haste(h: Hero): number {
    const p = this.pulses.get(h.id);
    return Math.min(LIMITS.haste, h.boon.haste + (p && p.drumLeft > 0 ? p.drum * h.boon.drum : 0) + this.powers.haste(h));
  }
  /** Times the harm of a blow, for where and when it falls. */
  might(h: Hero): number {
    const { boon } = h;
    let k = boon.dmg;
    if (boon.air !== 1 && !h.grounded) k *= boon.air;
    if (boon.dodge) {
      const p = this.of(h);
      // Everybody whom the same blow meets.
      if (p.dodge > 0 || p.dodged === this.step) {
        k *= 1 + boon.dodge;
        [p.dodge, p.dodged] = [0, this.step];
      }
    }
    if (boon.own && h.cls === 'reaper') k *= 1 + EMBER.debt * (1 - Math.max(0, h.hp / h.max));
    return k * this.powers.might(h);
  }

  /** Times the harm of anything a hero does to this one. */
  against(f: Foe, by: Hero | null): number {
    if (!by) return 1;
    return (1 - this.foe.plate) * (f.elite || f.keeper || isBoss(f.kind) ? by.boon.big : 1) * this.powers.against(f, by);
  }

  /* ------------------------------------------------------------ the row */

  private fires(id: Firing, c: Chain, run: (next: Chain) => void): void {
    this.fired[id] = (this.fired[id] ?? 0) + 1;
    const next: Chain = { mask: c.mask | BIT[id], depth: c.depth + 1, k: c.k * FADES };
    this.row.push(() => run(next));
  }
  /** One blow out of a chain, as long as there is room for it in this step. */
  private deal(f: Foe, n: number, by: Hero, chain: Chain, o: Harm = {}): void {
    if (f.hp <= 0) return;
    if (this.spent >= BUDGET.step) {
      const old = this.owed.get(f);
      if (old) old.n += n;
      else this.owed.set(f, { n, by });
      return;
    }
    this.spent++;
    this.r.harm(f, n, by, { ...o, chain });
  }
  /** Everybody around a point. */
  private around(at: Spot, rad: number, n: number, by: Hero, chain: Chain, o: Harm = {}, but = -1): void {
    for (const f of this.r.near(at.x, at.z, rad)) {
      if (f.id === but || Math.abs(f.y - at.y) > 3) continue;
      const d = Math.hypot(f.x - at.x, f.z - at.z) || 1;
      this.deal(f, n, by, chain, { ...o, dx: (f.x - at.x) / d, dz: (f.z - at.z) / d });
    }
  }
  /** Tells of something that is only to be looked at. */
  private show(n: News): void {
    if (this.shown++ < BUDGET.show) this.r.tell(n);
  }
  /** Somebody has taken the news: there is room for new pictures. */
  looked(): void {
    this.shown = 0;
  }
  /** Numbers over one head within one step become one number. */
  counts(f: Foe, n: number, by: Hero | null, how: 'hit' | 'crit' | 'splat' | 'burn' | 'bowl'): void {
    const old = this.told.get(f);
    if (!old) this.told.set(f, { n, by: by?.id ?? -1, how });
    else {
      old.n += n;
      if (how === 'crit') old.how = how;
    }
  }
  /** What was counted for one of them is told, before they fall at the latest. */
  tells(f: Foe): void {
    const t = this.told.get(f);
    if (!t) return;
    this.told.delete(f);
    this.r.tell({ e: 'hit', x: f.x, y: f.y + f.h * 0.75, z: f.z, n: Math.min(LIMITS.told, Math.max(1, Math.round(t.n))), by: t.by, how: t.how, id: f.id });
  }

  /** The end of a step: everything that was set off in it, and whatever that sets off. */
  run(): void {
    const { row } = this;
    for (let i = 0; i < row.length; i++) row[i]!();
    this.most.row = Math.max(this.most.row, row.length);
    this.most.blows = Math.max(this.most.blows, this.spent);
    this.most.owed = Math.max(this.most.owed, this.owed.size);
    row.length = 0;
    this.spent = 0;
    if (this.owed.size) {
      const all = [...this.owed];
      this.owed.clear();
      const last: Chain = { mask: -1, depth: DEEP, k: 0 };
      for (const [f, { n, by }] of all) if (f.hp > 0) this.r.harm(f, n, by, { chain: last });
      row.length = 0;
    }
    for (const f of [...this.told.keys()]) this.tells(f);
  }

  /* ------------------------------------------------------------ shots that belong to a chain */

  private shoot(chain: Chain, s: Parameters<Realm['shoot']>[0], but = -1): void {
    const shot = this.r.shoot(s);
    if (but >= 0) shot.met.push(but);
    this.shots.set(shot, chain);
  }
  /** Out of which chain a shot came, or nothing for one that was shot by hand. */
  behind(s: Shot): Chain | undefined {
    return this.shots.get(s);
  }

  /* ------------------------------------------------------------ hooks */

  /** A blow has met. `base` is what it does before anything multiplies it. */
  struck(f: Foe, by: Hero, base: number, o: Harm, cold: boolean, crit = false): void {
    const g = by.boon;
    const { r } = this;
    const c = o.chain ?? FRESH;
    const first = c.depth === 0;
    if (first && by.gift > 0 && by.cls === 'warrior' && g.own && !by.down) by.hp = Math.min(by.max, by.hp + by.max * EMBER.ironskin.heals * weightOf(o));
    if (first && this.foe.thorns && !o.soft && !o.tool && Math.hypot(f.x - by.x, f.z - by.z) < 4) r.bleed(by, Math.min(by.max * this.foe.thorns, by.hp - 1));
    if (g.reap && f.hp > 0 && f.hp < f.max * g.reap && !isBoss(f.kind) && !f.keeper && f.kind !== 'dummy') f.hp = 0;
    if (c.depth >= DEEP) return;
    const k = weightOf(o) * c.k;
    if (k <= 0) return;
    const may = (id: Firing): boolean => !(c.mask & BIT[id]);
    const luck = (id: Firing, p: number): boolean => p > 0 && may(id) && r.rnd() < p * k;

    if (luck('cinder', g.burn)) this.fires('cinder', c, () => r.lays(f, 0, { burn: 8 }, g));
    if (luck('rime', g.chill)) this.fires('rime', c, () => r.lays(f, 0, { chill: 2 }, g));
    if (luck('thunderstone', g.arc)) this.fires('thunderstone', c, (n) => this.jumps(f, 2, 16, by, n));
    if (luck('brand', g.brand)) this.fires('brand', c, () => r.lays(f, 0, { ail: 'marked', lasts: STONES.lasts }, g));
    // It bleeds as much as from a blow of this strength.
    if (luck('slash', g.slash)) this.fires('slash', c, () => r.lays(f, Math.max(base, 20), { ail: 'bleeding', lasts: STONES.lasts }, g));
    const own = first ? this.powers.struck(by, base, o, crit) : null;
    if (own?.twice)
      this.fires('twinblow', c, (n) => {
        r.after(0.12, () => this.row.push(() => this.deal(f, own.twice, by, n, { k: 0.5, dx: o.dx ?? 0, dz: o.dz ?? 0, push: (o.push ?? 0) * 0.5 })));
      });
    if (own?.storm) this.fires('stormcrown', c, (n) => this.jumps(f, POWERS.stormcrown.numbers[0], POWERS.stormcrown.numbers[1], by, n));
    if (g.wasp && luck('wasplamp', ODDS.wasp))
      this.fires('wasplamp', c, (n) => {
        const a = r.rnd() * 6.28;
        this.shoot({ ...n, k: n.k * 0.6 }, { by: by.id, look: 'fireball', x: by.x, y: by.y + 2, z: by.z, vx: Math.cos(a) * 14, vy: 3, vz: Math.sin(a) * 14, r: 0.16, dmg: g.wasp, push: 60, up: 0, pierce: 0, blast: 0, fall: 0, life: 2.2, brew: null, home: -2, heavy: false, bounce: 1, ail: null, det: false });
      });
    if (g.sluice && luck('sluicekey', ODDS.sluice))
      this.fires('sluicekey', c, (n) => {
        this.show({ e: 'nova', x: f.x, y: f.y, z: f.z, r: 4, how: 'water', by: by.id });
        this.around(f, 4, g.sluice, by, n, { k: 0.4, wet: 5, push: 420, up: 90 });
      });
    if (g.coil && may('coil')) {
      const p = this.of(by);
      p.hits += (o.soft ? 0.2 : o.tool ? 0.25 : 1) * c.k;
      if (p.hits >= EVERY.coil) {
        p.hits -= EVERY.coil;
        // More of them than lightning can jump: then it strikes harder.
        this.fires('coil', c, (n) => this.jumps(f, Math.min(LIMITS.coil, g.coil), 30 * Math.max(1, g.coil / LIMITS.coil), by, n));
      }
    }
    if (g.prism && luck('prism', ODDS.prism)) {
      const a = o.dx || o.dz ? Math.atan2(o.dz ?? 0, o.dx ?? 0) : r.rnd() * 6.28;
      const at = { x: f.x, y: f.y + f.h * 0.6, z: f.z };
      this.fires('prism', c, (n) => {
        for (const s of [-0.45, 0.45]) this.shoot(n, { by: by.id, look: 'shard', ...at, vx: Math.cos(a + s) * 26, vy: 0, vz: Math.sin(a + s) * 26, r: 0.18, dmg: base * g.prism, push: 80, up: 0, pierce: 1, blast: 0, fall: 0, life: 0.5, brew: null, home: -1, heavy: false, bounce: 0, ail: null, det: false }, f.id);
      });
    }
    if (g.lens && luck('lens', g.lens) && !r.zones.some((z) => z.kind === 'well' && z.by === by.id && Math.hypot(z.x - f.x, z.z - f.z) < g.well)) {
      const at = { x: f.x, y: f.y, z: f.z };
      this.fires('lens', c, () => r.zone(at, 'well', g.well, 1.8, 0, 0, by.id));
    }
    if (!o.heavy) return;
    if (g.core && cold && may('icecore')) {
      f.ail.chilled = 0;
      const at = { x: f.x, y: f.y, z: f.z };
      this.fires('icecore', c, (n) => {
        this.show({ e: 'nova', ...at, r: 3.4, how: 'cold', by: by.id });
        this.around(at, 3.4, g.core, by, n, { k: 0.5, push: 260, up: 90 });
      });
    }
    if (g.back && may('backspring')) {
      const p = this.of(by);
      if (p.back !== by.swing) {
        p.back = by.swing;
        this.fires('backspring', c, (n) => {
          const yaw = by.yaw + Math.PI;
          this.show({ e: 'swing', by: by.id, x: by.x, y: by.y + 1, z: by.z, yaw, reach: 4, half: 1.2, heavy: true, swing: by.swing });
          for (const q of r.near(by.x, by.z, 4)) {
            const off = Math.atan2(q.z - by.z, q.x - by.x) - yaw;
            if (Math.abs(q.y - by.y) > 2.2 || Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > 1.3) continue;
            this.deal(q, base * g.back, by, n, { k: 0.5, dx: Math.cos(yaw), dz: Math.sin(yaw), push: 480, up: 90 });
          }
        });
      }
    }
    if (g.echo && may('echoshell')) this.fires('echoshell', c, (n) => r.after(0.5, () => this.row.push(() => this.deal(f, base * g.echo, by, n, { k: 0.5 }))));
  }
  private jumps(f: Foe, many: number, dmg: number, by: Hero, chain: Chain): void {
    // Lightning finds its own way. It only has to fit into the step.
    if (this.spent >= BUDGET.step) return this.deal(f, dmg * many, by, chain);
    this.spent += many;
    this.r.leaps(f, many, dmg, by, { chain, k: 0.4, stun: 0.1 });
  }

  /** Somebody was thrown into a wall by this hero. */
  walled(f: Foe, by: Hero): void {
    this.powers.walled(f, by);
  }

  /** Somebody has fallen. `c` is the chain of the blow that did it. */
  fallen(f: Foe, by: Hero, c: Chain = FRESH): void {
    const g = by.boon;
    if (c.depth >= DEEP) return;
    const at = { x: f.x, y: f.y, z: f.z };
    if (g.pitch && !(c.mask & BIT.pitchflask))
      this.fires('pitchflask', c, (n) => {
        this.show({ e: 'boom', ...at, y: at.y + 0.4, r: 2.8, how: 'oil', by: by.id });
        this.around(at, 2.8, g.pitch, by, n, { k: 0.4, burn: 7, push: 160, up: 60 }, f.id);
      });
    if (!g.star || c.mask & BIT.starshard) return;
    const p = this.of(by);
    if (++p.kills < EVERY.star) return;
    p.kills = 0;
    this.fires('starshard', c, (n) => this.r.after(0.45, () => this.row.push(() => {
      this.r.tell({ e: 'boom', ...at, y: at.y + 0.3, r: 5, how: 'arcane', by: by.id });
      this.around(at, 5, g.star, by, n, { heavy: true, k: 0.6, push: 700, up: 320, burn: 7 });
    })));
  }
  /** Known on both ends of a line, because it changes how fast blows are. */
  drums(h: Hero): void {
    if (!h.boon.drum) return;
    const p = this.of(h);
    Object.assign(p, { drum: Math.min(DRUM.most, p.drum + 1), drumLeft: DRUM.long });
  }

  /** Feet are back on the ground. */
  landed(h: Hero): void {
    const p = this.of(h);
    // Whoever plays elsewhere stood on the ground here a moment before the word of it came.
    const deep = Math.max(p.top - h.y, this.r.time - p.fellAt < 0.4 ? p.fell : 0);
    Object.assign(p, { top: h.y, fell: 0 });
    if (!this.r.auth || !h.boon.soles || deep < DROP || h.down) return;
    const at = { x: h.x, y: h.y, z: h.z };
    this.fires('soles', FRESH, (n) => {
      this.show({ e: 'boom', ...at, y: at.y + 0.2, r: 3.4, how: 'slam', by: h.id });
      this.around(at, 3.4, h.boon.soles, h, n, { heavy: true, k: 0.6, push: 420, up: 240 });
    });
  }

  /** What is left of a blow for this hero, and what the one who struck gets back. */
  guarded(h: Hero, n: number, from?: Foe, bane?: Bane): number {
    const g = h.boon;
    // A fifth of it always gets through.
    n = Math.max(n * 0.2, n - g.plate) * g.hide * this.powers.guarded(h, this.of(h).calm);
    if (g.mail) n *= 100 / (100 + g.mail);
    if (bane) n *= 1 - against(g, bane);
    if (from && from.hp > 0) this.answers(h, from, g);
    if (from && g.thorns && from.hp > 0) this.fires('thorns', FRESH, (c) => this.deal(from, g.thorns, h, c, { k: 0.3 }));
    if (from && this.foe.burn && this.r.rnd() < this.foe.burn) this.r.zone({ x: h.x, y: h.y, z: h.z }, 'fire', 1.2, 2, 8, 0, -1);
    return n;
  }
  /** Stones in what one wears answer whoever strikes. */
  private answers(h: Hero, f: Foe, g: Gain): void {
    const { r } = this;
    const luck = (p: number): boolean => p > 0 && r.rnd() < p;
    if (luck(g.scorch)) this.fires('answer', FRESH, () => r.lays(f, 0, { burn: 8 }, g));
    if (luck(g.frost)) this.fires('answer', FRESH, () => r.lays(f, 0, { chill: 2.5 }, g));
    if (luck(g.jolt)) this.fires('answer', FRESH, (c) => this.deal(f, 12, h, c, { stun: 0.6, k: 0.2 }));
    if (luck(g.repel))
      this.fires('answer', FRESH, (c) => {
        const d = Math.hypot(f.x - h.x, f.z - h.z) || 1;
        this.deal(f, 6, h, c, { dx: (f.x - h.x) / d, dz: (f.z - h.z) / d, push: 620, up: 160, k: 0.2 });
      });
  }
  /** Any health that is lost begins the waiting anew. */
  bled(h: Hero): void {
    this.of(h).calm = 0;
  }
  /** Instead of falling. True when somebody stays on their feet. */
  saves(h: Hero): boolean {
    const { r } = this;
    const p = this.of(h);
    if (h.boon.grit && !p.grit) {
      p.grit = true;
      h.hp = 1;
      h.m.safe = Math.max(h.m.safe, 1.5);
      h.shield = Math.max(h.shield, h.max * 0.2);
      return true;
    }
    if (!(r.items.lastember! > 0)) return false;
    r.items.lastember!--;
    h.hp = Math.round(h.max * SPARE);
    h.m.safe = Math.max(h.m.safe, 2);
    r.tell({ e: 'item', id: 'lastember', n: -1, by: h.id, how: 'spent', x: h.x, y: h.y, z: h.z });
    r.tell({ e: 'nova', x: h.x, y: h.y, z: h.z, r: 6, how: 'fire', by: h.id });
    this.row.push(() => this.around(h, 6, 60, h, { mask: 0, depth: DEEP - 1, k: 0.5 }, { push: 900, up: 260, burn: 7 }));
    return true;
  }

  /** Whatever goes on by itself. For every hero in every step, on both ends of a line. */
  keeps(h: Hero, dt: number): void {
    const g = h.boon;
    const { r } = this;
    const p = this.of(h);
    p.calm += dt;
    this.powers.keeps(h, dt, p.calm);
    p.dodge = Math.max(0, p.dodge - dt);
    if (p.drumLeft > 0 && (p.drumLeft -= dt) <= 0) p.drum = 0;
    if (h.m.roll > 0 && !p.rolling) {
      p.dodge = DODGE;
      if (g.shelter && r.auth) h.shield = Math.max(h.shield, h.max * g.shelter);
    }
    p.rolling = h.m.roll > 0;
    if (h.grounded) {
      if (p.top - h.y > DROP) Object.assign(p, { fell: p.top - h.y, fellAt: r.time });
      p.top = h.y;
    } else p.top = Math.max(p.top, h.y);
    if (!r.auth || h.down || h.gone) return;
    if (g.moss && p.calm > EVERY.moss && h.hp < h.max) h.hp = Math.min(h.max, h.hp + h.max * g.moss * dt);
    if (g.ward && p.calm > EVERY.ward) h.shield = Math.max(h.shield, h.max * g.ward);
    if (!g.owl || (p.owl -= dt) > 0) return;
    const to = r.nearest(h, 16, (f) => f.act !== 'sleep' && f.kind !== 'dummy' && sees(r.place, h.x, h.y + 1.6, h.z, f.x, f.y + f.h * 0.6, f.z));
    if (!to) return void (p.owl = 0.2);
    p.owl = EVERY.owl;
    const at = { x: h.x, y: h.y + 2.3, z: h.z };
    const [dx, dy, dz] = [to.x - at.x, to.y + to.h * 0.6 - at.y, to.z - at.z];
    const d = Math.hypot(dx, dy, dz) || 1;
    this.fired.owl = (this.fired.owl ?? 0) + 1;
    this.shoot({ mask: BIT.owl, depth: 1, k: 0.4 }, { by: h.id, look: 'bolt', ...at, vx: (dx / d) * 30, vy: (dy / d) * 30, vz: (dz / d) * 30, r: 0.18, dmg: g.owl, push: 90, up: 0, pierce: 0, blast: 0, fall: 0, life: 0.9, brew: null, home: -2, heavy: false, bounce: 0, ail: null, det: false });
  }
  /** What the dead have found does for them. */
  mends(f: Foe, dt: number): void {
    if (this.foe.moss && f.still > 3 && f.hp < f.max) f.hp = Math.min(f.max, f.hp + f.max * this.foe.moss * dt);
  }
}
