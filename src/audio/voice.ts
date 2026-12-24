/**
 * People who shout "ANUN!". Every voice is three short recordings in public/voices, fetched only for those who sit at the
 * table or are tried on in the shop. Nothing here touches Web Audio, so it can be tested.
 */

export const VOICE_IDS = ['ring', 'crowd', 'kid', 'granny', 'sport', 'diva', 'giant', 'pal'] as const;
export type VoiceId = (typeof VOICE_IDS)[number];
export const isVoice = (id: string): id is VoiceId => (VOICE_IDS as readonly string[]).includes(id);

/** Three takes of each, so nobody shouts exactly the same way twice. */
export const TAKES = [1, 2, 3] as const;
export const fileOf = (id: VoiceId, take: number): string => `voices/${id}-${take}.mp3`;
/** Speed of one shout: a hair faster or slower each time, as with anybody who says a thing again. */
export const paceOf = (roll = Math.random()): number => 0.975 + roll * 0.05;

/** Keeps what `load` brings and hands the takes out in turn. A file that did not come is simply not there: nothing here ever throws. */
export class Voices<Sound> {
  private readonly here = new Map<string, Sound>();
  private readonly coming = new Map<string, Promise<void>>();
  private readonly turn = new Map<VoiceId, number>();

  constructor(private readonly load: (url: string) => Promise<Sound>) {}

  /** Sends for the takes that are neither here nor on the way. Settles when the first one can be played, or when none came. */
  prepare(id: VoiceId): Promise<void> {
    return Promise.any(TAKES.map((take) => this.bring(fileOf(id, take)))).catch(() => undefined);
  }

  /** The next take that is here, if any is: never the one that was heard last, unless it is the only one. */
  next(id: VoiceId): Sound | undefined {
    const from = this.turn.get(id) ?? 0;
    for (let i = 0; i < TAKES.length; i++) {
      const k = (from + i) % TAKES.length;
      const sound = this.here.get(fileOf(id, TAKES[k]!));
      if (sound === undefined) continue;
      this.turn.set(id, k + 1);
      return sound;
    }
    return undefined;
  }

  /** The same, but gives the files a moment to arrive. */
  async soon(id: VoiceId, ms: number): Promise<Sound | undefined> {
    const coming = this.prepare(id);
    const late = new Promise<void>((done) => setTimeout(done, ms));
    await Promise.race([coming, late]);
    return this.next(id);
  }

  private bring(file: string): Promise<void> {
    if (this.here.has(file)) return Promise.resolve();
    let job = this.coming.get(file);
    if (!job) {
      // Whatever goes wrong, the next one who needs the file may ask for it again.
      job = (async () => void this.here.set(file, await this.load(`${import.meta.env.BASE_URL}${file}`)))().finally(() => this.coming.delete(file));
      this.coming.set(file, job);
    }
    return job;
  }
}
