import { describe, expect, it } from 'vitest';
import { hardOf, Scaler, type Move } from './scaler';
import { TIERS, type Tier } from './tiers';

/**
 * A pretend graphics chip: `cost` is what one full-size frame of a tier takes in milliseconds. The screen shows nothing
 * faster than its own beat, exactly like the real one, so headroom can only be found by trying.
 */
class Machine {
  readonly scaler = new Scaler();
  readonly moves: { at: number; move: Move; tier: Tier; scale: number }[] = [];
  now = 0;

  constructor(
    public cost: Record<Tier, number>,
    public tier: Tier,
    readonly o: { beat?: number; budget?: number; top?: Tier; tiers?: boolean } = {},
  ) {}

  run(seconds: number, extra = 0): this {
    const { beat = 1000 / 60, budget = 1000 / 60, top = 'ultra', tiers = true } = this.o;
    const end = this.now + seconds * 1000;
    while (this.now < end) {
      const work = this.cost[this.tier] * (0.35 + 0.65 * this.scaler.scale ** 2) + extra;
      const ms = Math.max(beat, work);
      this.now += ms;
      const i = TIERS.indexOf(this.tier);
      const move = this.scaler.sample(ms, { budget, down: tiers && i > 1, up: tiers && i < TIERS.indexOf(top), hard: hardOf(this.tier) });
      if (!move) continue;
      if (move === 'down') this.tier = TIERS[i - 1]!;
      if (move === 'up') this.tier = TIERS[i + 1]!;
      this.moves.push({ at: this.now / 1000, move, tier: this.tier, scale: this.scaler.scale });
    }
    return this;
  }
}

const strong = { lite: 1, low: 2, balanced: 3, high: 5, ultra: 8 };
const modest = { lite: 4, low: 8, balanced: 13, high: 27, ultra: 48 };
const weak = { lite: 20, low: 34, balanced: 60, high: 110, ultra: 190 };

describe('dynamic scaling', () => {
  it('leaves a strong computer alone', () => {
    expect(new Machine(strong, 'ultra').run(300).moves).toEqual([]);
  });

  it('lowers the resolution first and the tier only when that is not enough', () => {
    const m = new Machine(modest, 'ultra').run(60);
    expect(m.moves[0]).toMatchObject({ move: 'scale', tier: 'ultra' });
    const drop = m.moves.findIndex((x) => x.move === 'down');
    expect(drop).toBeGreaterThan(1);
    expect(m.moves[drop - 1]!.scale).toBeCloseTo(0.65);
    expect(TIERS.indexOf(m.tier)).toBeLessThan(TIERS.indexOf('ultra'));
  });

  it('never leaves the range of the render scale', () => {
    const m = new Machine(weak, 'ultra').run(200);
    for (const x of m.moves) {
      expect(x.scale).toBeGreaterThanOrEqual(0.65 - 1e-9);
      expect(x.scale).toBeLessThanOrEqual(1);
    }
  });

  it('shrugs off a short spike', () => {
    const m = new Machine(strong, 'high', { top: 'high' }).run(20).run(0.6, 60).run(20);
    expect(m.moves).toEqual([]);
  });

  it('climbs while there is headroom, one level at a time', () => {
    const m = new Machine(strong, 'balanced').run(120);
    expect(m.tier).toBe('ultra');
    expect(m.moves.map((x) => x.move)).toEqual(['up', 'up']);
  });

  it('gets the full resolution back once the load is gone', () => {
    const m = new Machine(strong, 'ultra').run(10).run(12, 16);
    expect(m.scaler.scale).toBeLessThan(1);
    m.run(240);
    expect(m.scaler.scale).toBe(1);
  });

  it('does not swing to and fro at the edge of what a machine can do', () => {
    // Fine on Balanced, too slow on High: it may try once, and then it has to stay put.
    const m = new Machine(modest, 'balanced').run(600);
    const ups = m.moves.filter((x) => x.move === 'up').length;
    expect(ups).toBeLessThanOrEqual(1);
    expect(m.moves.filter((x) => x.at > 300).length).toBeLessThanOrEqual(3);
    const gaps = m.moves.slice(1).map((x, i) => x.at - m.moves[i]!.at);
    expect(Math.min(...gaps)).toBeGreaterThan(2);
  });

  it('does not mistake a 30 FPS limit for a slow device', () => {
    const m = new Machine(strong, 'lite', { beat: 1000 / 30, budget: 1000 / 30, tiers: false }).run(120);
    expect(m.moves).toEqual([]);
  });

  it('does not strip the picture because a phone in power saving holds every frame back', () => {
    const m = new Machine(strong, 'balanced', { beat: 1000 / 30, top: 'balanced' }).run(300);
    expect(m.tier).toBe('balanced');
    expect(m.scaler.scale).toBe(1);
    expect(m.moves.length).toBeLessThan(8);
  });

  it('only touches the resolution when the player has chosen the preset', () => {
    const m = new Machine(modest, 'ultra', { tiers: false }).run(120);
    expect(m.tier).toBe('ultra');
    expect(m.scaler.scale).toBeCloseTo(0.65);
  });

  it('says so once when there is nothing left to give up', () => {
    const m = new Machine({ ...weak, low: 90 }, 'low', { tiers: true }).run(120);
    expect(m.moves.filter((x) => x.move === 'floor').length).toBe(1);
  });

  it('forgets a pause instead of counting it as one slow frame', () => {
    const s = new Scaler();
    for (let i = 0; i < 40; i++) expect(s.sample(5000, { budget: 16.7, down: true, up: true })).toBeNull();
  });
});
