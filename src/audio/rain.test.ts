import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LEAD, LOOPS, mixOf, Rainfall } from './rain';

const PUBLIC = resolve(import.meta.dirname, '../../public');

/** Reads an MP3 (MPEG 1) frame by frame: how long it plays, in how many channels, and whether it is whole. */
function mp3(bytes: Uint8Array): { seconds: number; channels: number; whole: boolean } {
  const KBITS = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
  let [at, seconds, channels] = [0, 0, 0];
  while (at + 4 <= bytes.length && bytes[at] === 0xff && (bytes[at + 1]! & 0xfe) === 0xfa) {
    const rate = [44100, 48000, 32000][(bytes[at + 2]! >> 2) & 3]!;
    channels = bytes[at + 3]! >> 6 === 3 ? 1 : 2;
    seconds += 1152 / rate;
    at += Math.floor((144000 * KBITS[bytes[at + 2]! >> 4]!) / rate) + ((bytes[at + 2]! >> 1) & 1);
  }
  return { seconds, channels, whole: at === bytes.length };
}

describe('the loops of rain', () => {
  const files = LOOPS.map(({ file }) => readFileSync(resolve(PUBLIC, file)));

  it('are whole, in stereo, and long enough to run over both ends of the loop', () => {
    LOOPS.forEach(({ seconds }, i) => {
      const made = mp3(files[i]!);
      expect(made.whole).toBe(true);
      expect(made.channels).toBe(2);
      expect(made.seconds).toBeGreaterThanOrEqual(seconds + 2 * LEAD);
      expect(made.seconds).toBeLessThan(seconds + 2 * LEAD + 0.2);
    });
  });

  it('are small enough to fetch on a phone', () => {
    expect(files.reduce((sum, f) => sum + f.length, 0)).toBeLessThan(470_000);
  });

  it('take minutes to fall into step again', () => {
    const [a, b] = LOOPS.map((l) => l.seconds);
    let both = a!;
    while (both % b!) both += a!;
    expect(both).toBeGreaterThan(180);
  });

  it('come without strays', () => {
    expect(readdirSync(resolve(PUBLIC, 'rain')).map((f) => `rain/${f}`).sort()).toEqual(LOOPS.map((l) => l.file).sort());
  });
});

describe('how much is heard of each', () => {
  const loud = (k: number) => Math.hypot(...mixOf(k));

  it('goes from the soft one to the heavy one', () => {
    const shares = [0.58, 0.7, 0.8, 0.9, 1].map((k) => mixOf(k)[1] / loud(k));
    expect(shares[0]).toBeCloseTo(0);
    expect(shares.at(-1)).toBeCloseTo(1);
    for (let i = 1; i < shares.length; i++) expect(shares[i]!).toBeGreaterThan(shares[i - 1]!);
  });

  it('is louder the harder it rains, without a step or a dip', () => {
    for (let k = 0; k < 1; k += 0.01) {
      expect(loud(k + 0.01)).toBeGreaterThan(loud(k));
      expect(loud(k + 0.01) - loud(k)).toBeLessThan(0.01);
    }
  });

  it('is nothing when it is dry, and never runs away', () => {
    expect(loud(0)).toBe(0);
    expect(mixOf(-1)).toEqual(mixOf(0));
    expect(mixOf(7)).toEqual(mixOf(1));
  });
});

describe('playing it', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  /** A mixer without sound that writes down what it is asked for. */
  function desk() {
    const started: { stop: ReturnType<typeof vi.fn>; loopStart: number; loopEnd: number; from: number }[] = [];
    const node = () => ({ context: ctx, connect: (to: unknown) => to, disconnect: vi.fn(), gain: { value: 0, setTargetAtTime: vi.fn() } });
    const ctx: AudioContext = {
      currentTime: 0,
      createGain: node,
      createBufferSource: () => {
        const source = { ...node(), stop: vi.fn(), loopStart: 0, loopEnd: 0, from: 0, start: (_: number, from: number) => void (started.push(source), (source.from = from)) };
        return source;
      },
    } as unknown as AudioContext;
    let ready = false;
    const waiting: ((ctx: AudioContext) => void)[] = [];
    const table = {
      audible: { music: true, sfx: true, voice: true },
      sfx: {} as GainNode,
      whenReady: (f: (ctx: AudioContext) => void) => void (ready ? f(ctx) : waiting.push(f)),
    };
    const touch = () => {
      ready = true;
      for (const f of waiting.splice(0)) f(ctx);
    };
    const answers: { yes(): void; no(): void }[] = [];
    const load = vi.fn(() => new Promise<AudioBuffer[]>((yes, no) => answers.push({ yes: () => yes(LOOPS.map(() => ({}) as AudioBuffer)), no: () => no(new Error('offline')) })));
    return { table, touch, load, answers, started, rain: new Rainfall(table, load) };
  }
  const pass = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

  it('asks for nothing before the player has touched the page', async () => {
    const { rain, load, touch } = desk();
    rain.play(true, () => 1);
    await pass(5000);
    expect(load).not.toHaveBeenCalled();
    touch();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('asks for nothing where it does not rain', async () => {
    const { rain, load, touch } = desk();
    rain.play(true, () => 1);
    rain.play(false, () => 1);
    touch();
    await pass(5000);
    expect(load).not.toHaveBeenCalled();
  });

  it('asks for nothing while effects are off, and comes as soon as they are on', async () => {
    const { rain, load, touch, table } = desk();
    table.audible.sfx = false;
    touch();
    rain.play(true, () => 1);
    await pass(5000);
    expect(load).not.toHaveBeenCalled();
    table.audible.sfx = true;
    await pass(1000);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('fetches the loops once, however often the arena is changed', async () => {
    const { rain, load, touch, answers, started } = desk();
    touch();
    rain.play(true, () => 1);
    rain.play(false, () => 1);
    rain.play(true, () => 1);
    await pass(1000);
    answers[0]!.yes();
    await pass();
    expect(started).toHaveLength(2);
    rain.play(false, () => 1);
    rain.play(true, () => 1);
    await pass(1000);
    expect(started).toHaveLength(4);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('starts each loop somewhere inside its ring', async () => {
    const { rain, touch, answers, started } = desk();
    touch();
    rain.play(true, () => 1);
    answers[0]!.yes();
    await pass();
    started.forEach((s, i) => {
      expect(s.loopStart).toBe(LEAD);
      expect(s.loopEnd).toBeCloseTo(LEAD + LOOPS[i]!.seconds);
      expect(s.from).toBeGreaterThanOrEqual(s.loopStart);
      expect(s.from).toBeLessThan(s.loopEnd);
    });
  });

  it('stays quiet when the arena was left while the loops were on their way', async () => {
    const { rain, touch, answers, started } = desk();
    touch();
    rain.play(true, () => 1);
    rain.play(false, () => 1);
    answers[0]!.yes();
    await pass(5000);
    expect(started).toHaveLength(0);
  });

  it('stops what it has started, but not at once', async () => {
    const { rain, touch, answers, started } = desk();
    touch();
    rain.play(true, () => 1);
    answers[0]!.yes();
    await pass(1000);
    rain.play(false, () => 1);
    for (const s of started) expect(s.stop.mock.calls[0]![0]).toBeGreaterThan(1);
  });

  it('is simply quiet when the loops do not come, and tries again next time', async () => {
    const { rain, load, touch, answers, started } = desk();
    touch();
    rain.play(true, () => 1);
    answers[0]!.no();
    await pass(10000);
    expect(started).toHaveLength(0);
    expect(load).toHaveBeenCalledTimes(1);
    rain.play(false, () => 1);
    rain.play(true, () => 1);
    answers[1]!.yes();
    await pass();
    expect(started).toHaveLength(2);
  });
});
