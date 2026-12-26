import { stickerId } from '../stickers/custom';

/** Pictures that are too large to go with everything else. They travel in pieces, once somebody asks for them by name. */

/** Characters in one message. The backup path passes on messages of this size without trouble. */
export const PIECE = 30_000;
/** Largest picture as a data URL: about 330 KB. */
export const MAX_FILE = 450_000;
/** ms between two pieces on one line. The backup path drops what comes faster than ten a second. */
export const GAP = 130;
const MOST_WAITING = 24;

export interface FilePiece {
  id: string;
  /** Which piece, out of how many. n = 0: nobody has it. */
  i: number;
  n: number;
  data: string;
}

/** The name has to belong to the picture, so nobody can pass off another one. */
export const isFile = (id: unknown, data: unknown): data is string => typeof data === 'string' && data.length <= MAX_FILE && /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(data) && stickerId(data) === id;

export function cut(id: string, data: string): FilePiece[] {
  const n = Math.ceil(data.length / PIECE);
  return Array.from({ length: n }, (_, i) => ({ id, i, n, data: data.slice(i * PIECE, (i + 1) * PIECE) }));
}

/** Puts pieces together again. */
export class Parcels {
  private readonly open = new Map<string, (string | undefined)[]>();

  get waiting(): number {
    return this.open.size;
  }

  /** The whole picture with its last piece, null before that and for anything that does not add up. */
  take({ id, i, n, data }: FilePiece): { id: string; data: string } | null {
    if (typeof id !== 'string' || typeof data !== 'string' || data.length > PIECE) return null;
    if (!Number.isInteger(n) || !Number.isInteger(i) || n < 1 || n > Math.ceil(MAX_FILE / PIECE) || i < 0 || i >= n) return null;
    let parts = this.open.get(id);
    if (!parts || parts.length !== n) {
      parts = Array<string | undefined>(n).fill(undefined);
      this.open.delete(id);
      // The oldest one is the least likely to be finished.
      if (this.open.size >= MOST_WAITING) this.open.delete(this.open.keys().next().value!);
      this.open.set(id, parts);
    }
    parts[i] = data;
    if (parts.includes(undefined)) return null;
    this.open.delete(id);
    const whole = parts.join('');
    return isFile(id, whole) ? { id, data: whole } : null;
  }

  clear(): void {
    this.open.clear();
  }
}
