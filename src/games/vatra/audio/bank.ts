import { INSTRUMENTS, type InstrumentId } from './instruments';
import { finish, Kit, level, seamless } from './kit';
import { BEAMS, RECIPES, type BeamElement, type EffectId } from './recipes';

/** Everything here is dark, so half of the usual rates is enough. It halves the memory as well. */
const RATE = { instrument: 24000, effect: 32000 };
/** Some old browsers only draw offline at the usual rates. */
const USUAL = 44100;
/** Cut off at the start of a loop, until the filters have settled. */
export const LEAD = 0.5;

/** What the menu needs comes first, then what one hears in a fight, then the rest of the orchestra, and at the end what a night begins without. */
const FIRST: readonly InstrumentId[] = ['fire', 'string', 'drone', 'bell'];
const THEN: readonly InstrumentId[] = ['oohLow', 'oohHigh', 'drum', 'bow', 'tom', 'aahLow', 'aahHigh', 'brass'];
const LATE: readonly EffectId[] = [
  ...(['horn', 'roar', 'dawn', 'dusk'] as const),
  ...(['breakdown', 'steam', 'freeze', 'arcs', 'vortex', 'collapse', 'well', 'rage', 'guardSet', 'guardShot', 'snare', 'kick'] as const),
  ...(['amphora', 'chest', 'spore', 'bounce', 'gust', 'anvil', 'shrine', 'path', 'thunderFar'] as const),
  ...(['findMagic', 'findRare', 'findBest', 'cardPlus', 'cardReverse', 'cardSkip', 'cardWild'] as const),
];

export async function render(seed: number, channels: number, seconds: number, rate: number, draw: (k: Kit) => void): Promise<AudioBuffer> {
  let ctx: OfflineAudioContext;
  try {
    ctx = new OfflineAudioContext(channels, Math.ceil(seconds * rate), rate);
  } catch {
    ctx = new OfflineAudioContext(channels, Math.ceil(seconds * USUAL), USUAL);
  }
  // Nothing below hearing: it would only push the speakers around.
  const floor = ctx.createBiquadFilter();
  floor.type = 'highpass';
  floor.frequency.value = 28;
  floor.connect(ctx.destination);
  draw(new Kit(ctx, floor, seed));
  return ctx.startRendering();
}

export async function drawInstrument(id: InstrumentId): Promise<AudioBuffer> {
  const { seconds, loop, loud, draw } = INSTRUMENTS[id];
  const long = seconds + (loop ? LEAD : 0);
  const take = await render(id.length * 31 + seconds, 2, long, RATE.instrument, (k) => draw(k, long));
  return loop ? level(seamless(take, LEAD, loop), loud, 0.4) : level(finish(take, 0.2), loud);
}

export async function drawEffect(id: EffectId, take: number): Promise<AudioBuffer> {
  const { seconds, loud, draw } = RECIPES[id];
  const seed = [...id].reduce((n, c) => (n * 33 + c.charCodeAt(0)) >>> 0, take + 1);
  return level(finish(await render(seed, 1, seconds, RATE.effect, (k) => draw(k, take)), Math.min(0.06, seconds * 0.12)), loud);
}

export async function drawBeam(el: BeamElement): Promise<AudioBuffer> {
  const { seconds, loop, loud, draw } = BEAMS[el];
  const long = seconds + LEAD;
  return level(seamless(await render(el.length * 57 + el.charCodeAt(0), 1, long, RATE.effect, (k) => draw(k, long, seconds - loop)), LEAD, loop), loud);
}

/** Preparing a sound takes the page a few milliseconds. In between there is room for a frame of the picture. */
export const breathe = (): Promise<void> => new Promise((done) => setTimeout(done, 16));

/** Every sound of the game, drawn once when the cartridge starts. Whatever is not ready yet is simply not heard. */
export class Bank {
  private readonly instruments = new Map<InstrumentId, AudioBuffer>();
  private readonly effects = new Map<EffectId, AudioBuffer[]>();
  private readonly beams = new Map<BeamElement, AudioBuffer>();
  private readonly turn = new Map<EffectId, number>();
  private closed = false;

  /** One after the other, so that a weak phone still has room for the picture. The drawing itself happens beside the page. */
  async fill(): Promise<void> {
    for (const id of FIRST) await this.instrument(id);
    const names = Object.keys(RECIPES) as EffectId[];
    const rank = (id: EffectId): number => (id.startsWith('ui') ? 0 : LATE.includes(id) ? 2 : 1);
    for (const r of [0, 1]) for (const id of names) if (rank(id) === r) await this.effect(id, 0);
    for (const id of THEN) await this.instrument(id);
    for (const el of Object.keys(BEAMS) as BeamElement[]) await this.held(el);
    for (const id of LATE) await this.effect(id, 0);
    for (const id of names) for (let take = 1; take < (RECIPES[id].takes ?? 1); take++) await this.effect(id, take);
  }

  voice(id: InstrumentId): AudioBuffer | undefined {
    return this.instruments.get(id);
  }

  /** The loop of a beam. */
  beam(el: BeamElement): AudioBuffer | undefined {
    return this.beams.get(el);
  }

  /** The takes of an effect come in turn, with a skip now and then: never the same one twice in a row. */
  sound(id: EffectId): AudioBuffer | undefined {
    const takes = this.effects.get(id);
    if (!takes) return undefined;
    const i = ((this.turn.get(id) ?? 0) + 1 + (takes.length > 2 && Math.random() < 0.4 ? 1 : 0)) % takes.length;
    this.turn.set(id, i);
    return takes[i];
  }

  close(): void {
    this.closed = true;
    this.instruments.clear();
    this.effects.clear();
    this.beams.clear();
  }

  private async instrument(id: InstrumentId): Promise<void> {
    if (this.closed) return;
    const made = await drawInstrument(id).catch(() => null);
    if (made && !this.closed) this.instruments.set(id, made);
    await breathe();
  }

  private async held(el: BeamElement): Promise<void> {
    if (this.closed) return;
    const made = await drawBeam(el).catch(() => null);
    if (made && !this.closed) this.beams.set(el, made);
    await breathe();
  }

  private async effect(id: EffectId, take: number): Promise<void> {
    if (this.closed) return;
    const made = await drawEffect(id, take).catch(() => null);
    if (made && !this.closed) this.effects.set(id, [...(this.effects.get(id) ?? []), made]);
    await breathe();
  }
}
