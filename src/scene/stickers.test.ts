import { Scene, Texture, Vector3, type WebGLRenderer } from 'three';
import { describe, expect, it } from 'vitest';
import { boxOf, EXITS, FLY, harden, LEAVE, pose, REST, Stickers, type Exit, type Pose, type Throw } from './stickers';

const END = FLY + REST;
const film = (exit: Exit, calm: boolean, end = END): Pose[] => Array.from({ length: Math.ceil((end + LEAVE) * 60) + 1 }, (_, i) => pose(Math.min(i / 60, end + LEAVE), end, exit, calm));
const LOOKS = EXITS.flatMap((exit) => [false, true].map((calm) => [exit, calm] as const));

describe('how a sticker moves', () => {
  it('takes its time: more than a second in the air and at least five on the table', () => {
    expect(FLY).toBeGreaterThan(1);
    expect(REST).toBeGreaterThanOrEqual(5);
    expect(LEAVE).toBeGreaterThan(0.9);
  });

  it.each(LOOKS)('never jumps from one frame to the next (%s, calm: %s)', (exit, calm) => {
    const all = film(exit, calm);
    all.slice(1).forEach((p, i) => {
      const q = all[i]!;
      const at = `after ${(i / 60).toFixed(2)} s`;
      for (const k of ['way', 'high', 'grow', 'fade'] as const) expect(Math.abs(p[k] - q[k]), `${k} ${at}`).toBeLessThan(0.12);
      for (const k of ['lean', 'tilt', 'turn'] as const) expect(Math.abs(p[k] - q[k]), `${k} ${at}`).toBeLessThan(0.3);
      expect(Math.abs(p.curl - q.curl), `curl ${at}`).toBeLessThan(0.1);
    });
  });

  it.each(LOOKS)('touches the table with its lower edge while it rocks, and never sinks into it (%s, calm: %s)', (exit, calm) => {
    for (const p of film(exit, calm)) expect(p.high).toBeGreaterThanOrEqual(((Math.abs(Math.sin(p.lean)) + Math.abs(Math.sin(p.tilt))) / 2) * p.grow - 1e-6);
    const down = pose(FLY + 0.1, END, exit, calm);
    expect(down.high).toBeLessThan(0.3);
  });

  it('rocks well when it lands, less and less after that, and still sways a little at the end', () => {
    const widest = (from: number, to: number, calm = false): number => Math.max(...Array.from({ length: 60 }, (_, i) => Math.abs(pose(FLY + from + ((to - from) * i) / 60, END, 'peel', calm).lean)));
    expect(widest(0, 0.7)).toBeGreaterThan(0.3);
    expect(widest(1.4, 2.1)).toBeLessThan(widest(0, 0.7) / 2);
    expect(widest(3, REST)).toBeGreaterThan(0.03);
    expect(widest(3, REST)).toBeLessThan(0.12);
    expect(widest(0, 0.7, true)).toBeLessThan(widest(0, 0.7) / 2);
  });

  it('lies whole and in full size where it can be read', () => {
    for (const s of [0.3, 1.5, 4]) expect(pose(FLY + s, END, 'peel', false)).toMatchObject({ way: 1, grow: 1, fade: 1, curl: 0 });
  });

  it.each(LOOKS)('is gone at the end, however early it has to go (%s, calm: %s)', (exit, calm) => {
    for (const end of [END, FLY + 0.4]) {
      const last = film(exit, calm, end).at(-1)!;
      expect(Math.min(last.fade, last.grow)).toBeLessThan(0.02);
    }
  });

  it('leaves in more than one way', () => {
    const half = EXITS.map((exit) => pose(END + LEAVE / 2, END, exit, false));
    expect(new Set(half.map((p) => `${p.curl.toFixed(2)} ${p.high.toFixed(2)}`)).size).toBe(EXITS.length);
    expect(EXITS.length).toBeGreaterThanOrEqual(3);
  });
});

describe('the outline of a sticker', () => {
  const picture = (...alphas: number[]): Uint8ClampedArray => new Uint8ClampedArray(alphas.flatMap((a) => [10, 20, 30, a]));
  const alphas = (p: Uint8ClampedArray): number[] => [...p].filter((_, i) => i % 4 === 3);

  it('follows what is solid and leaves out a soft shadow', () => {
    const p = picture(255, 255, 255, 255, 120, 60, 0);
    expect(harden(p)).toBe(true);
    expect(alphas(p)).toEqual([255, 255, 255, 255, 0, 0, 0]);
  });

  it('takes a picture that is see-through all over as it is', () => {
    const p = picture(255, 120, 110, 90, 80);
    expect(harden(p)).toBe(false);
    expect(alphas(p)).toEqual([255, 120, 110, 90, 80]);
  });

  it('finds the picture inside its own margins, and copes with an empty one', () => {
    const side = 5;
    const rgba = new Uint8ClampedArray(side * side * 4);
    for (const [x, y] of [[1, 2], [3, 3]] as const) rgba[(y * side + x) * 4 + 3] = 255;
    expect(boxOf(rgba, side)).toEqual({ x: 1, y: 2, w: 3, h: 2 });
    expect(boxOf(new Uint8ClampedArray(side * side * 4), side)).toEqual({ x: 0, y: 0, w: 5, h: 5 });
  });
});

describe('the stickers on the table', () => {
  const table = async (most: number) => {
    const scene = new Scene();
    const all = new Stickers(scene, {} as WebGLRenderer);
    Object.assign(all, { load: () => Promise.resolve(new Texture()) });
    all.setRoom(most, 256);
    const said: string[] = [];
    const put = async (seat: number): Promise<void> => {
      const plan: Throw = { seat, url: `${seat}`, from: new Vector3(), to: new Vector3(1, 0, 0), size: 1, spot: { x: seat, y: 0, size: 10 }, over: false, onLand: () => said.push(`${seat} lies`), onLeave: () => said.push(`${seat} goes`) };
      all.put(plan);
      await Promise.resolve();
    };
    const pass = (s: number): void => {
      for (let i = 0; i < s * 60; i++) all.update(1 / 60);
    };
    return { scene, all, put, pass, said, seats: () => all.lying.map((l) => l.x) };
  };

  it('comes, lies and goes once, and leaves nothing behind', async () => {
    const { scene, put, pass, said } = await table(4);
    await put(1);
    expect(scene.children).toHaveLength(3);
    pass(FLY + 0.1);
    expect(said).toEqual(['1 lies']);
    pass(REST + LEAVE);
    expect(said).toEqual(['1 lies', '1 goes']);
    expect(scene.children).toHaveLength(0);
  });

  it('keeps one per player: the next one takes the place of the last', async () => {
    const { put, pass, seats, said } = await table(4);
    await put(1);
    pass(2);
    await put(1);
    expect(seats()).toEqual([1]);
    pass(0.1);
    expect(said).toEqual(['1 lies', '1 goes']);
  });

  it('sends the oldest one away when there are too many', async () => {
    const { put, pass, seats } = await table(2);
    for (const seat of [1, 2, 3]) {
      await put(seat);
      pass(2);
    }
    expect(seats()).toEqual([2, 3]);
  });

  it('copes with a whole table throwing at the very same moment', async () => {
    const { all, put, pass, seats, scene } = await table(2);
    for (const seat of [1, 2, 3, 4, 5]) await put(seat);
    expect(seats()).toEqual([4, 5]);
    expect([all.dismiss(), all.dismiss(), all.dismiss()]).toEqual([true, true, false]);
    pass(FLY + LEAVE + 0.2);
    expect(scene.children).toHaveLength(0);
  });
});
