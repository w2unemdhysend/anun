import { describe, expect, it } from 'vitest';
import { Vector3, type WebGLRenderer } from 'three';
import { REST, Tread } from './tread';

const at = (x: number, z: number): Vector3 => new Vector3(x, -2.6, z);

async function setup() {
  let passes = 0;
  const many: number[] = [];
  const tread = new Tread({ x: 0, z: -2, w: 17, d: 13 }, 512, { value: null });
  const renderer = {
    shadowMap: { autoUpdate: true },
    compileAsync: () => Promise.resolve(),
    setRenderTarget: () => undefined,
    render: () => {
      passes++;
      many.push(tread.uniforms.uMany!.value as number);
    },
  } as unknown as WebGLRenderer;
  const run = (seconds: number): number => {
    passes = 0;
    for (let i = 0; i < seconds * 60; i++) {
      tread.update(1 / 60);
      tread.flow(renderer);
    }
    return passes;
  };
  // The first picture orders the shader.
  run(0.02);
  await Promise.resolve();
  await Promise.resolve();
  return { tread, run, many };
}

describe('marks in the snow', () => {
  it('cost nothing as long as nobody touches it', async () => {
    expect((await setup()).run(3)).toBe(0);
  });
  it('fill up slowly, and then rest again', async () => {
    const { tread, run } = await setup();
    tread.press(at(8, 0), at(8, 0));
    const first = run(2);
    // About fifteen small steps a second are enough for something that slow.
    expect(first).toBeGreaterThan(20);
    expect(first).toBeLessThan(45);
    run(REST);
    expect(run(2)).toBe(0);
  });
  it('take every piece of a fast finger, some at a time', async () => {
    const { tread, run, many } = await setup();
    for (let i = 0; i < 20; i++) tread.press(at(8, i / 5), at(8, (i + 1) / 5));
    run(0.05);
    expect(many.reduce((a, b) => a + b, 0)).toBe(20);
  });
  it('are only made on the ground the map covers', async () => {
    const { tread, run } = await setup();
    tread.press(at(60, 0), at(60, 0));
    expect(run(0.5)).toBe(0);
  });
  it('have square cells', async () => {
    const { x, y } = (await setup()).tread.uniforms.uGrid!.value as { x: number; y: number };
    expect((34 * x) / (26 * y)).toBeCloseTo(1, 1);
  });
});
