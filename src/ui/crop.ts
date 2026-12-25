/**
 * The maths of the picture editor: which part of a picture fills a mask. The mask stands still and the picture moves,
 * turns and grows under it. No browser needed. Points on the mask count from its middle.
 */
export interface Size {
  readonly w: number;
  readonly h: number;
}
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** What the player has asked for. `settle` says what of it can be shown without leaving a hole. */
export interface View {
  /** The point of the picture in the middle of the mask, as a share of its width and height. */
  readonly x: number;
  readonly y: number;
  /** 1 is the smallest size that fills the mask while the picture is level. */
  readonly zoom: number;
  /** Whole quarters clockwise, 0..3. */
  readonly quarter: number;
  /** Degrees on top of the quarters, -45..45. */
  readonly tilt: number;
  readonly flip: boolean;
}

export const MAX_ZOOM = 6;
export const MAX_TILT = 45;

const clamp = (v: number, low: number, high: number): number => Math.min(high, Math.max(low, v));
const angleOf = (v: Pick<View, 'quarter' | 'tilt'>): number => v.quarter * 90 + v.tilt;
const waves = (degrees: number): readonly [sin: number, cos: number] => {
  const a = (degrees * Math.PI) / 180;
  return [Math.sin(a), Math.cos(a)];
};

/** Portraits usually have the face above the middle. */
export const start = (picture: Size): View => ({ x: 0.5, y: picture.h > picture.w ? 0.3 + (0.2 * picture.w) / picture.h : 0.5, zoom: 1, quarter: 0, tilt: 0, flip: false });

/** Width and height that the mask takes up on a picture turned by this much. */
function shadow(mask: Size, degrees: number): Size {
  const [s, c] = waves(degrees).map(Math.abs) as [number, number];
  return { w: mask.w * c + mask.h * s, h: mask.w * s + mask.h * c };
}

/** The smallest scale at which a picture turned by this much fills the mask. */
export function coverScale(picture: Size, mask: Size, degrees: number): number {
  const box = shadow(mask, degrees);
  return Math.max(box.w / picture.w, box.h / picture.h);
}

export interface Settled extends View {
  /** Pixels of the mask for one pixel of the picture. */
  readonly scale: number;
}

/** The nearest view without a hole at any edge. A tilt makes the picture larger only while it has to. */
export function settle(view: View, picture: Size, mask: Size): Settled {
  const zoom = clamp(view.zoom, 1, MAX_ZOOM);
  const tilt = clamp(view.tilt, -MAX_TILT, MAX_TILT);
  const degrees = angleOf({ ...view, tilt });
  const scale = Math.max(coverScale(picture, mask, degrees), zoom * coverScale(picture, mask, view.quarter * 90));
  const box = shadow(mask, degrees);
  const hw = Math.min(0.5, box.w / 2 / scale / picture.w);
  const hh = Math.min(0.5, box.h / 2 / scale / picture.h);
  return { ...view, zoom, tilt, scale, x: clamp(view.x, hw, 1 - hw), y: clamp(view.y, hh, 1 - hh) };
}

/** From a step on the mask to a step on the picture, both in pixels. */
function back(v: Settled, d: Point): Point {
  const [s, c] = waves(angleOf(v));
  return { x: ((d.x * c + d.y * s) / v.scale) * (v.flip ? -1 : 1), y: (d.y * c - d.x * s) / v.scale };
}

/** The pixel of the picture that shows at a point of the mask. */
export function toPicture(view: View, picture: Size, mask: Size, at: Point): Point {
  const v = settle(view, picture, mask);
  const d = back(v, at);
  return { x: v.x * picture.w + d.x, y: v.y * picture.h + d.y };
}

const plain = ({ x, y, zoom, quarter, tilt, flip }: View): View => ({ x, y, zoom, quarter, tilt, flip });

export function drag(view: View, picture: Size, mask: Size, dx: number, dy: number): View {
  const v = settle(view, picture, mask);
  const d = back(v, { x: dx, y: dy });
  return plain(settle({ ...v, x: v.x - d.x / picture.w, y: v.y - d.y / picture.h }, picture, mask));
}

/** Grows or shrinks around a point of the mask, so that what lies there stays there. */
export function zoomAt(view: View, picture: Size, mask: Size, by: number, at: Point): View {
  const was = settle(view, picture, mask);
  const level = coverScale(picture, mask, view.quarter * 90);
  // A tilted picture may already be larger than its zoom says. Growing starts from what is seen.
  const now = settle({ ...was, zoom: (was.scale / level) * by }, picture, mask);
  const a = back(was, at);
  const b = back(now, at);
  return plain(settle({ ...now, x: was.x + (a.x - b.x) / picture.w, y: was.y + (a.y - b.y) / picture.h }, picture, mask));
}

/** How far the slider for the size stands, 0..1, between the smallest size that fits this pose and the largest. */
export function zoomShare(view: View, picture: Size, mask: Size): number {
  const { scale } = settle(view, picture, mask);
  const least = settle({ ...view, zoom: 1 }, picture, mask).scale;
  const most = settle({ ...view, zoom: MAX_ZOOM }, picture, mask).scale;
  return Math.log(scale / least) / Math.log(most / least);
}
export function withShare(view: View, picture: Size, mask: Size, share: number): View {
  const least = settle({ ...view, zoom: 1 }, picture, mask).scale / coverScale(picture, mask, view.quarter * 90);
  return { ...view, zoom: share <= 0 ? 1 : least * (MAX_ZOOM / least) ** share };
}

export const turn = (view: View): View => ({ ...view, quarter: (view.quarter + 1) % 4 });

/** Left and right change places on the screen, so the turn goes the other way round as well. */
export const mirror = (view: View): View => ({ ...view, flip: !view.flip, quarter: (4 - view.quarter) % 4, tilt: view.tilt ? -view.tilt : 0 });

/** For `setTransform`: from pixels of the picture to a canvas on which the middle of the mask lies at `middle`. */
export function matrix(view: View, picture: Size, mask: Size, middle: Point): [number, number, number, number, number, number] {
  const v = settle(view, picture, mask);
  const [s, c] = waves(angleOf(v));
  const f = v.flip ? -v.scale : v.scale;
  const [a, b, cc, d] = [f * c, f * s, -v.scale * s, v.scale * c];
  const [px, py] = [v.x * picture.w, v.y * picture.h];
  return [a, b, cc, d, middle.x - a * px - cc * py, middle.y - b * px - d * py];
}
