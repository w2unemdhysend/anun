import { describe, expect, it } from 'vitest';
import { AFFIXES } from '../enemies/champions';
import { omen } from '../enemies/omens';
import { perils } from '../hud/perils';
import { Mirror } from '../link/mirror';
import { MOST, packNow, readNow } from '../link/pack';
import { readNews } from '../link/talk';
import { pageOf } from '../progression/codex';
import { forge, setOpen } from '../progression/forge';
import { deepOf, FOES, HEAVY, isBoss, KINDS, LETTER, letterOf } from '../realm/kinds';
import { stone } from '../maps/waystones';
import { Realm } from '../realm/realm';
import type { Foe, FoeAct, FoeKind, Hero, Input, News } from '../realm/types';
import { BiomeRegistry, keepersOf } from '../world/biomes/registry';
import type { Heat } from '../modes/intensity';
import { crowdOf, send } from '../modes/waves';
import { floorAt, openAt, pitAt } from '../world/ground';
import { BIOMES, PIT, type Pack } from '../world/plan';
import { en } from '../words/hall.en';
import { uk } from '../words/hall.uk';
import { DT, has, make, run } from './act';
import { hall } from './hall';

const ACTS: readonly FoeAct[] = ['walk', 'wind', 'hit', 'rest', 'dash', 'rise', 'dive', 'daze'];
/** What a guest reads of one of the dead. */
const sent = (r: Realm, f: Foe) => readNow(packNow(r, 1, 5, f))!.foes.find((q) => q.id === f.id)!;

describe('over the wire', () => {
  it('goes every kind with each of its blows', () => {
    const r = make();
    for (const kind of KINDS)
      for (const mode of FOES[kind].blows.keys()) {
        r.foes.length = 0;
        const f = Object.assign(r.spawn(kind, 24, 0, 20)!, { act: 'wind', mode, t: 0.2, long: 0.8 });
        expect(sent(r, f)).toMatchObject({ kind, mode, act: 'wind' });
      }
  });
  it('goes everything somebody of any kind can be', () => {
    const r = make();
    const f = r.spawn('ringer', 24, 0, 20)!;
    for (const act of ACTS) expect(sent(r, Object.assign(f, { act })).act).toBe(act);
    for (const affix of [null, ...AFFIXES]) expect(sent(r, Object.assign(f, { affix })).affix).toBe(affix);
    for (const on of ['elite', 'keeper'] as const) {
      expect(sent(r, Object.assign(f, { [on]: true }))[on]).toBe(true);
      expect(sent(r, Object.assign(f, { [on]: false }))[on]).toBe(false);
    }
    for (const on of ['broken', 'burning', 'stun', 'thrown', 'guard', 'veil', 'haste'] as const) {
      expect(sent(r, Object.assign(f, { [on]: 1 }))[on], on).toBe(true);
      expect(sent(r, Object.assign(f, { [on]: 0 }))[on], on).toBe(false);
    }
  });
  it('goes no farther than a packet may be long, and carries more than forty of them', () => {
    const r = make();
    r.foes.length = 0;
    for (let i = 0; i < 90; i++) r.spawn(KINDS[1 + (i % (KINDS.length - 1))]!, 14 + (i % 10) * 1.4, 0, 10 + Math.floor(i / 10) * 1.4);
    const bytes = packNow(r, 1, 5, { x: 20, y: 0, z: 16 });
    expect(bytes.byteLength).toBeLessThanOrEqual(MOST);
    expect(readNow(bytes)!.foes.length).toBeGreaterThan(55);
  });
  it('goes all that is new in what is told', () => {
    const r = make();
    const at = { x: 1, y: 0, z: 2 };
    const list: News[] = [{ e: 'block', id: 3, ...at, dx: 1, dz: 0, down: true }];
    for (const kind of KINDS) list.push({ e: 'die', id: 3, kind, ...at, yaw: 0, vx: 0, vy: 0, vz: 0, elite: false, by: -1 });
    for (const kind of ['web', 'root'] as const) r.zone(at, kind, 2, 3, 0, 0, -1);
    for (const look of ['web', 'venom', 'glass', 'spear', 'rock'] as const) r.shoot({ by: -1, look, ...at, vx: 1, vy: 0, vz: 0, r: 0.2, dmg: 1, push: 0, up: 0, pierce: 0, blast: 0, fall: 0, life: 1, brew: null, home: -1, heavy: false, bounce: 0, ail: null, det: false });
    list.push(...r.take());
    expect(list).toHaveLength(1 + KINDS.length + 2 + 5);
    for (const n of list) expect(readNews(JSON.parse(JSON.stringify(n))), JSON.stringify(n)).toMatchObject({ e: n.e });
  });
  it('shows somebody who is suddenly elsewhere at once there, and not on the way', () => {
    const [host, guest] = [make(), make('warrior', undefined, { auth: false })];
    for (const r of [host, guest]) r.foes.length = 0;
    const m = new Mirror(guest, 0);
    const f = Object.assign(host.spawn('glass', 20, 0, 24)!, { act: 'wind', mode: 1, t: 0.3, long: 0.4 });
    let n = 0;
    const tell = (): void => m.now(readNow(packNow(host, 1, ++n, f))!);
    for (let i = 0; i < 5; i++) {
      tell();
      for (let k = 0; k < 3; k++) m.step(1 / 60);
    }
    Object.assign(f, { act: 'hit', t: 0, long: 0.3, x: 24, z: 24 });
    tell();
    m.step(1 / 60);
    const o = guest.foes.find((q) => q.id === f.id)!;
    expect(o.x).toBeCloseTo(24, 1);
    expect(o.ox).toBeCloseTo(24, 1);
    expect(deepOf(o)).toBeGreaterThan(0.5);
  });
});

/** A wide empty hall with somebody in the middle who does not die, and some of the dead around them who are awake. */
function field(kinds: readonly FoeKind[], far = 9, more: { pits?: boolean; wide?: number } = {}): { r: Realm; h: Hero; all: Foe[] } {
  const place = hall(more.wide ?? 16, more.wide ?? 16);
  place.start = { x: place.w * 2, y: 0, z: place.d * 2 };
  if (more.pits) for (const [i, k] of [[6, 6], [11, 11], [6, 11], [11, 6], [9, 5]] as const) place.kind[k * place.w + i] = PIT;
  const r = make('warrior', place);
  const h = r.heroes[0]!;
  Object.assign(h, { hp: 1e6, max: 1e6 });
  const all = kinds.map((kind, i) => {
    const a = (i / kinds.length) * 6.28 + 0.3;
    const f = r.spawn(kind, h.x + Math.cos(a) * far, 0, h.z + Math.sin(a) * far)!;
    return Object.assign(f, { act: 'walk', hp: 1e6, max: 1e6 });
  });
  return { r, h, all };
}
/** Goes on step by step for so long. */
function watch(r: Realm, seconds: number, see: (t: number, news: News[]) => void, input?: (h: Hero, t: number) => Partial<Input>): void {
  for (let t = 0; t < seconds; t += DT) see(t, run(r, DT * 0.5, (h) => input?.(h, t) ?? {}));
}
const flat = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);
const blowOf = (f: Foe) => FOES[f.kind].blows[f.mode]!;

describe('every kind has a way of its own', () => {
  it('hounds circle, and no more than two of them leap at once', () => {
    const { r, h, all } = field(['hound', 'hound', 'hound', 'hound']);
    let [most, near, many, howled, bites] = [0, 0, 0, false, 0];
    watch(r, 25, (t, news) => {
      const on = all.filter((f) => f.act === 'wind' || f.act === 'hit').filter((f) => f.mode < 2).length;
      most = Math.max(most, on);
      if (t > 3) for (const f of all) if (f.act === 'walk') [near, many] = [near + flat(f, h), many + 1];
      howled ||= all.every((f) => f.haste > 0);
      bites += has(news, 'hurt').length;
    });
    expect(most).toBeLessThanOrEqual(2);
    expect(most).toBe(2);
    expect(near / many).toBeGreaterThan(3.6);
    expect(near / many).toBeLessThan(7);
    expect(howled).toBe(true);
    expect(bites).toBeGreaterThan(6);
  });
  it('a hound leaves embers, but not a wet one', () => {
    for (const wet of [0, 5]) {
      const { r, all } = field(['hound']);
      all[0]!.ail.wet = wet;
      r.harm(all[0]!, 1e9, r.heroes[0]!, {});
      expect(r.zones.some((z) => z.kind === 'fire')).toBe(!wet);
    }
  });
  it('bats fly over pits and heads, come down for a moment, and fall when they are stunned', () => {
    const { r, h, all } = field(['bat', 'bat', 'bat'], 9, { pits: true });
    let [low, high, hurt] = [0, 0, 0];
    watch(r, 40, (t, news) => {
      if (t > 2) for (const f of all) f.y > h.y + 2.4 ? high++ : low++;
      hurt += has(news, 'hurt').length;
    });
    expect(all.every((f) => f.hp > 0)).toBe(true);
    expect(high).toBeGreaterThan(low * 0.7);
    expect(low).toBeGreaterThan(300);
    expect(hurt).toBeGreaterThan(4);
    all[0]!.stun = 3;
    run(r, 1.2);
    expect(all[0]!.grounded || all[0]!.hp <= 0).toBe(true);
  });
  it('a spider first shoots its thread, and then leaps at whoever sticks in it', () => {
    const { r, h, all } = field(['spider']);
    const seen: string[] = [];
    let slow = 1;
    watch(r, 14, (_t, news) => {
      for (const n of news) if (n.e === 'wind') seen.push(blowOf(all[0]!).does);
      slow = Math.min(slow, r.mired(h));
    });
    expect(seen.slice(0, 2)).toEqual(['shoot', 'pounce']);
    expect(slow).toBeLessThan(0.6);
    expect(slow).toBeGreaterThan(0);
  });
  it('threads burn', () => {
    const { r, h } = field([]);
    r.zone(h, 'web', 2, 7, 0, 0, -1);
    expect(r.mired(h)).toBeLessThan(1);
    r.zone({ ...h, x: h.x + 1 }, 'fire', 1.5, 3, 1, 0, 0);
    run(r, 0.9);
    expect(r.zones.some((z) => z.kind === 'web')).toBe(false);
  });
  it('a puff swells and is gone, hurts the others with it, and bursts smaller when somebody else does it', () => {
    const { r, all } = field(['puff', 'bones']);
    Object.assign(all[1]!, { act: 'rest', long: 99, hp: 1000, max: 1000 });
    let [by, cloud] = [0, 0];
    watch(r, 14, () => {
      for (const z of r.zones) if (z.kind === 'spore') cloud = Math.max(cloud, z.r);
      if (all[0]!.act === 'wind') Object.assign(all[1]!, { x: all[0]!.x + 1.4, z: all[0]!.z });
      if (all[0]!.hp > 0) by++;
    });
    expect(all[0]!.hp).toBeLessThanOrEqual(0);
    expect(by * DT).toBeGreaterThan(2);
    expect(all[1]!.hp).toBeLessThan(1000);
    expect(cloud).toBeGreaterThan(2.8);
    const other = field(['puff']);
    other.r.harm(other.all[0]!, 1e9, other.h, {});
    expect(other.r.omens[0]).toMatchObject({ leaves: 'spore' });
    expect(other.r.omens[0]!.r).toBeLessThan(FOES.puff.blows[0]!.reach);
  });
  it('a wisp is somewhere else when one comes near, and leaves cold lights', () => {
    const { r, h, all } = field(['wisp'], 7);
    const f = all[0]!;
    let [jumps, was, cold] = [0, { x: f.x, z: f.z }, false];
    watch(
      r,
      14,
      () => {
        if (flat(f, was) > 2.5) jumps++;
        was = { x: f.x, z: f.z };
        cold ||= r.zones.some((z) => z.kind === 'cold' && z.r < 1);
      },
      () => ({ x: Math.sign(f.x - h.x), z: Math.sign(f.z - h.z) }),
    );
    expect(jumps).toBeGreaterThan(1);
    expect(cold).toBe(true);
  });
  it('lancers stand side by side, and their shields hold from the front only', () => {
    const { r, h, all } = field(['lancer', 'lancer', 'lancer', 'lancer'], 10);
    all.forEach((f, i) => Object.assign(f, { x: h.x + 10, z: h.z - 2 + i }));
    let row = 0;
    watch(r, 8, (t) => {
      if (t < 2.4 || t > 5) return;
      const [u, v] = [all.map((f) => f.x), all.map((f) => f.z)];
      if (Math.max(...v) - Math.min(...v) > 2.6 && Math.max(...u) - Math.min(...u) < 2.6) row++;
    });
    expect(row).toBeGreaterThan(60);
    const f = Object.assign(all[0]!, { act: 'walk', yaw: 0, guard: 1, stun: 0 });
    const hit = (dx: number, heavy = false): number => {
      const was = f.hp;
      r.harm(f, 100, h, { dx, dz: 0, heavy });
      return was - f.hp;
    };
    expect(hit(1)).toBeGreaterThan(75);
    expect(hit(-1)).toBeLessThan(40);
    expect(has(r.take(), 'block')).toHaveLength(1);
    hit(-1, true);
    hit(-1, true);
    expect(f.guard).toBeLessThan(0);
    expect(has(r.take(), 'block').at(-1)!.down).toBe(true);
    expect(hit(-1)).toBeGreaterThan(75);
  });
  it('a drowned one drags the hero to it with its anchor, and lightning finds its neighbours', () => {
    const { r, h, all } = field(['drowned', 'bones'], 8);
    const f = all[0]!;
    Object.assign(all[1]!, { act: 'rest', long: 99 });
    let [before, after] = [0, 99];
    watch(r, 9, () => {
      Object.assign(all[1]!, { x: f.x + 1.5, z: f.z });
      if (f.act === 'wind' && blowOf(f).does === 'anchor') before = flat(f, h);
      else if (before && f.act !== 'walk') after = Math.min(after, flat(f, h));
    });
    expect(before).toBeGreaterThan(5);
    expect(after).toBeLessThan(3.4);
    expect(all[1]!.ail.wet).toBeGreaterThan(0);
  });
  it('a censer stands behind the others, gives them shields and calls back one at a time', () => {
    const { r, h, all } = field(['censer', 'bones', 'bones'], 9);
    let [most, veiled, behind, looks] = [0, 0, 0, 0];
    r.graves.push({ x: h.x + 3, y: 0, z: h.z + 3 }, { x: h.x + 4, y: 0, z: h.z }, { x: h.x - 4, y: 0, z: h.z });
    watch(r, 16, (t) => {
      most = Math.max(most, r.foes.filter((f) => f.raised >= 0 && f.hp > 0).length);
      veiled = Math.max(veiled, all.filter((f) => f.veil > 0).length);
      if (t > 5) [behind, looks] = [behind + (flat(all[0]!, h) > flat(all[1]!, h) ? 1 : 0), looks + 1];
    });
    expect(most).toBe(1);
    expect(veiled).toBe(2);
    expect(behind / looks).toBeGreaterThan(0.8);
    const was = r.souls + r.xp;
    const again = r.foes.find((f) => f.raised >= 0)!;
    r.harm(again, 1e9, h, {});
    expect(r.souls + r.xp).toBe(was);
    all[1]!.veil = 50;
    all[1]!.veiler = all[0]!.id;
    r.harm(all[0]!, 1e9, h, {});
    expect(all[1]!.veil).toBe(0);
  });
  it('a veil goes before the health does', () => {
    const { r, h, all } = field(['bones']);
    all[0]!.veil = 1e5;
    r.harm(all[0]!, 100, h, {});
    expect(all[0]!.hp).toBe(1e6);
    expect(all[0]!.veil).toBeLessThan(1e5);
  });
  it('roots run along the ground and hold whoever stands at their end, but not whoever rolls', () => {
    const { r, h, all } = field(['thorn'], 9);
    let [held, line] = [0, false];
    watch(r, 7, () => {
      if (r.mired(h) === 0) held++;
      line ||= r.omens.some((o) => o.shape === 'line');
    });
    expect(line).toBe(true);
    expect(held * DT).toBeGreaterThan(0.3);
    expect(held * DT).toBeLessThan(1.4);
    void all;
    // Out of it with a roll.
    r.foes.length = 0;
    r.zones.length = 0;
    run(r, 0.5);
    r.zone(h, 'root', 1.05, 5, 0, 0, -1);
    const x = h.x;
    run(r, 0.4, () => ({ x: 1 }));
    expect(h.x - x).toBeLessThan(0.2);
    run(r, DT, () => ({ x: 1, roll: true }));
    run(r, 0.4, () => ({ x: 1 }));
    expect(h.x - x).toBeGreaterThan(2);
  });
  it('glass shows where it will be, is there, and throws; a heavy blow makes splinters of it, but not a cold one', () => {
    const { r, h, all } = field(['glass'], 9);
    const f = all[0]!;
    let [jumps, was, fans, marked] = [0, { x: f.x, z: f.z }, 0, 0];
    watch(r, 12, (_t, news) => {
      if (flat(f, was) > 1.5) jumps++;
      was = { x: f.x, z: f.z };
      fans += has(news, 'shot').length;
      marked += has(news, 'omen').filter((o) => o.o.shape === 'spot').length;
    });
    expect(jumps).toBeGreaterThan(1);
    expect(marked).toBeGreaterThanOrEqual(jumps);
    expect(fans).toBeGreaterThanOrEqual(10);
    for (const cold of [0, 3]) {
      const o = field(['glass'], 5);
      o.all[0]!.ail.chilled = cold;
      o.r.harm(o.all[0]!, 1e9, o.h, { heavy: true });
      expect(o.r.shots.filter((s) => s.look === 'glass')).toHaveLength(cold ? 0 : 2);
    }
    void h;
  });
  it('a scarab rolls off the walls, ends on its back, and is soft there', () => {
    const { r, h, all } = field(['scarab'], 6, { wide: 5 });
    const f = all[0]!;
    // Not straight across: from the side it comes off a wall.
    f.z += 1.4;
    let [dazed, turns, yaw] = [0, 0, f.yaw];
    watch(r, 40, () => {
      if (f.act === 'daze') dazed++;
      if (f.act === 'dash' && f.t > 0.05 && Math.abs(Math.sin(f.yaw - yaw)) > 0.2) turns++;
      yaw = f.yaw;
    });
    expect(dazed * DT).toBeGreaterThan(1.5);
    expect(turns).toBeGreaterThan(0);
    const hit = (act: FoeAct): number => {
      Object.assign(f, { act, yaw: 0, long: 9, t: 0 });
      const was = f.hp;
      r.harm(f, 100, h, { dx: -1, dz: 0 });
      return was - f.hp;
    };
    expect(hit('daze')).toBeGreaterThan(130);
    expect(hit('walk')).toBeLessThan(60);
    expect(hit('dash')).toBeLessThan(35);
  });
  it('a dancer strikes three times in a row, and rests', () => {
    const { r, all } = field(['dancer'], 3);
    const list: number[] = [];
    let rest = 0;
    watch(r, 6, (_t, news) => {
      if (has(news, 'wind').length && all[0]!.mode < 3) list.push(all[0]!.mode);
      if (all[0]!.act === 'rest' && all[0]!.mode === 1) rest++;
    });
    expect(list.join('')).toContain('001');
    expect(rest * DT).toBeGreaterThan(1.3);
  });
  it('a dancer steps aside now and then when somebody strikes at it from the front', () => {
    const { r, h, all } = field(['dancer'], 2.4);
    const f = all[0]!;
    let steps = 0;
    watch(
      r,
      30,
      (_t, news) => {
        if (has(news, 'wind').length && f.mode === 3) steps++;
      },
      () => ({ primary: true, aim: { x: f.x, y: 1, z: f.z } }),
    );
    void h;
    expect(steps).toBeGreaterThan(2);
    expect(steps).toBeLessThan(16);
  });
  it('an ogre throws rocks that come down where the ring is, and not on the way', () => {
    const { r, all } = field(['ogre'], 14);
    let [rock, ring, hurt] = [false, 0, 0];
    watch(r, 4.5, (_t, news) => {
      rock ||= has(news, 'shot').some((n) => n.s.look === 'rock');
      for (const n of has(news, 'omen')) if (n.o.shape === 'disc') ring = n.o.long;
      hurt += has(news, 'hurt').length;
    });
    expect(rock).toBe(true);
    expect(ring).toBeGreaterThan(0.6);
    expect(hurt).toBe(1);
    void all;
  });
  it('a stag never stands still, throws on the run, and a wall stuns it', () => {
    const { r, h, all } = field(['stag'], 11, { wide: 20 });
    const f = all[0]!;
    let [stood, walked, spear, fast] = [0, 0, false, 0];
    watch(r, 25, (_t, news) => {
      if (f.act === 'walk') Math.hypot(f.vx, f.vz) < 1.5 ? stood++ : walked++;
      if (has(news, 'shot').some((n) => n.s.look === 'spear')) [spear, fast] = [true, Math.max(fast, Math.hypot(f.vx, f.vz))];
    });
    expect(stood).toBeLessThan(walked * 0.15);
    expect(spear).toBe(true);
    expect(fast).toBeGreaterThan(3);
    const o = field(['stag'], 9, { wide: 6 });
    let dazed = 0;
    // With a wall close behind: that is where one wants to stand.
    watch(o.r, 30, () => {
      Object.assign(o.h, { x: 7, z: 14, vx: 0, vz: 0 });
      dazed += o.all[0]!.act === 'daze' ? 1 : 0;
    });
    expect(dazed * DT).toBeGreaterThan(2);
    void h;
  });
  it('a serpent cannot be hit under the ground, and shows where it comes up', () => {
    const { r, h, all } = field(['serpent'], 13);
    const f = all[0]!;
    let [under, gone, ring] = [0, 0, false];
    const { hp } = f;
    watch(r, 12, () => {
      gone = Math.max(gone, deepOf(f));
      if (f.act !== 'dive') return;
      under++;
      r.harm(f, 100, h, {});
      expect(r.near(f.x, f.z, 3)).not.toContain(f);
      ring ||= r.omens.some((o) => o.by === f.id && o.shape === 'disc');
    });
    expect(gone).toBe(1);
    expect(under * DT).toBeGreaterThan(0.9);
    expect(ring).toBe(true);
    expect(f.hp).toBe(hp);
  });
  it('the rings of a ringer can be jumped one by one, and whoever hears it is faster', () => {
    for (const jumps of [false, true]) {
      const { r, h, all } = field(['ringer', 'bones', 'bones'], 6);
      const f = all[0]!;
      for (const o of all.slice(1)) Object.assign(o, { x: f.x + 2, z: f.z + 2, act: 'rest', long: 99 });
      Object.assign(f, { act: 'wind', mode: 1, t: 0, long: 1.3, q: 99, target: 0 });
      let [hurt, haste] = [0, 0];
      watch(
        r,
        8,
        (_t, news) => void ((hurt += has(news, 'hurt').length), (haste = Math.max(haste, all[1]!.haste))),
        () => ({ jump: jumps && r.omens.some((o) => o.shape === 'wave' && o.t > o.long && flat(o, h) - (o.t - o.long) * o.fast > 0 && flat(o, h) - (o.t - o.long) * o.fast < 2.6) }),
      );
      expect(hurt).toBe(jumps ? 0 : 3);
      expect(haste).toBeGreaterThan(0);
    }
  });
  it('a ringer turns so slowly that one gets behind it, and there it is weak', () => {
    const { r, h, all } = field(['ringer'], 5);
    const f = all[0]!;
    let back = 0;
    watch(
      r,
      16,
      (t) => {
        const off = Math.atan2(h.z - f.z, h.x - f.x) - f.yaw;
        if (t > 4 && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > 1.9) back++;
      },
      () => {
        const [x, z] = [f.x - h.x, f.z - h.z];
        const d = Math.hypot(x, z);
        const k = (d - 3) * 0.6;
        return { x: -z / d + (x / d) * k, z: x / d + (z / d) * k };
      },
    );
    expect(back * DT).toBeGreaterThan(3);
    const hit = (dx: number): number => {
      Object.assign(f, { act: 'rest', yaw: 0, long: 9, t: 0 });
      const was = f.hp;
      r.harm(f, 100, h, { dx, dz: 0 });
      return was - f.hp;
    };
    expect(hit(1)).toBeGreaterThan(hit(-1) * 1.25);
  });
});

/** What a pack is worth: health times harm. */
const cost = (pack: string): number => [...pack].reduce((n, l) => n + FOES[LETTER[l]!].hp * FOES[LETTER[l]!].dmg, 0);
/** The dearest pack of each length there was before the new ones came. */
const WAS: Readonly<Record<number, number>> = { 3: 12576, 4: 12912, 5: 6528, 6: 1248 };
const kindsOf = (id: (typeof BIOMES)[number]): Set<string> => new Set([...BiomeRegistry[id].crowd.join('')].map((l) => LETTER[l]!));

describe('where they live', () => {
  it('every land has seven to nine kinds of its own, and no two lands have the same', () => {
    const all = BIOMES.map((id) => {
      const kinds = new Set([...kindsOf(id), ...keepersOf(id)]);
      expect(kinds.size, id).toBeGreaterThanOrEqual(7);
      expect(kinds.size, id).toBeLessThanOrEqual(9);
      return [...kinds].sort().join();
    });
    expect(new Set(all).size).toBe(BIOMES.length);
  });
  it('everybody lives somewhere', () => {
    const all = new Set<string>(BIOMES.flatMap((id) => [...kindsOf(id), ...keepersOf(id), BiomeRegistry[id].boss]));
    expect(KINDS.filter((k) => k !== 'dummy' && !all.has(k))).toEqual([]);
    for (const k of KINDS) if (k !== 'dummy' && !isBoss(k)) expect(LETTER[letterOf(k)]).toBe(k);
  });
  it('the first packs of a land are the simple ones, and no pack is dearer than those there were', () => {
    const hard = new Set(['glass', 'censer', 'drowned', 'ogre', 'stag', 'serpent', 'ringer', 'sentinel', 'knight']);
    for (const id of BIOMES) {
      const { crowd } = BiomeRegistry[id];
      for (const pack of crowd) expect(cost(pack), `${id} ${pack}`).toBeLessThanOrEqual(WAS[pack.length]! * 1.02);
      const early = crowd.slice(0, 5).join('');
      expect([...early].filter((l) => hard.has(LETTER[l]!)).length / early.length, id).toBeLessThan(0.12);
      for (const l of early) expect(l !== 'e' || crowd.join('').includes('b')).toBe(true);
      if (crowd.join('').includes('e')) expect(crowd.join('')).toContain('b');
    }
  });
  it('the middle of the way is kept by one of the big ones of the land, and both ends of a line agree about it', () => {
    const seen = new Set<string>();
    for (const id of BIOMES)
      for (const seed of [3, 4]) {
        const o = { stone: { ...stone(seed, 3), biome: id }, heroes: [{ id: 0, cls: 'warrior' as const, name: 'A', local: true }], seed: 1, mode: 'depths' as const };
        const [host, guest] = [new Realm(o), new Realm({ ...o, auth: false })];
        expect(guest.foes.map((f) => f.kind)).toEqual(host.foes.map((f) => f.kind));
        const f = host.foes.find((q) => q.keeper);
        if (!f) continue;
        expect(keepersOf(id)).toContain(f.kind);
        expect(HEAVY.has(f.kind)).toBe(true);
        seen.add(f.kind);
      }
    expect(seen.size).toBeGreaterThan(4);
  });
});

describe('nobody is in the way of themselves', () => {
  // A minute in every land with everybody who lives there, awake around a hero who stands somewhere on the way.
  for (const id of BIOMES)
    it(`${id}: no pits, no walls, and everybody comes near`, () => {
      const r = new Realm({ stone: { ...stone(21, 6), biome: id, affixes: [] }, heroes: [{ id: 0, cls: 'warrior', name: 'A', local: true }], seed: 5, mode: 'depths' });
      r.foes.length = 0;
      r.place.spikes.length = 0;
      const h = r.heroes[0]!;
      const rooms = r.place.rooms.filter((q) => q.kind === 'hall' || q.kind === 'ritual');
      const kinds = [...new Set([...kindsOf(id), ...keepersOf(id)])] as FoeKind[];
      const far = new Map<string, { near: number; still: number; at: number }>();
      const lost: string[] = [];
      const [acts, struck] = [new Map<number, string>(), new Set<number>()];
      for (const [n, room] of rooms.slice(0, 3).entries()) {
        const at = middle(r, room);
        if (!at) continue;
        r.foes.length = r.zones.length = r.omens.length = 0;
        for (let i = 0; i < kinds.length * 2; i++) {
          const a = i * 2.4 + n;
          for (let d = 9; d > 3; d -= 1) {
            const [x, z] = [at.x + Math.cos(a) * d, at.z + Math.sin(a) * d];
            const y = floorAt(r.place, x, z);
            if (!Number.isFinite(y) || Math.abs(y - at.y) > 1.6 || pitAt(r.place, x, z) < 1 || !openAt(r.place, x, y + 1.6, z, 1)) continue;
            const f = r.spawn(kinds[i % kinds.length]!, x, y, z);
            if (f) Object.assign(f, { act: 'walk', hp: 1e6, max: 1e6 });
            break;
          }
        }
        for (let t = 0; t < 20; t += DT) {
          Object.assign(h, { ...at, vx: 0, vy: 0, vz: 0, hp: 1e6, max: 1e6, grounded: true, thrown: 0, stun: 0, down: 0 });
          r.step(DT, {});
          // Whom a comrade, a pod or a burst threw there did not go by itself.
          for (const news of r.take()) if (news.e === 'die' && news.kind !== 'puff' && news.kind !== 'bones' && !struck.has(news.id)) lost.push(`${news.kind}: ${acts.get(news.id)}`);
          for (const f of r.foes) {
            expect(Number.isFinite(f.x + f.y + f.z + f.yaw)).toBe(true);
            if (f.grounded) acts.set(f.id, `${f.act} ${f.mode} at ${f.x.toFixed(1)} ${f.y.toFixed(1)} ${f.z.toFixed(1)}`);
            if (f.still < 1.2) struck.add(f.id);
            else if (f.grounded) struck.delete(f.id);
            const q = far.get(`${n} ${f.kind} ${f.id}`) ?? { near: 99, still: 0, at: 0 };
            q.near = Math.min(q.near, flat(f, h));
            // In rock, or under the ground.
            if (!openAt(r.place, f.x, f.y + 0.7, f.z)) q.still++;
            far.set(`${n} ${f.kind} ${f.id}`, q);
          }
        }
      }
      expect(lost).toEqual([]);
      expect(far.size).toBeGreaterThan(kinds.length);
      for (const [who, q] of far) {
        expect(q.near, who).toBeLessThan(9.5);
        expect(q.still * DT, who).toBeLessThan(0.5);
      }
    });
});
/** Even ground in the middle of a room, or as near to it as there is some. */
function middle(r: Realm, q: { x: number; z: number; w: number; d: number }): { x: number; y: number; z: number } | null {
  for (let i = 0; i < 40; i++) {
    const [x, z] = [(q.x + q.w / 2) * 4 + Math.cos(i * 2.4) * i * 0.3, (q.z + q.d / 2) * 4 + Math.sin(i * 2.4) * i * 0.3];
    const y = floorAt(r.place, x, z);
    if (Number.isFinite(y) && pitAt(r.place, x, z) > 1.5 && openAt(r.place, x, y + 1, z, 1)) return { x, y, z };
  }
  return null;
}

describe('what reads the kinds', () => {
  it('the page of a land names everybody one can meet there', () => {
    for (const id of BIOMES) {
      const { foes, master } = pageOf(setOpen(forge({}), true), id);
      for (const k of [...kindsOf(id), ...keepersOf(id)]) expect(foes, id).toContain(k);
      expect(foes).not.toContain(master);
      expect(new Set(foes).size).toBe(foes.length);
    }
  });
  it('every kind has a name in both languages', () => {
    for (const words of [uk, en]) for (const k of KINDS) if (k !== 'dummy') expect(words.foes[k], k).toBeTruthy();
  });
  it('the ring around the picture points at the line of the roots, and not at where somebody will only stand', () => {
    const { r, h } = field(['thorn']);
    r.foes.length = 0;
    omen(r, { x: h.x + 6, y: h.y, z: h.z }, { shape: 'line', r: 9, half: 0.7, yaw: Math.PI, long: 0.12, fast: 13, dmg: 1, by: -1 });
    omen(r, { x: h.x + 3, y: h.y, z: h.z }, { shape: 'spot', r: 1, long: 1, dmg: 0, by: -1 });
    const all = perils(r, h);
    expect(all.length).toBe(1);
    expect(Math.hypot(all[0]!.x - h.x, all[0]!.z - h.z)).toBeLessThan(0.1);
  });
  it('nobody can aim at what is under the ground', () => {
    const { r, h, all } = field(['serpent']);
    Object.assign(all[0]!, { x: h.x + 3, z: h.z, act: 'dive', t: 0, long: 9 });
    expect(r.near(h.x + 3, h.z, 2)).toEqual([]);
  });
});

describe('champions and waves', () => {
  it('every kind can be a champion of every sort: it fights, and nothing breaks when it dies', () => {
    for (const kind of KINDS) {
      if (kind === 'dummy' || isBoss(kind)) continue;
      for (const affix of AFFIXES) {
        const r = make('warrior', hall(26, 26));
        const h = r.heroes[0]!;
        r.foes.length = 0;
        const f = Object.assign(r.spawn(kind, h.x + 5, 0, h.z)!, { elite: true, affix });
        for (let i = 0; i < 8 / DT; i++) {
          Object.assign(h, { hp: h.max, down: 0 });
          r.step(DT, {});
          r.take();
        }
        for (const v of [f.x, f.y, f.z, f.hp]) expect(Number.isFinite(v), `${kind} ${affix}`).toBe(true);
        if (f.hp > 0) r.harm(f, 1e9, h, { how: 'burn' });
        for (let i = 0; i < 2 / DT; i++) r.step(DT, {});
        expect(Number.isFinite(h.x + h.z + h.hp), `${kind} ${affix}`).toBe(true);
        expect(r.foes.some((o) => o.id === f.id && o.hp > 0), `${kind} ${affix}`).toBe(false);
      }
    }
  });
  it('a pack that grows with the heat is led by a keeper of its land, and grows by no more of the big ones', () => {
    for (const id of BIOMES)
      for (const [n, kinds] of BiomeRegistry[id].crowd.entries())
        for (const lead of keepersOf(id)) {
          const pack = { room: 0, x: 0, y: 0, z: 0, kinds, elite: false } as unknown as Pack;
          const got = crowdOf(pack, n, { many: 2, elites: 1.1 } as Heat, 5, lead);
          expect(got.elite).toBe(true);
          expect(LETTER[got.kinds[0]!], id).toBe(lead);
          expect(got.kinds.length).toBeGreaterThan(kinds.length);
          const big = (all: Iterable<string>) => [...all].filter((l) => HEAVY.has(LETTER[l]!)).length;
          expect(big(got.kinds), id).toBe(big(kinds) + 1);
        }
  });
  it('a wave in the arena or the gauntlet is made of who lives in the land', () => {
    for (const id of BIOMES) {
      const place = hall(26, 26);
      place.biome = id;
      const r = make('warrior', place);
      r.foes.length = 0;
      const h = r.heroes[0]!;
      expect(send(r, h, 12, 3, 12, 2), id).toBeGreaterThan(6);
      const may = [...kindsOf(id), ...keepersOf(id)];
      for (const f of r.foes) expect(may, id).toContain(f.kind);
      for (const f of r.foes) if (f.elite) expect(keepersOf(id), id).toContain(f.kind);
      expect(r.foes.filter((f) => f.elite).length, id).toBeGreaterThan(0);
    }
  });
});
