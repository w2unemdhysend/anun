import { ClampToEdgeWrapping, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace, Texture } from 'three';
import { artPixels, flatPixels, setPixels, type ArtId, type Pixels, type SetId } from './synth';

/** Everything under public/textures. See CREDITS.md there for where it comes from. */

export interface MaterialSet {
  albedo: Texture;
  normal: Texture;
  /** Red: ambient occlusion. Green: roughness. Blue: metal. */
  arm: Texture;
}

export const setFiles = (id: SetId): Record<keyof MaterialSet, string> => ({ albedo: `pbr/${id}/albedo.webp`, normal: `pbr/${id}/normal.webp`, arm: `pbr/${id}/arm.webp` });

export const ART_FILES: Record<ArtId, string> = {
  rune: 'arcane/rune_ring_emissive.webp',
  circuit: 'cyber/circuit_ring_emissive.webp',
  petal: 'sakura/petal_sprite.webp',
  planet: 'orbital/planet_albedo.webp',
  nebula: 'orbital/nebula_sky.webp',
  ripple: 'lofi/rain_ripple_sprite.webp',
  foil: 'shared/card_foil_pattern.webp',
  shock: 'shared/fx_shockwave_ring.webp',
  spark: 'shared/fx_spark_soft.webp',
  linen: 'pbr/linen/normal.webp',
};
/** Colours for the eye. The rest are masks and directions, which must not be bent by a colour curve. */
const COLOURED: readonly ArtId[] = ['petal', 'planet', 'nebula'];
const ENDLESS: readonly ArtId[] = ['foil', 'linen', 'planet', 'nebula'];
/** Side of what is drawn in place of a missing file. The rings of a table are seen large. */
const DRAWN = 256;
const RINGS: readonly ArtId[] = ['rune', 'circuit'];

/** What stands there while a picture is on its way. A rough copy of a fine pattern would only look broken: better none at all. */
function firstOf(id: ArtId): Pixels {
  const one = (r: number, g: number, b: number): Pixels => ({ data: new Uint8ClampedArray([r, g, b, 255]), width: 1, height: 1 });
  if (COLOURED.includes(id)) return artPixels(id, id === 'petal' ? 32 : 16);
  return id === 'linen' ? one(128, 128, 255) : id === 'spark' ? artPixels(id, 32) : one(0, 0, 0);
}

type Image = HTMLImageElement | HTMLCanvasElement;

export interface Tools {
  /** Fetches a picture, no larger than `size` on its longest side. Rejects when it cannot be had. */
  load: (url: string, size: number) => Promise<Image>;
  paint: (p: Pixels) => Image;
}

async function load(url: string, size: number): Promise<Image> {
  const img = new Image();
  img.src = `${import.meta.env.BASE_URL}textures/${url}`;
  await img.decode();
  const k = size / Math.max(img.naturalWidth, img.naturalHeight);
  if (k >= 1) return img;
  const small = document.createElement('canvas');
  small.width = Math.round(img.naturalWidth * k);
  small.height = Math.round(img.naturalHeight * k);
  const g = small.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, small.width, small.height);
  return small;
}

export function paint(p: Pixels): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = p.width;
  c.height = p.height;
  c.getContext('2d')!.putImageData(new ImageData(p.data as Uint8ClampedArray<ArrayBuffer>, p.width, p.height), 0, 0);
  return c;
}

/**
 * Keeps every texture once. What is asked for can be used at once: it starts as a flat colour and turns into the picture
 * when that arrives, or into a drawn stand-in when it does not. The object stays the same, so nobody has to be told.
 */
export class Shelf {
  private readonly kept = new Map<string, Texture>();
  anisotropy = 4;

  constructor(private readonly tools: Tools = { load, paint }) {}

  get size(): number {
    return this.kept.size;
  }

  private take(key: string, url: string, size: number, first: () => Pixels, drawn: () => Pixels, prepare: (t: Texture) => void): Texture {
    const old = this.kept.get(key);
    if (old) return old;
    const tex = new Texture(this.tools.paint(first()));
    tex.minFilter = LinearMipmapLinearFilter;
    tex.anisotropy = this.anisotropy;
    prepare(tex);
    tex.needsUpdate = true;
    this.kept.set(key, tex);
    const show = (img: Image): void => {
      if (this.kept.get(key) !== tex) return;
      // Storage on the GPU has a fixed size, so the flat colour has to leave before the picture moves in.
      tex.dispose();
      tex.image = img;
      tex.needsUpdate = true;
      tex.userData.here = true;
    };
    this.tools.load(url, size).then(show, () => show(this.tools.paint(drawn())));
    return tex;
  }

  set(id: SetId, size: number): MaterialSet {
    const flat = flatPixels(id);
    let made: ReturnType<typeof setPixels> | null = null;
    const files = setFiles(id);
    const one = (part: keyof MaterialSet): Texture =>
      this.take(`${id}@${size}/${part}`, files[part], size, () => flat[part], () => (made ??= setPixels(id, DRAWN))[part], (t) => {
        t.wrapS = t.wrapT = RepeatWrapping;
        if (part === 'albedo') t.colorSpace = SRGBColorSpace;
      });
    return { albedo: one('albedo'), normal: one('normal'), arm: one('arm') };
  }

  /** Pictures keep their own size: there are few of them, and most are small. */
  art(id: ArtId, size = 2048): Texture {
    return this.take(`art/${id}`, ART_FILES[id], size, () => firstOf(id), () => artPixels(id, RINGS.includes(id) ? DRAWN * 2 : DRAWN), (t) => {
      const wrap = ENDLESS.includes(id) ? RepeatWrapping : ClampToEdgeWrapping;
      t.wrapS = wrap;
      t.wrapT = id === 'foil' || id === 'linen' ? wrap : ClampToEdgeWrapping;
      if (COLOURED.includes(id)) t.colorSpace = SRGBColorSpace;
    });
  }

  /** Drops everything but these. */
  keep(sets: readonly SetId[], size: number, art: readonly ArtId[]): void {
    const wanted = new Set([...sets.flatMap((id) => (['albedo', 'normal', 'arm'] as const).map((p) => `${id}@${size}/${p}`)), ...art.map((id) => `art/${id}`)]);
    for (const [key, tex] of this.kept) {
      if (wanted.has(key)) continue;
      this.kept.delete(key);
      tex.dispose();
    }
  }
}
