import { matrix, type Size, type View } from './crop';

/** Longest side that the editor works with. A phone photo is several times larger, and nothing here is shown that big. */
const WORK = 2400;
/** Pictures with holes get a warm backing: JPEG has no transparency, and a frame should not show through a face. */
export const BACKING = '#3a1420';

export const isPhoto = (file: File): boolean => /^image\/(png|jpeg|webp)$/.test(file.type);

const canvas = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const c = document.createElement('canvas');
  [c.width, c.height] = [Math.max(1, Math.round(w)), Math.max(1, Math.round(h))];
  const g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  return [c, g];
};

/** The picture upright, on a canvas of a bearable size. Nothing when the browser cannot read it. */
export async function loadPhoto(file: File): Promise<HTMLCanvasElement | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const { naturalWidth: w, naturalHeight: h } = img;
    if (!w || !h) return null;
    const k = Math.min(1, WORK / Math.max(w, h));
    const [c, g] = canvas(w * k, h * k);
    g.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** What the mask shows, in the size it is kept in. */
export function cutOut(photo: HTMLCanvasElement, view: View, out: Size): HTMLCanvasElement {
  const picture = { w: photo.width, h: photo.height };
  // Some browsers skip pixels when they shrink a lot at once: halve it step by step instead.
  let k = 1;
  while (k < 8 && matrix(view, picture, out, { x: 0, y: 0 }).slice(0, 2).reduce((n, v) => Math.hypot(n, v), 0) * k < 0.5) k *= 2;
  const big = { w: out.w * k, h: out.h * k };
  let [c, g] = canvas(big.w, big.h);
  g.fillStyle = BACKING;
  g.fillRect(0, 0, c.width, c.height);
  g.setTransform(...matrix(view, picture, big, { x: big.w / 2, y: big.h / 2 }));
  g.drawImage(photo, 0, 0);
  for (; k > 1; k /= 2) {
    const [half, h] = canvas(c.width / 2, c.height / 2);
    h.drawImage(c, 0, 0, half.width, half.height);
    c = half;
  }
  return c;
}

/** The best quality that fits into `max` characters of a data URL. Nothing when even the worst does not. */
export function squeeze(c: HTMLCanvasElement, max: number): string | null {
  for (const type of ['image/webp', 'image/jpeg']) {
    for (const q of [0.86, 0.7, 0.5, 0.3]) {
      const data = c.toDataURL(type, q);
      // Browsers without a WebP encoder silently answer with PNG.
      if (!data.startsWith(`data:${type}`)) break;
      if (data.length <= max) return data;
    }
  }
  return null;
}
