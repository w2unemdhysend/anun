import { describe, expect, it } from 'vitest';
import { FOES, NIGHT, type ClassId, type Deed, type Input } from '../types';
import { needOf } from './data';
import { pilot, wish } from './pilot';
import { Replica, Sender } from './wire';
import { World } from './world';

const STILL: Input = { x: 0, z: 0, aim: null, act: false };
const json = (v: unknown): unknown => JSON.parse(JSON.stringify(v));
const vault = (classes: ClassId[], waves = false, seed = 9): World => new World({ seed, heroes: classes.map((cls, id) => ({ id, cls, name: `n${id}` })), limits: { foes: 420, souls: 260 }, waves });

/** A small random line of its own, so that the rules stay as they are. */
const dice = (seed: number): (() => number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

interface Line {
  /** Seconds between two packets, and how long one is on the way. */
  gap?: number;
  delay?: number;
  jitter?: number;
  loss?: number;
  double?: number;
}
/** A host, a guest in seat 1 and the line between them, in steps of one frame. */
class Pair {
  readonly sender: Sender;
  readonly guest = new Replica(1);
  readonly deeds: Deed[] = [];
  bytes = 0;
  packets = 0;
  largest = 0;
  sures = 0;
  now = 0;
  private next = 0;
  private road: { at: number; go: () => void }[] = [];
  private sureAt = 0;
  private readonly random = dice(77);
  constructor(readonly world: World, private readonly line: Line = {}) {
    this.sender = new Sender(world);
    this.guest.sure(json(this.sender.whole()));
  }

  frame(inputs: Partial<Record<number, Input>> = {}, dt = 1 / 60): void {
    const { gap = 0.05, delay = 0.04, jitter = 0.02, loss = 0, double = 0 } = this.line;
    this.now += dt;
    const { guest, world } = this;
    const here = guest.here();
    world.place(1, here.x, here.z, here.face, here.moving);
    world.step(dt, { ...inputs, 1: { ...(inputs[1] ?? STILL), x: 0, z: 0 } });
    world.deeds();
    const sure = this.sender.sure();
    if (sure !== null) {
      const data = json(sure);
      this.sures += JSON.stringify(sure).length;
      // It keeps its order.
      this.sureAt = Math.max(this.sureAt, this.now + delay + this.random() * jitter);
      this.road.push({ at: this.sureAt, go: () => guest.sure(data) });
    }
    if (this.now >= this.next) {
      this.next = this.now + gap - 1e-6;
      for (const b of this.sender.quick()) {
        this.bytes += b.byteLength;
        this.packets++;
        this.largest = Math.max(this.largest, b.byteLength);
        for (let i = 0; i < (this.random() < double ? 2 : 1); i++) if (this.random() >= loss) this.road.push({ at: this.now + delay + this.random() * jitter, go: () => guest.quick(b.slice(0)) });
      }
    }
    const due = this.road.filter((r) => r.at <= this.now);
    this.road = this.road.filter((r) => r.at > this.now);
    for (const r of due) r.go();
    guest.step(dt, inputs[1] ?? STILL);
    this.deeds.push(...guest.deeds());
  }
  run(seconds: number, inputs: Partial<Record<number, Input>> = {}): this {
    for (let i = 0; i < Math.round(seconds * 60); i++) this.frame(inputs);
    return this;
  }
}

/** Many of the dead around two heroes who cannot die. */
const crowd = (count: number, classes: ClassId[] = ['warrior', 'ranger']): World => {
  const w = vault(classes);
  for (let i = 0; i < count; i++) w.add(FOES[i % 4]!, Math.cos(i * 2.4) * (4 + (i % 25)), Math.sin(i * 2.4) * (4 + (i % 25))).hp = 1e7;
  for (const h of w.heroes) h.maxHp = h.hp = 1e4;
  return w;
};

describe('the line', () => {
  it('shows a guest the heroes with their names, gifts and health', () => {
    const w = vault(['warrior', 'ranger']);
    w.grant(w.heroes[0]!, 'might');
    const p = new Pair(w).run(1, { 0: { ...STILL, x: 1 } });
    const [host, guest] = [w.heroes[0]!, p.guest.heroes[0]!];
    expect(guest).toMatchObject({ id: 0, cls: 'warrior', name: 'n0', gifts: { might: 1 }, moving: true, down: false, gone: false });
    expect(guest.hp).toBeCloseTo(host.hp, 0);
    expect(guest.maxHp).toBe(host.maxHp);
    // A little behind, and that is all.
    expect(host.x - guest.x).toBeGreaterThan(0.2);
    expect(host.x - guest.x).toBeLessThan(1.3);
    expect(p.guest.time).toBeGreaterThan(w.time - 0.3);
    expect(p.guest.time).toBeLessThan(w.time);
    expect(p.guest.fire).toBeCloseTo(w.fire, 2);
    expect(p.guest.need).toBe(w.need);
  });

  it('keeps packets small and the crowd near the truth, smoothly, also when packets are lost', () => {
    for (const line of [{}, { loss: 0.2, jitter: 0.08, double: 0.1 }, { gap: 0.16, delay: 0.12, jitter: 0.06, loss: 0.05 }] as Line[]) {
      const w = crowd(300);
      const p = new Pair(w, line);
      const past: Map<number, [number, number]>[] = [];
      let [worst, off, counted, jump] = [0, 0, 0, 0];
      const before = new Map<number, [number, number]>();
      for (let i = 0; i < 600; i++) {
        p.frame({ 0: { ...STILL, x: Math.cos(i / 60), z: Math.sin(i / 60) }, 1: { ...STILL, x: -Math.cos(i / 80), z: -Math.sin(i / 80) } });
        past.push(new Map(w.foes.map((f) => [f.id, [f.x, f.z]])));
        if (i < 120) continue;
        // What the guest sees now was true a moment ago.
        const then = past[Math.max(0, i - Math.round((w.time - p.guest.time) * 60))]!;
        for (const f of p.guest.foes) {
          const was = before.get(f.id);
          if (was) jump = Math.max(jump, Math.hypot(f.x - was[0], f.z - was[1]));
          before.set(f.id, [f.x, f.z]);
          const real = then.get(f.id);
          if (!real || !w.heroes.some((h) => Math.hypot(h.x - real[0], h.z - real[1]) < 9)) continue;
          const far = Math.hypot(f.x - real[0], f.z - real[1]);
          worst = Math.max(worst, far);
          off += far;
          counted++;
        }
      }
      console.log(`300 dead, ${JSON.stringify(line)}: ${(p.bytes / 10 / 1024).toFixed(1)} KB/s in ${(p.packets / 10).toFixed(1)} quick packets, ${p.largest} bytes at most, ${(p.sures / 10 / 1024).toFixed(2)} KB/s sure, off by ${(off / counted).toFixed(2)} m, at worst ${worst.toFixed(2)} m, largest step ${jump.toFixed(2)} m`);
      expect(p.largest).toBeLessThanOrEqual(1100);
      expect(p.guest.foes.length).toBe(300);
      expect(off / counted).toBeLessThan(0.35);
      expect(jump).toBeLessThan(1);
    }
  });

  it('tells of deaths once, and nobody stays behind', () => {
    const w = vault(['warrior', 'ranger'], true, 4);
    const p = new Pair(w, { loss: 0.15, double: 0.3, jitter: 0.06 });
    for (let i = 0; i < 60 * 90; i++) {
      if (w.choice) for (const h of w.heroes) w.take(h.id, 0);
      p.frame({ 0: pilot(w, 0), 1: pilot(p.guest, 1) });
      for (const h of w.heroes) h.hp = h.maxHp;
    }
    const kills = p.deeds.filter((d) => d.type === 'kill').length;
    expect(w.kills).toBeGreaterThan(40);
    // The very last ones may still be on the way.
    expect(kills).toBeGreaterThan(w.kills * 0.93);
    expect(kills).toBeLessThanOrEqual(w.kills);
    const alive = new Set(w.foes.map((f) => f.id));
    expect(p.guest.foes.filter((f) => !alive.has(f.id)).length).toBeLessThan(6);
    expect(p.deeds.filter((d) => d.type === 'soul').length).toBeGreaterThan(10);
    expect(Math.abs(p.guest.souls.length - w.souls.length)).toBeLessThan(6);
    expect(p.guest.level).toBe(w.level);
  });

  it('may lose numbers and sounds, but never doubles them', () => {
    const w = crowd(20);
    for (const f of w.foes) f.stun = 99;
    const real = { hit: 0, swing: 0 };
    const tell = w.tell.bind(w);
    w.tell = (d) => {
      if (d.type === 'swing') real.swing++;
      if (d.type === 'hit') real.hit += d.amount;
      tell(d);
    };
    const p = new Pair(w, { double: 1, jitter: 0.1 }).run(6);
    const swings = p.deeds.filter((d) => d.type === 'swing').length;
    const hits = p.deeds.reduce((sum, d) => sum + (d.type === 'hit' ? d.amount : 0), 0);
    expect(swings).toBeGreaterThan(real.swing * 0.8);
    expect(swings).toBeLessThanOrEqual(real.swing);
    expect(hits).toBeGreaterThan(real.hit * 0.8);
    expect(hits).toBeLessThanOrEqual(real.hit);
  });

  it('shows shots and zones for as long as they last', () => {
    const w = vault(['ranger', 'warlock']);
    w.heroes[0]!.x = -4;
    w.add('knight', -8, 3, { elite: true }).hp = 1e6;
    w.add('archer', -11, 4).hp = 1e6;
    const p = new Pair(w);
    const seen = new Set<string>();
    for (let i = 0; i < 60 * 14; i++) {
      p.frame({ 0: { ...STILL, act: true }, 1: { ...STILL, act: true } });
      w.heroes.forEach((h) => (h.hp = h.maxHp));
      for (const s of p.guest.shots) seen.add(s.kind);
      for (const zone of p.guest.zones) {
        seen.add(zone.kind);
        expect(zone.age).toBeLessThanOrEqual(zone.life);
        expect(zone.r).toBeGreaterThan(0);
      }
      expect(p.guest.shots.length).toBeLessThanOrEqual(w.shots.length + 45);
    }
    for (const kind of ['arrow', 'bolt', 'bone', 'rain', 'ring', 'warn', 'burst']) expect(seen, kind).toContain(kind);
  });
});

describe('a guest', () => {
  it('moves at once and stays where he went', () => {
    const w = vault(['warrior', 'ranger']);
    const p = new Pair(w);
    p.run(0.3);
    const x = p.guest.heroes[1]!.x;
    p.frame({ 1: { ...STILL, x: 1 } });
    expect(p.guest.heroes[1]!.x).toBeGreaterThan(x);
    p.run(1, { 1: { ...STILL, x: 1 } });
    expect(p.guest.heroes[1]!.moving).toBe(true);
    const far = p.guest.heroes[1]!.x - x;
    expect(far).toBeCloseTo((61 / 60) * w.heroes[1]!.stats.speed, 1);
    p.run(0.3);
    expect(w.heroes[1]!.x).toBeCloseTo(p.guest.here().x, 1);
    expect(p.guest.here().moving).toBe(false);
    expect(w.heroes[1]!.back).toBe(0);
  });

  it('gives in when the host sets him back', () => {
    const w = vault(['warrior', 'ranger']);
    const p = new Pair(w).run(0.3);
    const own = p.guest.heroes[1]!;
    own.x += 15;
    p.run(1.5);
    expect(Math.hypot(own.x - w.heroes[1]!.x, own.z - w.heroes[1]!.z)).toBeLessThan(1);
    expect(w.heroes[1]!.x).toBeLessThan(13);
  });

  it('chooses with the others while the dead wait', () => {
    const w = crowd(30);
    w.heroes.forEach((h) => (h.hp = h.maxHp));
    const p = new Pair(w).run(0.5);
    w.gain(needOf(w.level) - w.xp, 0);
    p.run(0.4);
    expect(p.guest.phase).toBe('choose');
    expect(p.guest.level).toBe(w.level);
    expect(p.guest.choice).toMatchObject({ why: 'level', offers: json(w.choice!.offers) as object, taken: {} });
    expect(p.guest.choice!.left).toBeGreaterThan(8.5);
    const at = p.guest.foes.map((f) => f.x);
    p.run(1);
    p.guest.foes.forEach((f, i) => expect(Math.abs(f.x - at[i]!)).toBeLessThan(0.3));
    const index = wish(p.guest, 1);
    w.take(1, index);
    p.run(0.3);
    expect(p.guest.choice!.taken).toEqual({ 1: index });
    w.take(0, 0);
    p.run(0.3);
    expect(p.guest.phase).toBe('play');
    expect(p.guest.choice).toBeNull();
    expect(Object.keys(p.guest.heroes[1]!.gifts)).toEqual(Object.keys(w.heroes[1]!.gifts));
    expect(p.deeds.filter((d) => d.type === 'level')).toHaveLength(1);
    expect(p.deeds.filter((d) => d.type === 'take')).toHaveLength(2);
  });

  it('hears of braziers, champions, falls and the end', () => {
    const w = vault(['warrior', 'ranger']);
    const p = new Pair(w).run(0.2);
    w.braziers[2]!.lit = 0.999;
    [w.heroes[0]!.x, w.heroes[0]!.z] = [w.braziers[2]!.x - 1.5, w.braziers[2]!.z];
    p.run(0.5);
    w.take(0, 0);
    w.take(1, 0);
    p.run(0.3);
    expect(p.guest.braziers[2]!.lit).toBe(1);
    expect(p.deeds.some((d) => d.type === 'brazier' && d.lit && d.index === 2)).toBe(true);
    w.time = NIGHT - 0.1;
    p.run(3);
    const morok = p.guest.foes.find((f) => f.kind === 'morok')!;
    expect(morok.maxHp).toBe(w.foes.find((f) => f.kind === 'morok')!.maxHp);
    expect(p.deeds.some((d) => d.type === 'morok' && d.stage === 1)).toBe(true);
    for (const h of w.heroes) [h.safe, h.hp] = [0, 1];
    for (const h of w.heroes) w.wound(h, 1e5);
    p.run(0.6);
    expect(p.guest.heroes.every((h) => h.down)).toBe(true);
    expect(p.guest.phase).toBe('over');
    expect(p.guest.outcome).toMatchObject({ won: false, level: w.level, kills: w.kills });
    expect(p.deeds.filter((d) => d.type === 'over')).toHaveLength(1);
  });

  it('who comes back sees everything again', () => {
    const w = crowd(200, ['warrior', 'ranger', 'cleric']);
    const p = new Pair(w).run(2);
    for (let i = 0; i < 40; i++) w.soul(20 + (i % 7), -10 + i / 3, 2);
    w.drop('heart', 25, 0);
    w.gone(2, true);
    p.run(1);
    const late = new Replica(2);
    w.gone(2, false);
    const whole = JSON.stringify(p.sender.whole());
    expect(whole.length).toBeLessThan(16000);
    late.sure(JSON.parse(whole));
    for (let i = 0; i < 90; i++) {
      w.step(1 / 60, {});
      const sure = p.sender.sure();
      if (sure !== null) late.sure(json(sure));
      if (i % 3 === 0) for (const b of p.sender.quick()) late.quick(b);
      late.step(1 / 60, STILL);
    }
    expect(late.foes).toHaveLength(200);
    expect(late.souls).toHaveLength(w.souls.length);
    expect(late.drops).toHaveLength(1);
    expect(late.heroes.map((h) => h.name)).toEqual(['n0', 'n1', 'n2']);
    expect(late.heroes[2]!.gone).toBe(false);
  });

  it('forgets the dead he has not heard of for a while', () => {
    const w = crowd(10);
    const p = new Pair(w).run(1);
    expect(p.guest.foes).toHaveLength(10);
    // The news of this death got lost for good.
    w.foes[0]!.alive = false;
    p.run(8);
    expect(p.guest.foes).toHaveLength(9);
  });

  it('sees what lies around, also when something had to make room', () => {
    const w = vault(['warrior', 'ranger']);
    const p = new Pair(w).run(0.2);
    for (let i = 0; i < 30; i++) w.drop('heart', i - 15, 20);
    p.run(0.6);
    expect(p.guest.drops.map((d) => d.id)).toEqual(w.drops.map((d) => d.id));
    expect(p.deeds.some((d) => d.type === 'drop')).toBe(false);
  });

  it('is not upset by broken packets', () => {
    const w = crowd(50);
    const p = new Pair(w).run(1);
    const random = dice(5);
    const [good] = p.sender.quick();
    for (let i = 0; i < 3000; i++) {
      const bytes = new Uint8Array(i % 2 ? good!.slice(0) : new ArrayBuffer(Math.floor(random() * 300)));
      for (let n = 0; n < 1 + i % 9; n++) if (bytes.length) bytes[Math.floor(random() * bytes.length)] = random() * 256;
      p.guest.quick(i % 5 ? bytes.buffer : bytes.buffer.slice(0, Math.floor(random() * bytes.length)));
      if (i % 50 === 0) p.guest.step(1 / 60, STILL);
    }
    const nonsense: unknown[] = [
      null, 1, 'x', [], {}, { t: 'x' }, { t: NaN }, { t: 1e300 }, { t: 1, s: 5, k: 'abc', z: [1, 2], e: [{ type: 'kill' }, null, 5, { type: 'take', hero: 9, gift: 'nope', level: 1e9 }] },
      { t: 2, s: Array.from({ length: 1e5 }, () => 1e308) }, { t: 2, n: { heroes: 'a', choice: { offers: { 0: [{ gift: 'x' }] } } } }, { t: 2, n: { heroes: [{ id: 77 }], lit: 7, outcome: [] } },
      { all: true }, { all: true, t: 3, n: null }, JSON.parse('{"t":2,"n":{"__proto__":{"x":1},"heroes":[{"id":1,"cls":"constructor","name":{},"gifts":{"__proto__":5,"might":-3}}]}}'),
    ];
    for (const data of nonsense) {
      expect(() => p.guest.sure(data)).not.toThrow();
      p.guest.step(1 / 60, STILL);
    }
    expect(() => p.guest.step(NaN, { x: NaN, z: Infinity, aim: NaN, act: true })).not.toThrow();
    // And after all of that the night goes on.
    p.guest.sure(json(p.sender.whole()));
    p.run(2, { 1: { ...STILL, z: 1 } });
    expect(p.guest.foes).toHaveLength(50);
    expect(Math.abs(p.guest.time - w.time)).toBeLessThan(0.4);
    for (const f of p.guest.foes) expect(Number.isFinite(f.x + f.z + f.hp + f.face)).toBe(true);
    for (const h of p.guest.heroes) expect(Number.isFinite(h.x + h.z + h.hp + h.face)).toBe(true);
  });

  it('is not thrown out of time by a single wrong clock', () => {
    const w = crowd(10);
    const p = new Pair(w).run(1);
    const bad = p.sender.quick()[0]!.slice(0);
    // The time stands right behind the number of the packet.
    new DataView(bad).setUint16(2, 60000);
    new DataView(bad).setFloat32(4, 5000);
    p.guest.quick(bad);
    p.run(1);
    expect(Math.abs(p.guest.time - w.time)).toBeLessThan(0.4);
  });
});
