import { drawText, type Pen } from './letters';
import { sheetOf, type Meme, type TemplateInfo } from './meme';
import { isSeen, poseAt } from './motion';

export type { Pen } from './letters';

/** Draws a template's picture from (0, 0) to (w, h) of its TemplateInfo. t is the moment of the loop, 0..1. */
export interface Draw {
  (g: Pen, t: number): void;
  /** Only for films: they have a clock of their own, and t is not asked. */
  film?: Film;
}

export interface Film {
  /** The moment that can be seen now, 0..1. */
  now(): number;
  /** Stops at a moment, and says when it can be seen. null: goes on. */
  hold(t: number | null, there?: () => void): void;
}

export interface Paint {
  meme: Meme;
  info: Pick<TemplateInfo, 'w' | 'h'>;
  /** null while the picture is still on its way. */
  draw: Draw | null;
  t: number;
  /** Width of the whole sheet in the pen's present units. */
  width: number;
  /** Which pieces of text to leave out: the editor draws the one in hand by itself. */
  skip?: (i: number) => boolean;
  /** Only this moment will be seen, so words that come later are shown as well. */
  all?: boolean;
  /** The editor shows the piece in hand even at a moment when it cannot be seen, but faintly. */
  faint?: number;
}

/** The one way a meme is ever drawn: in the editor, on the big screen, in a file. */
export function paintMeme(g: Pen, { meme, info, draw, t, width, skip, all = false, faint = -1 }: Paint): void {
  const sheet = sheetOf(meme.sheet, info);
  const { at } = sheet;
  g.save();
  g.scale(width / sheet.w, width / sheet.w);
  if (meme.sheet !== 'over') {
    g.fillStyle = meme.sheet === 'poster' ? '#0e0b0f' : '#ffffff';
    g.fillRect(0, 0, sheet.w, sheet.h);
  }
  if (meme.sheet === 'poster') {
    g.strokeStyle = '#ffffff';
    g.lineWidth = sheet.w * 0.004;
    const gap = sheet.w * 0.012;
    g.strokeRect(at.x - gap, at.y - gap, at.w + gap * 2, at.h + gap * 2);
  }
  g.save();
  g.translate(at.x, at.y);
  g.beginPath();
  g.rect(0, 0, at.w, at.h);
  g.clip();
  if (draw) draw(g, t);
  else {
    g.fillStyle = '#3a2a30';
    g.fillRect(0, 0, at.w, at.h);
  }
  g.restore();
  meme.boxes.forEach((box, i) => {
    if (skip?.(i)) return;
    const pose = poseAt(box, t, all || i === faint);
    if (!pose) return;
    g.globalAlpha = i === faint && !isSeen(box, t) ? 0.35 : 1;
    drawText(g, pose, sheet.w, sheet.h);
  });
  g.restore();
}
