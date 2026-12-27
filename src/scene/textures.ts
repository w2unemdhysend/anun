import { ClampToEdgeWrapping, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace, Texture } from 'three';
import { scrap } from './scrap';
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

type Image = HTMLImageElement | HTMLCanvasElement | ImageBitmap;

export interface Tools {
  /** Fetches a picture, no larger than `size` on its longest side. Rejects when it cannot be had. */
  load: (url: string, size: number) => Promise<Image>;
  paint: (p: Pixels) => Image;
}

/** Pictures in memory are the right way up already; only a browser that turns them over while it decodes them can make one. */
let turns: Promise<boolean> | null = null;
const canTurn = (): Promise<boolean> =>
  (turns ??= (async () => {
    const two = document.createElement('canvas');
    [two.width, two.height] = [1, 2];
    const g = two.getContext('2d', { willReadFrequently: true })!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 1, 1);
    const over = await createImageBitmap(two, { imageOrientation: 'flipY' });
    g.clearRect(0, 0, 1, 2);
    g.drawImage(over, 0, 0);
    return g.getImageData(0, 1, 1, 1).data[0]! > 200;
  })().catch(() => false));

/**
 * Fetches a picture and unpacks it in a thread of its own. An <img> would be unpacked a second time while it moves to the
 * graphics card, and the table would stand still for that long.
 */
async function load(url: string, size: number): Promise<Image> {
  const from = `${import.meta.env.BASE_URL}textures/${url}`;
  if (typeof createImageBitmap === 'function' && (await canTurn())) {
    const answer = await fetch(from);
    if (!answer.ok) throw new Error(`${url}: ${answer.status}`);
    const file = await answer.blob();
    const how = { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' } as const;
    const full = await createImageBitmap(file, how);
    const k = size / Math.max(full.width, full.height);
    if (k >= 1) return full;
    const small = await createImageBitmap(full, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeWidth: Math.round(full.width * k), resizeHeight: Math.round(full.height * k), resizeQuality: 'high' });
    full.close();
    return small;
  }
  const img = new Image();
  img.src = from;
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
  /** For every picture that is wanted: when it has arrived, or its stand-in has been drawn. */
  private readonly due = new Map<string, Promise<void>>();
  /** What has arrived and is not hung yet. */
  private readonly parcels: { key: string; tex: Texture; hang: () => void }[] = [];
  /** Hangs pictures only when `unpack` asks for the next one: each takes a moment to move to the graphics card. */
  queued = false;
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
      // What was unpacked in memory has been turned over there, and need not stay in memory once it has moved.
      const bitmap = typeof ImageBitmap === 'function' && img instanceof ImageBitmap;
      tex.flipY = !bitmap;
      tex.onUpdate = bitmap ? () => img.close() : null;
      tex.image = img;
      tex.needsUpdate = true;
      tex.userData.here = true;
    };
    const take = (img: Image): void => {
      if (this.queued) this.parcels.push({ key, tex, hang: () => show(img) });
      else show(img);
    };
    this.due.set(key, this.tools.load(url, size).then(take, () => take(this.tools.paint(drawn()))));
    return tex;
  }

  /** Something has arrived and wants to be hung. */
  get waiting(): boolean {
    return this.parcels.length > 0;
  }

  /** Hangs the next picture that has arrived. */
  unpack(): Texture | null {
    for (let next = this.parcels.shift(); next; next = this.parcels.shift()) {
      if (this.kept.get(next.key) !== next.tex) continue;
      next.hang();
      return next.tex;
    }
    return null;
  }

  /** Orders these pictures and waits for the last of them. */
  async arrived(sets: readonly SetId[], size: number, art: readonly ArtId[]): Promise<void> {
    if (size) for (const id of sets) this.set(id, size);
    for (const id of art) this.art(id);
    await Promise.all(this.names(size ? sets : [], size, art).map((key) => this.due.get(key)));
  }

  /** How many of these pictures have been hung, 0..1. A stand-in counts as well: nothing better will come. */
  share(sets: readonly SetId[], size: number, art: readonly ArtId[]): number {
    const all = this.names(size ? sets : [], size, art);
    return all.length ? all.filter((key) => this.kept.get(key)?.userData.here).length / all.length : 1;
  }

  private names(sets: readonly SetId[], size: number, art: readonly ArtId[]): string[] {
    return [...sets.flatMap((id) => (['albedo', 'normal', 'arm'] as const).map((p) => `${id}@${size}/${p}`)), ...art.map((id) => `art/${id}`)];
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

  /** The graphics card has forgotten everything: what is wanted next is fetched anew. */
  reset(): void {
    this.kept.clear();
    this.due.clear();
    this.parcels.length = 0;
  }

  /** Drops everything but these. */
  keep(sets: readonly SetId[], size: number, art: readonly ArtId[]): void {
    const wanted = new Set(this.names(sets, size, art));
    for (const [key, tex] of this.kept) {
      if (wanted.has(key)) continue;
      this.kept.delete(key);
      this.due.delete(key);
      scrap(() => tex.dispose());
    }
  }
}
