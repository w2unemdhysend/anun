import { describe, expect, it } from 'vitest';
import { cleanBox, cleanMeme, MAX_KEYS, startBoxes, type Key, type TextBox } from './meme';
import { flat, moveKeys, placeKey, shift, poseAt, setSpan, stay, withoutKey } from './motion';

const box: TextBox = { s: 'а', x: 0.5, y: 0.5, w: 0.8, a: 0, z: 0.1, f: 'classic', c: '#ffffff', k: 'outline', al: 'c' };
const run = (m: readonly Key[], more: Partial<TextBox> = {}): TextBox => ({ ...box, x: m[0]![1], y: m[0]![2], m, ...more });

describe('where a piece of text is at a moment', () => {
  it('is always the same place for one that stands still', () => {
    expect(poseAt(box, 0.3)).toBe(box);
  });

  it('is between two points, and at the first or the last one outside of them', () => {
    const b = run([[0.2, 0.1, 0.2, 0, 1], [0.6, 0.5, 0.4, 0, 1]]);
    expect(poseAt(b, 0.4)!.x).toBeCloseTo(0.3);
    expect(poseAt(b, 0.4)!.y).toBeCloseTo(0.3);
    expect(poseAt(b, 0)).toMatchObject({ x: 0.1, y: 0.2 });
    expect(poseAt(b, 0.9)).toMatchObject({ x: 0.5, y: 0.4 });
  });

  it('grows with its lines, so that no word jumps to another one', () => {
    const p = poseAt(run([[0, 0.5, 0.5, 0, 1], [1, 0.5, 0.5, 0, 2]]), 0.5)!;
    expect(p.z).toBeCloseTo(0.15);
    expect(p.w).toBeCloseTo(1.2);
  });

  it('turns the short way round', () => {
    expect(poseAt(run([[0, 0.5, 0.5, 170, 1], [1, 0.5, 0.5, -170, 1]]), 0.5)!.a).toBeCloseTo(180);
  });

  it('is nowhere outside of its time, unless everything has to be seen', () => {
    const b = { ...box, v: [0.5, 0.8] as const };
    expect(poseAt(b, 0.4)).toBeNull();
    expect(poseAt(b, 0.5)).not.toBeNull();
    expect(poseAt(b, 0.9)).toBeNull();
    expect(poseAt(b, 0.9, true)).not.toBeNull();
  });
});

describe('points of a movement', () => {
  const at = (b: TextBox, t: number, now: Partial<TextBox>): TextBox => placeKey(b, { ...flat(b, t), ...now }, t);

  it('begin with one, which is no movement yet', () => {
    const one = at(box, 0.3, { x: 0.2 });
    expect(one).toMatchObject({ x: 0.2, y: 0.5, m: [[0.3, 0.2, 0.5, 0, 1]] });
    expect(poseAt(one, 0.9)).toMatchObject({ x: 0.2 });
    // Nothing of that is sent.
    expect(cleanBox(one)).not.toHaveProperty('m');
  });

  it('are kept in the order of time, and a second visit changes the same one', () => {
    let b = at(at(box, 0.7, { x: 0.8 }), 0.2, { x: 0.1 });
    expect(b.m!.map((k) => k[0])).toEqual([0.2, 0.7]);
    expect(b.x).toBe(0.1);
    b = at(b, 0.705, { x: 0.9 });
    expect(b.m).toHaveLength(2);
    expect(poseAt(b, 1)).toMatchObject({ x: 0.9 });
  });

  it('remember a size without changing the others', () => {
    const b = at(at(box, 0, {}), 1, { z: 0.2, w: 1.6 });
    expect(poseAt(b, 0)).toMatchObject({ z: 0.1, w: 0.8 });
    expect(poseAt(b, 1)!.z).toBeCloseTo(0.2);
  });

  it('share the width of their lines', () => {
    const b = at(at(at(box, 0, {}), 1, { z: 0.2, w: 1.6 }), 1, { w: 1 });
    expect(poseAt(b, 1)!.w).toBeCloseTo(1);
    expect(poseAt(b, 0)!.w).toBeCloseTo(0.5);
  });

  it('are never more than there may be', () => {
    let b = box;
    for (let i = 0; i <= MAX_KEYS + 3; i++) b = at(b, i / (MAX_KEYS + 3), { x: i / 40 });
    expect(b.m!.length).toBe(MAX_KEYS);
    expect(b.m!.at(-1)![0]).toBe(1);
  });

  it('can be taken away: the last one leaves the text where it was seen', () => {
    const b = at(at(box, 0, { x: 0.1 }), 1, { x: 0.7, z: 0.2, w: 1.6 });
    const one = withoutKey(b, 0);
    expect(one.m).toHaveLength(1);
    expect(one).toMatchObject({ x: 0.7, z: 0.2, w: 1.6 });
    expect(withoutKey(one, 1)).not.toHaveProperty('m');
  });

  it('go with the text when all of it is moved', () => {
    const b = moveKeys(at(at(box, 0, { x: 0.1 }), 1, { x: 0.7 }), (x, y) => [x + 0.1, y]);
    expect(b.m!.map((k) => k[1])).toEqual([0.2, 0.8]);
    expect(b.x).toBe(0.2);
  });
});

describe('the time in which a text can be seen', () => {
  it('has a beginning and an end, and is not written down when it is all of the loop', () => {
    const b = setSpan(box, 'from', 0.4);
    expect(b.v).toEqual([0.4, 1]);
    expect(setSpan(b, 'to', 0.8).v).toEqual([0.4, 0.8]);
    expect(setSpan(b, 'to', 0.2).v).toEqual([0, 0.2]);
    expect(setSpan(b, 'from', 0)).not.toHaveProperty('v');
  });

  it('goes together with the movement when the text should only stand there', () => {
    const b = stay(setSpan(run([[0, 0.1, 0.1, 0, 1], [1, 0.9, 0.9, 0, 1]]), 'from', 0.5), 1);
    expect(b).not.toHaveProperty('m');
    expect(b).not.toHaveProperty('v');
    expect(b).toMatchObject({ x: 0.9, y: 0.9 });
  });
});

describe('what comes from other players', () => {
  it('is put in order and kept within its bounds', () => {
    const b = cleanBox({ ...box, m: [[0.9, 5, 0.5, 400, 99], 'x', [0.1, 0.2, 'y', 0, 1], [0.1, 0.3, 0.3, 0, 1]], v: [0.2, 0.6] })!;
    expect(b.m!.map((k) => k[0])).toEqual([0.1, 0.9]);
    expect(b.m!.at(-1)).toEqual([0.9, 1.2, 0.5, 40, 3.6]);
    expect(b).toMatchObject({ x: 0.2, y: 0.5, v: [0.2, 0.6] });
  });

  it('loses what means nothing', () => {
    expect(cleanBox({ ...box, m: 'x', v: [0.7, 0.2] })).toEqual(box);
    expect(cleanBox({ ...box, m: Array.from({ length: 90 }, (_, i) => [i / 90, 0.5, 0.5, 0, 1]) })!.m!.length).toBe(MAX_KEYS);
    expect(cleanMeme({ tpl: 'drake', sheet: 'over', boxes: [{ ...box, v: [Number.NaN, 1] }] })!.boxes[0]).not.toHaveProperty('v');
  });
});

describe('a template with a caption that moves by itself', () => {
  it('gives its points to the sheet they lie on', () => {
    const info = { w: 640, h: 320, slots: [{ x: 0.2, y: 0.5, w: 0.3, h: 0.2, m: [[0, 0.2, 0.5], [1, 0.8, 0.5]] as const, v: [0.5, 1] as const }] };
    expect(startBoxes(info, 'over')[0]).toMatchObject({ m: [[0, 0.2, 0.5, 0, 1], [1, 0.8, 0.5, 0, 1]], v: [0.5, 1] });
    const [, b] = startBoxes(info, 'top');
    expect(b!.m![1]![1]).toBe(0.8);
    expect(b!.m![1]![2]).toBe(b!.y);
    expect(b!.y).toBeGreaterThan(0.5);
  });
});

describe('a movement that is moved as a whole', () => {
  const led = { ...box, m: [[0, 0.3, 0.2, 0, 1], [0.5, 0.5, 0.4, 10, 1]] } as TextBox;

  it('keeps its way and is where it was put at this moment', () => {
    const now = shift(led, { ...flat(led, 0.25), x: 0.5, y: 0.35, a: 25 }, 0.25);
    expect(flat(now, 0.25)).toMatchObject({ x: 0.5, y: 0.35, a: 25 });
    expect(now.m).toEqual([[0, 0.4, 0.25, 20, 1], [0.5, 0.6, 0.45, 30, 1]]);
  });

  it('takes a new size for all of its points', () => {
    const now = shift(led, { ...flat(led, 0.25), z: 0.1, w: 0.3 }, 0.25);
    expect(now).toMatchObject({ z: 0.1, w: 0.3 });
    expect(now.m).toEqual(led.m);
  });
});
