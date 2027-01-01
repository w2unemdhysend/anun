import { CUSTOM_LIMIT, isSticker, type CustomSticker } from '../stickers/custom';
import { cleanOwned } from './cosmetics';
import { cleanIdentity, type Identity } from './identity';
import { cleanProgress, type Progress } from './progress';

/** Largest picture accepted as an avatar, as a data URL. */
export const MAX_PICTURE = 40_000;
/** The same for a card back. It is taller and seen larger. */
export const MAX_COVER = 48_000;
const isImage = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v);
export const isPicture = (v: unknown): v is string => isImage(v, MAX_PICTURE);
export const isCover = (v: unknown): v is string => isImage(v, MAX_COVER);

/** A whole profile in one piece, as it is written to an .adun file. */
export interface Bundle {
  identity: Identity;
  progress: Progress;
  owned: string[];
  picture: string | null;
  /** The card back they made themselves. */
  cover: string | null;
  stickers: CustomSticker[];
}

const APP = 'adun.io/profile';
/** In files from before 2027. */
const FORMER = 'anun.io/profile';
const VERSION = 1;

export type BundleProblem = 'foreign' | 'damaged' | 'newer';
export class BundleError extends Error {
  constructor(readonly reason: BundleProblem) {
    super(reason);
  }
}

export const packProfile = (b: Bundle): string => JSON.stringify({ app: APP, v: VERSION, ...b });

export function unpackProfile(text: string): Bundle {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text) as Record<string, unknown>;
  } catch {
    // A cut-off backup still starts with our own mark.
    throw new BundleError(text.includes(APP) || text.includes(FORMER) ? 'damaged' : 'foreign');
  }
  if (!raw || typeof raw !== 'object' || (raw.app !== APP && raw.app !== FORMER)) throw new BundleError('foreign');
  if (typeof raw.v !== 'number' || raw.v > VERSION) throw new BundleError('newer');

  const picture = isPicture(raw.picture) ? raw.picture : null;
  const cover = isCover(raw.cover) ? raw.cover : null;
  const stickers = (Array.isArray(raw.stickers) ? (raw.stickers as Partial<CustomSticker>[]) : [])
    .filter((s) => s && isSticker(s.id, s.data))
    .slice(0, CUSTOM_LIMIT)
    .map((s) => ({ id: s.id!, name: String(s.name ?? '').slice(0, 40), data: s.data! }));
  const identity = cleanIdentity(raw.identity);
  if (identity.avatar === 'img' && !picture) identity.avatar = 'p0';
  if (!cover) identity.covers = identity.covers.map(() => false);
  identity.pins = identity.pins.map((p) => (p?.startsWith('~') && !stickers.some((s) => s.id === p) ? null : p));
  return { identity, progress: cleanProgress(raw.progress), owned: cleanOwned(raw.owned), picture, cover, stickers };
}
