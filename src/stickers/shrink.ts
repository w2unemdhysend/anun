import { MAX_STICKER, stickerId, type CustomSticker } from './custom';

const SIDE = 128;
const MAX_FILE = 12 * 1024 * 1024;

/** Fits a picture into 128 x 128 with its transparency and re-encodes it small enough to send. */
export async function shrinkSticker(file: File): Promise<CustomSticker | null> {
  if (!/^image\/(png|webp)$/.test(file.type) || file.size > MAX_FILE) return null;
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const longest = Math.max(img.naturalWidth, img.naturalHeight);
    if (!longest) return null;
    const draw = (side: number): HTMLCanvasElement => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = side;
      const g = canvas.getContext('2d')!;
      g.imageSmoothingQuality = 'high';
      const w = (img.naturalWidth / longest) * side;
      const h = (img.naturalHeight / longest) * side;
      g.drawImage(img, (side - w) / 2, (side - h) / 2, w, h);
      return canvas;
    };
    const done = (data: string): CustomSticker => ({ id: stickerId(data), name: file.name.replace(/\.\w+$/, '').slice(0, 40), data });

    const full = draw(SIDE);
    for (const q of [0.9, 0.78, 0.6, 0.4, 0.2]) {
      const data = full.toDataURL('image/webp', q);
      // Browsers without a WebP encoder silently answer with PNG.
      if (!data.startsWith('data:image/webp')) break;
      if (data.length <= MAX_STICKER) return done(data);
    }
    for (const side of [128, 112, 96, 80, 64]) {
      const data = draw(side).toDataURL('image/png');
      if (data.length <= MAX_STICKER) return done(data);
    }
    return null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
