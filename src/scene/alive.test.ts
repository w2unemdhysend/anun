import { describe, expect, it } from 'vitest';
import { alive, LIVES, ROOM, WHEELS } from './alive';
import { Brush, GRID, WIDE } from './brush';
import { FOLK, FRAMES, POSES, sprite } from './folk';
import { THEMES } from './palette';
import { VISTAS } from './vistas';

const layers = ['far', 'mid', 'near'] as const;
const times = Array.from({ length: 1200 }, (_, i) => i / 20);

describe('painted places are alive', () => {
  it.each(THEMES)('%s: a good part of what shines, grows or hangs there moves by itself, in several ways', (id) => {
    const kinds = new Set<string>();
    let many = 0;
    for (const layer of layers) {
      const draw = VISTAS[id][layer];
      if (!draw) continue;
      const b = new Brush();
      draw(b);
      expect(b.wheels.length).toBeLessThanOrEqual(WHEELS);
      const map = b.lives();
      for (let i = 0; i < map.length; i += 4) {
        if (!map[i]) continue;
        kinds.add(LIVES[map[i]! >> 4]!);
        if (map[i + 3] === 255) many++;
      }
    }
    expect(kinds.size).toBeGreaterThan(1);
    expect(many).toBeGreaterThan(400);
  });

  it('nothing gets farther from its place than the room it was given', () => {
    for (const kind of LIVES) {
      for (const t of times) {
        for (const [x, y, phase, reach] of [[3, 8, 0.1, 1], [200, 40, 0.93, 0.5], [611, 90, 0.5, 1]] as const) {
          const [dx, dy, k] = alive(kind, phase, reach, x, y, t);
          expect(Math.max(Math.abs(dx), Math.abs(dy))).toBeLessThanOrEqual(ROOM[kind]);
          expect(Number.isInteger(dx) && Number.isInteger(dy)).toBe(true);
          expect(k).toBeGreaterThan(0.2);
          expect(k).toBeLessThan(1.5);
        }
      }
    }
  });
  it('what stands still stands still, and what sways holds on to its foot', () => {
    for (const t of times) {
      expect(alive('still', 0.3, 1, 5, 5, t)).toEqual([0, 0, 1]);
      expect(alive('sway', 0.3, 0, 5, 5, t)[0]).toBe(0);
    }
    expect(new Set(times.map((t) => alive('sway', 0.3, 1, 5, 5, t)[0])).size).toBeGreaterThan(3);
    expect(new Set(times.map((t) => alive('fire', 0.3, 1, 5, 5, t)[1])).size).toBeGreaterThan(2);
  });
  it('no light flashes more than three times a second, and none at all in comfort mode', () => {
    for (const kind of LIVES) {
      for (const phase of [0.05, 0.4, 0.77, 0.98]) {
        const dark = (calm: number) => times.map((t) => alive(kind, phase, 1, 7, 7, t, calm)[2] < 0.6);
        const flashes = dark(0).map((d, i, all) => d && !all[i - 1]);
        for (let i = 0; i + 20 <= flashes.length; i++) expect(flashes.slice(i, i + 20).filter(Boolean).length).toBeLessThanOrEqual(3);
        if (kind === 'neon') expect(dark(1)).not.toContain(true);
      }
    }
  });
});

describe('a living pixel', () => {
  const at = (b: Brush, x: number, y: number) => [...b.lives().slice((y * b.w + x) * 4, (y * b.w + x) * 4 + 4)] as [number, number, number, number];
  const field = () => new Brush(GRID, 2, 2, 0, 2);

  it('has room around it, and that room knows it is only borrowed', () => {
    const b = field();
    b.live('sway', () => b.rect(1, 0, 4 / GRID, 1, '#40a060'));
    expect(at(b, 25, 40)[0]! >> 4).toBe(LIVES.indexOf('sway'));
    expect(at(b, 25, 40)[3]).toBe(255);
    expect(at(b, 22, 40)[0]! >> 4).toBe(LIVES.indexOf('sway'));
    expect(at(b, 22, 40)[3]).toBeLessThan(255);
    expect(at(b, 12, 40)[0]).toBe(0);
    // Its top reaches farther than its foot; what hangs, the other way around.
    expect(at(b, 25, 25)[2]).toBeGreaterThan(at(b, 25, 46)[2]! + 150);
    const c = field();
    c.live('sway', () => c.rect(1, 0, 4 / GRID, 1, '#40a060'), 'top');
    expect(at(c, 25, 46)[2]).toBeGreaterThan(at(c, 25, 25)[2]! + 150);
  });
  it('lies still once something else is painted over it', () => {
    const b = field();
    b.live('neon', () => b.rect(0, 0, 2, 2, '#ff5080', 'flat'));
    b.rect(1, 1, 0.5, 0.5, '#888888');
    expect(at(b, 28, 18)[0]).toBe(0);
    expect(at(b, 6, 40)[0]).toBeGreaterThan(0);
  });
  it('is known to the relief, too, which the shader reads first', () => {
    const b = field();
    b.live('fire', () => b.rect(0.5, 0.5, 1, 1, '#ff8020', 'flat'));
    const map = b.relief();
    for (const [x, y] of [[24, 24], [2, 2]] as const) expect(map[(y * b.w + x) * 4 + 3]! & 15).toBe(at(b, x, y)[0]! >> 4);
  });
  it('a wheel turns around its middle', () => {
    const b = field();
    b.turn(1, 1, 0.6, 0.5, () => b.disc(1, 1, 0.6, '#999999'));
    expect(b.wheels).toEqual([[24, 24, 0.6 * GRID + 1, 0.5]]);
    expect(at(b, 24, 24)[1]).toBe(0);
  });
});

describe('people do not freeze between two things that happen', () => {
  it.each(THEMES)('everybody in %s breathes with open eyes and blinks besides', (id) => {
    expect(POSES).toHaveLength(FRAMES);
    for (const figure of FOLK[id]) {
      const [rest, blink, , , breath] = POSES.map((_, f) => Buffer.from(sprite(figure, f).develop().buffer).toString('base64'));
      expect(blink).not.toBe(rest);
      expect(breath).not.toBe(rest);
      expect(breath).not.toBe(blink);
    }
  });
  it('is wide enough for the whole wall', () => expect(WIDE * GRID).toBe(768));
});
