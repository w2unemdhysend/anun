import { describe, expect, it } from 'vitest';
import { guessTier, type Device } from './device';
import { FrameGate, FrameGuard } from './pace';
import { cleanPerf, FRESH, pick, planOf, stepDown, tierOf, TIERS, tune } from './tiers';

describe('presets', () => {
  it('asks for less at every step down', () => {
    const plans = TIERS.map((tier) => planOf(pick(FRESH, tier), 'high'));
    const ratio = plans.map((p) => (p.scale === 'native' ? 2 : p.scale));
    for (const cost of [ratio, plans.map((p) => p.stickers), plans.map((p) => p.particles), plans.map((p) => p.shadow), plans.map((p) => p.cell)]) {
      expect(cost).toEqual([...cost].sort((a, b) => a - b));
    }
  });

  it('strips Ultra-Lite to the bone and keeps it at a steady 30', () => {
    expect(planOf(pick(FRESH, 'lite'), 'high')).toMatchObject({ tier: 'lite', scale: 0.75, fps: 30, mirror: 'off', ambience: 'off', glass: false, shadow: 0, particles: 0, shards: 0, stickers: 8 });
  });

  it('gives High everything', () => {
    expect(planOf(pick(FRESH, 'high'), 'lite')).toMatchObject({ tier: 'high', scale: 'native', fps: 'max', mirror: 'full', ambience: 'full', glass: true, stickers: 30 });
  });

  it('cuts card textures to a quarter between High and the two light presets', () => {
    const area = (tier: 'high' | 'low' | 'lite'): number => planOf(pick(FRESH, tier), 'high').cell ** 2;
    expect(area('low') / area('high')).toBe(0.25);
    expect(area('lite') / area('high')).toBe(0.25);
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
    expect(planOf(custom, 'lite')).toMatchObject({ tier: 'balanced', mirror: 'off', scale: 1.5 });
  });

  it('collects several overrides, and a preset clears them all', () => {
    const custom = tune(tune(pick(FRESH, 'low'), 'high', { fps: 30 }), 'high', { ambience: 'full' });
    expect(planOf(custom, 'high')).toMatchObject({ fps: 30, ambience: 'full', particles: 1100 });
    expect(planOf(pick(custom, 'low'), 'high')).toEqual(planOf(pick(FRESH, 'low'), 'high'));
  });

  it('lets blurred glass bring a see-through lobby back', () => {
    expect(planOf(pick(FRESH, 'low'), 'high').solid).toBe(true);
    expect(planOf(tune(pick(FRESH, 'low'), 'high', { glass: true }), 'high').solid).toBe(false);
  });

  it('keeps the FPS counter on while presets are compared', () => {
    expect(pick({ ...FRESH, meter: true }, 'high').meter).toBe(true);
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

  it('drops values it does not know', () => {
    expect(cleanPerf({ preset: 'insane', over: 5 })).toEqual(FRESH);
    expect(cleanPerf({ preset: 'custom', base: 'low', over: { scale: 9, fps: 30, mirror: 'x', junk: 1 } })).toEqual({ ...FRESH, preset: 'custom', base: 'low', over: { fps: 30 } });
  });
});

describe('device guess', () => {
  const desktop: Device = { cores: 12, memory: 8, mobile: false, gpu: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11)', maxTexture: 16384 };
  const phone: Device = { cores: 8, memory: 8, mobile: true, gpu: 'Adreno (TM) 650', maxTexture: 16384 };
  it.each([
    ['gaming desktop', desktop, 'high'],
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

describe('frame guard', () => {
  /** Verdicts while the game runs at this rate for some seconds. */
  const feed = (guard: FrameGuard, fps: number, seconds: number): string[] => {
    const out: string[] = [];
    for (let i = 0; i < fps * seconds; i++) {
      const v = guard.sample(1000 / fps);
      if (v !== 'fine') out.push(v);
    }
    return out;
  };

  it('stays quiet at a steady 30', () => {
    expect(feed(new FrameGuard(), 30, 9)).toEqual([]);
    expect(feed(new FrameGuard(), 60, 60)).toEqual([]);
  });

  it('acts once after several bad seconds in a row', () => {
    const guard = new FrameGuard();
    expect(feed(guard, 15, 3)).toEqual([]);
    expect(feed(guard, 15, 2)).toEqual(['stutter']);
  });

  it('forgives a short dip', () => {
    const guard = new FrameGuard();
    for (let i = 0; i < 10; i++) {
      expect(feed(guard, 15, 2)).toEqual([]);
      expect(feed(guard, 60, 2)).toEqual([]);
    }
  });

  it('gives a new setting time to settle before judging it', () => {
    const guard = new FrameGuard();
    expect(feed(guard, 15, 5)).toEqual(['stutter']);
    expect(feed(guard, 15, 5)).toEqual([]);
    expect(feed(guard, 15, 4)).toEqual(['stutter']);
  });

  it('notices a dull, never quite smooth picture after a longer while', () => {
    expect(feed(new FrameGuard(), 32, 14)).toEqual(['dull']);
  });

  it('does not count a pause as slowness', () => {
    const guard = new FrameGuard();
    for (let i = 0; i < 20; i++) expect(guard.sample(5000)).toBe('fine');
  });
});

describe('Auto easing off', () => {
  it('goes down one notch at a time, remembers it, and stops at the bottom', () => {
    const first = stepDown(FRESH, 'high');
    expect(tierOf(first, 'high')).toBe('balanced');
    expect(tierOf(cleanPerf(JSON.parse(JSON.stringify(first))), 'high')).toBe('balanced');
    const floor = stepDown(stepDown(stepDown(first, 'high'), 'high'), 'high');
    expect(tierOf(floor, 'high')).toBe('lite');
  });

  it('gets a fresh start when Auto is chosen again', () => {
    expect(tierOf(pick(stepDown(FRESH, 'high'), 'auto'), 'high')).toBe('high');
  });
});
