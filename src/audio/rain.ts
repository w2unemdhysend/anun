import { mixer } from './mixer';

/**
 * Rain around a table under an awning. Two loops, soft and heavy, worked out drop by drop beforehand (tools/rain/make.py) and
 * fetched only where it rains and can be heard. Until they are here, or if they never come, it is quiet.
 */

/** Different lengths, so that together they take minutes to repeat. */
export const LOOPS = [
  { file: 'rain/soft.mp3', seconds: 17 },
  { file: 'rain/heavy.mp3', seconds: 13 },
] as const;
/** Both ends of a file hold this much of the loop twice: every browser cuts the start of an MP3 in its own way. */
export const LEAD = 0.1;

/** Volume of the soft and of the heavy loop, for rain of this force, 0..1. The weather never goes below 0.58. */
export function mixOf(force: number): [soft: number, heavy: number] {
  const k = Math.min(1, Math.max(0, force));
  const turn = (Math.max(0, (k - 0.58) / 0.42) * Math.PI) / 2;
  // Well under the music. The sum of the two only follows the force, whichever is heard more.
  const loud = 0.25 * k ** 1.25;
  return [loud * Math.cos(turn), loud * Math.sin(turn)];
}

async function fetchLoops(ctx: AudioContext): Promise<AudioBuffer[]> {
  return Promise.all(
    LOOPS.map(async ({ file }) => {
      const reply = await fetch(`${import.meta.env.BASE_URL}${file}`);
      if (!reply.ok) throw new Error(`${file}: ${reply.status}`);
      return ctx.decodeAudioData(await reply.arrayBuffer());
    }),
  );
}

export class Rainfall {
  private wanted = false;
  private force = (): number => 0;
  private loops: AudioBuffer[] | null = null;
  private coming = false;
  private refused = false;
  private now: { parts: { source: AudioBufferSourceNode; gain: GainNode }[]; out: GainNode } | null = null;
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(
    private readonly desk: Pick<typeof mixer, 'whenReady' | 'audible' | 'sfx'> = mixer,
    private readonly load = fetchLoops,
  ) {}

  /** `force` tells how hard it rains right now, 0..1. Safe to call before the first click. */
  play(on: boolean, force: () => number): void {
    if (on === this.wanted) return;
    this.wanted = on;
    if (!on) return this.stop();
    this.force = force;
    this.refused = false;
    this.desk.whenReady((ctx) => {
      if (!this.wanted || this.timer) return;
      this.timer = setInterval(() => this.tend(ctx), 400);
      this.tend(ctx);
    });
  }

  /** Fetches, starts or follows the weather, whichever is next. */
  private tend(ctx: AudioContext): void {
    if (this.now) this.follow(ctx);
    else if (this.loops) this.start(ctx, this.loops);
    else if (!this.coming && !this.refused && this.desk.audible.sfx) void this.bring(ctx);
  }

  private async bring(ctx: AudioContext): Promise<void> {
    this.coming = true;
    try {
      this.loops = await this.load(ctx);
      if (this.timer) this.tend(ctx);
    } catch {
      // The next visit to this arena may ask again.
      this.refused = true;
    } finally {
      this.coming = false;
    }
  }

  private start(ctx: AudioContext, loops: AudioBuffer[]): void {
    const out = ctx.createGain();
    out.gain.value = 0;
    out.gain.setTargetAtTime(1, ctx.currentTime, 1.2);
    out.connect(this.desk.sfx);
    const mix = mixOf(this.force());
    const parts = loops.map((buffer, i) => {
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = LEAD;
      source.loopEnd = LEAD + LOOPS[i]!.seconds;
      gain.gain.value = mix[i]!;
      source.connect(gain).connect(out);
      source.start(0, LEAD + Math.random() * LOOPS[i]!.seconds);
      return { source, gain };
    });
    this.now = { parts, out };
  }

  private follow(ctx: AudioContext): void {
    const mix = mixOf(this.force());
    this.now!.parts.forEach(({ gain }, i) => gain.gain.setTargetAtTime(mix[i]!, ctx.currentTime, 0.9));
  }

  private stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
    const { now } = this;
    this.now = null;
    if (!now) return;
    const t = now.out.context.currentTime;
    now.out.gain.setTargetAtTime(0, t, 0.4);
    for (const { source } of now.parts) source.stop(t + 2.5);
    now.parts[0]!.source.onended = () => now.out.disconnect();
  }
}

export const rainfall = new Rainfall();
