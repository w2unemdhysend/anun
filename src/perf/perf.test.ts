import { describe, expect, it, vi } from 'vitest';
import { guessTier, type Device } from './device';
import { FrameGate } from './pace';
import { cleanPerf, FRESH, pick, pixelRatio, planOf, stepDown, stepUp, tierOf, TIERS, tune, type Tier } from './tiers';

describe('presets', () => {
  const plan = (tier: Tier) => planOf(pick(FRESH, tier), 'high');

  it('asks for less at every step down', () => {
    const plans = TIERS.map(plan);
    const level = { off: 0, simple: 1, half: 1, full: 2 };
    const costs = [
      plans.map((p) => (p.scale === 'native' ? 2 : p.scale)),
      ...(['stickers', 'particles', 'shards', 'shadow', 'cell', 'detail', 'tex', 'props', 'lamps', 'trails'] as const).map((k) => plans.map((p) => p[k])),
      plans.map((p) => level[p.bloom]),
      plans.map((p) => level[p.mirror]),
      plans.map((p) => Number(p.coat)),
    ];
    for (const cost of costs) expect(cost).toEqual([...cost].sort((a, b) => a - b));
  });

  it('looks different on every one of the five', () => {
    const drawn = TIERS.map((t) => JSON.stringify({ ...plan(t), tier: '' }));
    expect(new Set(drawn).size).toBe(5);
  });

  it('gives Ultra everything there is', () => {
    expect(plan('ultra')).toMatchObject({
      scale: 'native', fps: 'max', bloom: 'full', mirror: 'full', detail: 2, tex: 1024, coat: true, shadow: 2048, props: 2, cell: 512, particles: 1100, ambience: 'full', glass: true,
    });
    expect(plan('ultra').lamps).toBeGreaterThan(plan('high').lamps);
  });

  it('keeps bloom, shadows and the whole scenery on High, with three quarters of the particles', () => {
    expect(plan('high')).toMatchObject({ scale: 1.5, bloom: 'half', detail: 2, coat: true, props: 2, cell: 384, particles: 825 });
    expect(plan('high').shadow).toBeGreaterThan(0);
  });

  it('draws Balanced physically but without post-processing or a shadow map', () => {
    expect(plan('balanced')).toMatchObject({ scale: 1.25, bloom: 'off', mirror: 'off', shadow: 0, detail: 2, tex: 512, props: 1, particles: 550 });
  });

  it('smooths edges more the better the computer, and draws larger than the screen only when asked to', () => {
    expect(TIERS.map((t) => plan(t).smooth)).toEqual(['basic', 'basic', 'basic', 'fine', 'fine']);
    vi.stubGlobal('devicePixelRatio', 1);
    expect(pixelRatio('native', 'fine')).toBe(1);
    expect(pixelRatio('native', 'super')).toBe(1.5);
    // A television with a lot of pixels has enough of them already.
    expect(pixelRatio('native', 'super', 3840 * 2160)).toBeLessThan(1.1);
    expect(pixelRatio('native', 'super', 3840 * 2160)).toBeGreaterThanOrEqual(1);
    vi.stubGlobal('devicePixelRatio', 2);
    expect(pixelRatio('native', 'super')).toBe(2);
    vi.unstubAllGlobals();
    expect(cleanPerf({ preset: 'custom', base: 'low', over: { smooth: 'super' } }).over).toEqual({ smooth: 'super' });
    expect(cleanPerf({ preset: 'custom', base: 'low', over: { smooth: 'butter' } }).over).toEqual({});
  });

  it('leaves Low a clean table and nothing around it', () => {
    expect(plan('low')).toMatchObject({ scale: 1, detail: 1, tex: 0, props: 0, lamps: 0, bloom: 'off', shadow: 0, cell: 256, particles: 275, glass: false });
  });

  it('strips Ultra-Lite to the bone and keeps it at a steady 30', () => {
    expect(plan('lite')).toMatchObject({
      tier: 'lite', scale: 0.75, fps: 30, mirror: 'off', ambience: 'off', glass: false, shadow: 0, bloom: 'off', detail: 0, tex: 0, props: 0, lamps: 0, trails: 0, particles: 10, shards: 0, stickers: 3,
    });
  });

  it('follows the device only while the preset is Auto', () => {
    expect(tierOf(FRESH, 'low')).toBe('low');
    expect(tierOf(pick(FRESH, 'high'), 'low')).toBe('high');
  });
});

describe('advanced tuning', () => {
  it('turns the badge to Custom and changes nothing but the chosen option', () => {
    const before = planOf(pick(FRESH, 'low'), 'high');
    const custom = tune(pick(FRESH, 'low'), 'high', { fps: 30 });
    expect(custom.preset).toBe('custom');
    expect(planOf(custom, 'high')).toEqual({ ...before, fps: 30 });
  });

  it('starts from what Auto had picked, and stays there when the device guess changes', () => {
    const custom = tune(FRESH, 'balanced', { mirror: 'off' });
    expect(planOf(custom, 'lite')).toMatchObject({ tier: 'balanced', mirror: 'off', scale: 1.25 });
  });

  it('collects several overrides, and a preset clears them all', () => {
    const custom = tune(tune(pick(FRESH, 'low'), 'high', { fps: 30 }), 'high', { ambience: 'full' });
    expect(planOf(custom, 'high')).toMatchObject({ fps: 30, ambience: 'full', particles: 825 });
    expect(planOf(pick(custom, 'low'), 'high')).toEqual(planOf(pick(FRESH, 'low'), 'high'));
  });

  it('lets blurred glass bring a see-through lobby back', () => {
    expect(planOf(pick(FRESH, 'low'), 'high').solid).toBe(true);
    expect(planOf(tune(pick(FRESH, 'low'), 'high', { glass: true }), 'high').solid).toBe(false);
  });

  it('keeps the FPS counter and the scaling switch while presets are compared', () => {
    expect(pick({ ...FRESH, meter: true, dynamic: false }, 'high')).toMatchObject({ meter: true, dynamic: false });
  });
});

describe('what was saved', () => {
  it('survives a round trip through JSON', () => {
    const custom = tune({ ...FRESH, meter: true }, 'low', { scale: 0.6, glass: true });
    expect(cleanPerf(JSON.parse(JSON.stringify(custom)))).toEqual(custom);
  });

  it('carries the old graphics switch over', () => {
    expect(cleanPerf(undefined, 'high').preset).toBe('high');
    expect(cleanPerf(undefined, 'low').preset).toBe('low');
    expect(cleanPerf(undefined, 'auto').preset).toBe('auto');
  });

  it('turns dynamic scaling on for everyone who has never seen the switch', () => {
    expect(cleanPerf({ preset: 'high' }).dynamic).toBe(true);
    expect(cleanPerf({ preset: 'high', dynamic: false }).dynamic).toBe(false);
  });

  it('drops values it does not know', () => {
    expect(cleanPerf({ preset: 'insane', over: 5 })).toEqual(FRESH);
    expect(cleanPerf({ preset: 'custom', base: 'low', over: { scale: 9, fps: 30, mirror: 'x', junk: 1 } })).toEqual({ ...FRESH, preset: 'custom', base: 'low', over: { fps: 30 } });
  });
});

describe('device guess', () => {
  const desktop: Device = { cores: 12, memory: 8, mobile: false, gpu: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11)', maxTexture: 16384 };
  const phone: Device = { cores: 8, memory: 8, mobile: true, gpu: 'Adreno (TM) 650', maxTexture: 16384 };
  it.each([
    ['gaming desktop', desktop, 'ultra'],
    ['Mac', { ...desktop, cores: 8, memory: undefined, gpu: 'ANGLE (Apple, ANGLE Metal Renderer: Apple M2)' }, 'high'],
    ['office laptop with Intel UHD', { ...desktop, cores: 8, gpu: 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)' }, 'balanced'],
    ['old dual-core laptop', { ...desktop, cores: 2, memory: 4, gpu: 'Intel(R) HD Graphics 3000' }, 'low'],
    ['no graphics driver at all', { ...desktop, gpu: 'Google SwiftShader' }, 'lite'],
    ['flagship Android', { ...phone, gpu: 'Adreno (TM) 750' }, 'high'],
    ['good Android', phone, 'balanced'],
    ['budget Android', { ...phone, memory: 4, gpu: 'Mali-G57 MC2' }, 'low'],
    ['weak Android', { ...phone, memory: 2, gpu: 'Mali-G52' }, 'lite'],
    ['very old GPU with many cores', { ...phone, memory: 4, gpu: 'Mali-T720' }, 'lite'],
    ['small texture limit', { ...phone, maxTexture: 4096 }, 'lite'],
    ['iPhone, which hides its memory', { ...phone, cores: 6, memory: undefined, gpu: 'Apple GPU' }, 'balanced'],
    ['iPhone SE of 2016', { ...phone, cores: 2, memory: undefined, gpu: 'Apple GPU' }, 'lite'],
    ['phone that tells nothing', { cores: undefined, memory: undefined, mobile: true, gpu: '', maxTexture: 8192 }, 'low'],
    ['computer that tells nothing', { cores: undefined, memory: undefined, mobile: false, gpu: '', maxTexture: 16384 }, 'balanced'],
  ] as [string, Device, string][])('%s', (_, device, tier) => {
    expect(guessTier(device)).toBe(tier);
  });
});

describe('frame limit', () => {
  /** Frames let through in ten seconds on a screen with this refresh rate. */
  const run = (limit: number | 'max', hz: number): number => {
    const gate = new FrameGate();
    gate.limit = limit;
    let n = 0;
    for (let i = 0; i < hz * 10; i++) if (gate.pass((i * 1000) / hz)) n++;
    return n / 10;
  };
  it.each([
    [30, 60, 30],
    [30, 90, 30],
    [30, 120, 30],
    [60, 60, 60],
    // A screen that is a hair faster than 60 must not lose a frame every other second.
    [60, 60.06, 60],
    [60, 90, 60],
    [60, 144, 60],
    ['max', 144, 144],
  ] as [number | 'max', number, number][])('%s FPS on a %s Hz screen', (limit, hz, want) => {
    expect(Math.abs(run(limit, hz) - want)).toBeLessThan(1);
  });

  it('lets the next frame through at once after a reset', () => {
    const gate = new FrameGate();
    gate.limit = 30;
    gate.pass(0);
    expect(gate.pass(16)).toBe(false);
    gate.reset();
    expect(gate.pass(17)).toBe(true);
  });
});

describe('Auto finding its level', () => {
  it('goes down one notch at a time, remembers it, and stops at the bottom', () => {
    const first = stepDown(FRESH, 'ultra');
    expect(tierOf(first, 'ultra')).toBe('high');
    expect(tierOf(cleanPerf(JSON.parse(JSON.stringify(first))), 'ultra')).toBe('high');
    let p = first;
    for (let i = 0; i < 6; i++) p = stepDown(p, 'ultra');
    expect(tierOf(p, 'ultra')).toBe('lite');
  });

  it('may prove the first guess too modest, but only by one level', () => {
    const up = stepUp(FRESH, 'balanced');
    expect(tierOf(up, 'balanced')).toBe('high');
    // The same settings on a much weaker graphics chip.
    expect(tierOf({ ...FRESH, learned: 'ultra' }, 'low')).toBe('balanced');
    expect(tierOf(stepUp({ ...FRESH, learned: 'ultra' }, 'ultra'), 'ultra')).toBe('ultra');
  });

  it('gets a fresh start when Auto is chosen again', () => {
    expect(tierOf(pick(stepDown(FRESH, 'high'), 'auto'), 'high')).toBe('high');
  });
});
