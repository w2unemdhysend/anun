import { cleanBox, MAX_BOXES, SHEETS, type Meme, type OwnTemplate } from '../../meme';
import { add, openPlaces, startPieces, type Piece, type Work } from './pieces';

/** Whose draft it is: the phase alone is not enough, because every match begins with the same one. */
export interface DraftOf {
  room: string;
  key: string;
  /** The first picture that was dealt. */
  deal: string;
}
/** So many pieces of text are left to whoever goes on with a meme. */
export const RELAY_SPARE = 3;

export const writeDraft = (of: DraftOf, meme: Meme): string => JSON.stringify({ ...of, meme });

export function readDraft(text: string | null, of: DraftOf, offers: readonly string[]): Work | null {
  try {
    const raw = JSON.parse(text ?? '') as DraftOf & { meme: Work };
    const m = raw.meme;
    if (raw.room !== of.room || raw.key !== of.key || raw.deal !== of.deal || !offers.includes(m.tpl) || !SHEETS.includes(m.sheet)) return null;
    const boxes = m.boxes.slice(0, MAX_BOXES).flatMap((b): Piece[] => {
      const box = cleanBox(b);
      return box ? [{ ...box, ...(b.of && { of: b.of }), ...(b.room !== undefined && { room: b.room }), ...(b.most !== undefined && { most: b.most }), ...(b.own && { own: true as const }) }] : [];
    });
    return { tpl: m.tpl, sheet: m.sheet, boxes };
  } catch {
    return null;
  }
}

/** The empty places of a picture, after whatever somebody else has already written on it. */
export function firstDraft(info: OwnTemplate, base?: Meme): Work {
  const own = base ? openPlaces(info, base) : startPieces(info, 'over');
  const work: Work = { tpl: info.id, sheet: base?.sheet ?? 'over', boxes: [...(base?.boxes ?? []), ...own].slice(0, MAX_BOXES) };
  return own.length ? work : (add(work, info, MAX_BOXES, base?.boxes.length)?.work ?? work);
}
