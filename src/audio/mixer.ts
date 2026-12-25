/** The desk every sound goes through: one Web Audio context, a bus each for music, effects and shouts, a shared room and a limiter. */
class Mixer {
  ctx: AudioContext | null = null;
  music!: GainNode;
  sfx!: GainNode;
  /** Whoever shouts "ANUN!". */
  voice!: GainNode;
  /** Send into the small synthetic room that gives everything the same space. */
  room!: GainNode;
  /** The same room for music, so that turning effects down never dries the music out. */
  hall!: GainNode;
  /** And for the shouts. */
  booth!: GainNode;
  noise!: AudioBuffer;
  private level = { music: 0, sfx: 0, voice: 0 };
  private readonly waiting: ((ctx: AudioContext) => void)[] = [];

  /** Browsers only allow sound after a gesture; call from the first click or key press. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && !document.hidden) void this.ctx.resume();
      return;
    }
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    this.ctx = ctx;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.ratio.value = 7;
    limiter.attack.value = 0.003;
    limiter.connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.music = ctx.createGain();
    this.voice = ctx.createGain();
    this.sfx.gain.value = this.music.gain.value = this.voice.gain.value = 0;
    this.sfx.connect(limiter);
    this.voice.connect(limiter);
    this.music.connect(limiter);

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    const space = (seconds: number, fall: number, send: number, out: AudioNode): GainNode => {
      const ir = ctx.createBuffer(2, ctx.sampleRate * seconds, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const b = ir.getChannelData(ch);
        for (let i = 0; i < b.length; i++) b[i] = (Math.random() * 2 - 1) * (1 - i / b.length) ** fall;
      }
      const verb = ctx.createConvolver();
      verb.buffer = ir;
      const gain = ctx.createGain();
      gain.gain.value = send;
      gain.connect(verb).connect(out);
      return gain;
    };
    this.room = space(0.9, 3.4, 0.2, this.sfx);
    this.hall = space(1.6, 2.6, 0.32, this.music);
    this.booth = space(0.9, 3.4, 0.2, this.voice);
    this.apply(0.02);
    // A hidden tab keeps quiet and costs nothing.
    document.addEventListener('visibilitychange', () => void (document.hidden ? ctx.suspend() : ctx.resume()));
    for (const f of this.waiting.splice(0)) f(ctx);
  }

  /** Runs now, or as soon as the player has touched the page. */
  whenReady(f: (ctx: AudioContext) => void): void {
    if (this.ctx) f(this.ctx);
    else this.waiting.push(f);
  }

  /** Slider positions, 0..1. Zero is silence. */
  set(music: number, sfx: number, voice: number): void {
    this.level = { music, sfx, voice };
    this.apply(0.03);
  }

  get audible(): { music: boolean; sfx: boolean; voice: boolean } {
    const on = !!this.ctx && this.ctx.state === 'running' && !document.hidden;
    return { music: on && this.level.music > 0, sfx: on && this.level.sfx > 0, voice: on && this.level.voice > 0 };
  }

  private apply(ease: number): void {
    if (!this.ctx) return;
    // The square-ish curve makes the middle of the slider sound like half.
    this.sfx.gain.setTargetAtTime(this.level.sfx ** 1.6, this.ctx.currentTime, ease);
    this.music.gain.setTargetAtTime(this.level.music ** 1.6, this.ctx.currentTime, ease);
    this.voice.gain.setTargetAtTime(this.level.voice ** 1.6, this.ctx.currentTime, ease);
  }

  /** Steps the music back for a moment, so a shout at the table is heard over it. */
  duck(seconds: number): void {
    if (!this.ctx || !this.level.music) return;
    const full = this.level.music ** 1.6;
    const now = this.ctx.currentTime;
    this.music.gain.cancelScheduledValues(now);
    this.music.gain.setTargetAtTime(full * 0.3, now, 0.04);
    this.music.gain.setTargetAtTime(full, now + seconds, 0.35);
  }
}

export const mixer = new Mixer();
