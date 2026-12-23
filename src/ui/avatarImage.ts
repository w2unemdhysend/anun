import { MAX_PICTURE } from '../profile/bundle';

const SIZE = 192;

/** Crops the middle square, scales it to 192px and re-encodes it small enough to send to everybody in the room. */
export async function avatarFromFile(file: File): Promise<string | null> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return null;
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    if (!side) return null;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const g = canvas.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    // JPEG has no transparency: give cut-out pictures a warm backing.
    g.fillStyle = '#3a1420';
    g.fillRect(0, 0, SIZE, SIZE);
    // Portraits usually have the face above the middle.
    const top = (img.naturalHeight - side) * (img.naturalHeight > img.naturalWidth ? 0.3 : 0.5);
    g.drawImage(img, (img.naturalWidth - side) / 2, top, side, side, 0, 0, SIZE, SIZE);
    for (const type of ['image/webp', 'image/jpeg']) {
      for (const q of [0.86, 0.7, 0.5, 0.3]) {
        const data = canvas.toDataURL(type, q);
        // Browsers without a WebP encoder silently answer with PNG.
        if (!data.startsWith(`data:${type}`)) break;
        if (data.length <= MAX_PICTURE) return data;
      }
    }
    return null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
