import { Parcels, type FilePiece } from '../net/files';

/** How often a picture is asked for before it counts as lost, and how long each answer may take. */
const TRIES = 3;
const PATIENCE = 9000;

/**
 * Large pictures by name: from this browser if they are the player's own, otherwise from the host of the room.
 * What came from the room is forgotten together with it.
 */
class Files {
  /** Where the player's own pictures are kept. Filled in by whoever keeps them. */
  own: (id: string) => Promise<string | null> = async () => null;
  /** Asks the host. Filled in by the session. */
  ask: (id: string) => void = () => {};
  private readonly got = new Map<string, string>();
  private readonly parcels = new Parcels();
  private readonly waiting = new Map<string, { job: Promise<string | null>; done: (data: string | null) => void }>();

  /** Only what is in this browser: the answer for guests who ask the host. */
  async here(id: string): Promise<string | null> {
    return this.got.get(id) ?? (await this.own(id).catch(() => null));
  }

  async get(id: string): Promise<string | null> {
    const mine = await this.here(id);
    if (mine) return mine;
    const old = this.waiting.get(id);
    if (old) return old.job;
    let done: (data: string | null) => void = () => {};
    let tries = 0;
    const job = new Promise<string | null>((resolve) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      done = (data) => {
        clearTimeout(timer);
        this.waiting.delete(id);
        resolve(data);
      };
      const ask = (): void => {
        if (tries++ >= TRIES) return done(null);
        this.ask(id);
        timer = setTimeout(ask, PATIENCE);
      };
      ask();
    });
    this.waiting.set(id, { job, done });
    return job;
  }

  take(piece: FilePiece): void {
    if (piece.n === 0) return this.waiting.get(piece.id)?.done(null);
    const whole = this.parcels.take(piece);
    if (!whole) return;
    this.got.set(whole.id, whole.data);
    this.waiting.get(whole.id)?.done(whole.data);
  }

  clear(): void {
    this.got.clear();
    this.parcels.clear();
    for (const { done } of [...this.waiting.values()]) done(null);
  }
}

export const files = new Files();
