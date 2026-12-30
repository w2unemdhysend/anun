import { describe, expect, it } from 'vitest';
import { fromText, packWalk, readGuest, readHost, readWalk, sealed, toText, unsealed, VERSION, type Walk } from './talk';

const hello = { t: 'hello', v: VERSION, token: 'secret', name: 'Ann', avatar: 'p3', cls: 'ranger', limits: { foes: 120, souls: 90 }, quick: true };
const walk: Walk = { round: 3, n: 70_000, x: -12.5, z: 30.25, face: 1.5, moving: true, aim: null, act: false, taps: 9 };

describe('what a guest says', () => {
  it('passes when it is well formed, and loses what does not belong there', () => {
    expect(readGuest({ ...hello, admin: true })).toEqual(hello);
    expect(readGuest({ t: 'pick', cls: 'cleric' })).toEqual({ t: 'pick', cls: 'cleric' });
    expect(readGuest({ t: 'ready', on: true })).toEqual({ t: 'ready', on: true });
    expect(readGuest({ t: 'take', index: 2, gift: 'might' })).toEqual({ t: 'take', index: 2, gift: 'might' });
  });

  it.each([null, undefined, 7, 'hello', [], {}, { t: 'x' }, { t: 'pick', cls: 'king' }, { t: 'pick', cls: 'toString' }, { t: 'ready' }, { t: 'take', index: -1, gift: 'might' }, { t: 'take', index: 0.5, gift: 'might' }, { t: 'walk', b: 7 }, { ...hello, token: '' }, { ...hello, cls: null }])('is nothing when it is %j', (raw) => {
    expect(readGuest(raw)).toBeNull();
  });

  it('keeps a name short, plain and visible', () => {
    const named = (name: unknown) => (readGuest({ ...hello, name }) as { name: string }).name;
    expect(named('  Max the very long one  ')).toBe('Max the very lon');
    expect(named('a\u202eb\u200bc\n')).toBe('abc');
    expect(named('🔥'.repeat(20))).toBe('🔥'.repeat(16));
    expect(named('')).toBe('Player');
    expect(named({ toString: () => 'x' })).toBe('Player');
  });

  it('cannot smuggle in a picture from elsewhere, or a device that can take nothing', () => {
    const { avatar, limits } = readGuest({ ...hello, avatar: 'https://evil.example/x.png', limits: { foes: 0, souls: Infinity } }) as typeof hello;
    expect(avatar).toBe('p0');
    expect(limits.foes).toBeGreaterThan(20);
    expect(Number.isFinite(limits.souls)).toBe(true);
  });

  it('is understood as an old version, whatever else it says', () => {
    expect(readGuest({ t: 'hello', v: VERSION + 1 })).toEqual({ t: 'old' });
  });
});

describe('what a host says', () => {
  const member = { id: 'a1', seat: 0, name: 'Ann', avatar: 'p3', cls: 'ranger', ready: true, host: true, here: true, way: 'self' };
  const room = { members: [member], playing: false, paused: false };

  it('passes when it is well formed', () => {
    expect(readHost({ t: 'room', room })).toEqual({ t: 'room', room });
    expect(readHost({ t: 'start', round: 1, room, whole: { any: 'thing' } })).toEqual({ t: 'start', round: 1, room, whole: { any: 'thing' } });
    expect(readHost({ t: 'refused', why: 'full' })).toEqual({ t: 'refused', why: 'full' });
    expect(readHost({ t: 'news', round: 1, sure: { a: 1 }, quick: ['AAAA', 7] })).toEqual({ t: 'news', round: 1, sure: { a: 1 }, quick: ['AAAA'] });
  });

  it.each([null, 'room', { t: 'room' }, { t: 'room', room: { members: {} } }, { t: 'room', room: { ...room, members: [{ ...member, seat: 9 }] } }, { t: 'room', room: { ...room, members: Array(5).fill(member) } }, { t: 'start', room }, { t: 'refused', why: 'because' }, { t: 'news', round: 1, sure: 1, quick: 'AAAA' }])('is nothing when it is %j', (raw) => {
    expect(readHost(raw)).toBeNull();
  });
});

describe('the small packets', () => {
  it('carry the step of a guest', () => {
    expect(readWalk(packWalk(walk))).toEqual(walk);
    const aimed = readWalk(packWalk({ ...walk, aim: -0.75, act: true, moving: false }))!;
    expect([aimed.aim, aimed.act, aimed.moving]).toEqual([-0.75, true, false]);
    expect(packWalk(walk).byteLength).toBeLessThan(40);
  });

  it('are nothing when they are cut off, too long or full of nonsense', () => {
    const good = packWalk(walk);
    expect(readWalk(good.slice(1))).toBeNull();
    expect(readWalk(new ArrayBuffer(0))).toBeNull();
    expect(readWalk(new ArrayBuffer(500))).toBeNull();
    expect(readWalk(packWalk({ ...walk, x: NaN }))).toBeNull();
    expect(readWalk(packWalk({ ...walk, face: Infinity }))).toBeNull();
    expect(readWalk(packWalk({ ...walk, z: 1e9 }))).toBeNull();
  });

  it('know which match they belong to', () => {
    const body = new Uint8Array([1, 2, 3]).buffer;
    const packet = sealed(7, body);
    expect(unsealed(7, packet)).toEqual(body);
    expect(unsealed(8, packet)).toBeNull();
    expect(unsealed(7 + 256, packet)).toEqual(body);
    expect(unsealed(7, new ArrayBuffer(0))).toBeNull();
  });

  it('fit into text for a line that only knows JSON', () => {
    const body = Uint8Array.from({ length: 1100 }, (_, i) => i * 7).buffer;
    expect(fromText(toText(body))).toEqual(body);
    expect(fromText('no base64 at all!')).toBeNull();
    expect(fromText('A'.repeat(100_000))).toBeNull();
  });
});
