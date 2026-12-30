import { CanvasTexture, Vector2, type WebGLRenderer } from 'three';
import { drawBack, drawCover, drawFace } from './cardArt';
import { DH, DW, type Ctx } from './cardInk';
import { atlasTexture, cardUniforms, GUEST_COLS, GUEST_ROWS } from './cardMesh';
import type { BackId, SkinId } from './palette';

/** Who lies where on a sheet with a fixed number of places. The one that was not used for the longest time makes room. */
export class Shelf {
  /** In the order of their last use. */
  private readonly places = new Map<string, { cell: number; fixed: boolean }>();
  constructor(readonly size: number) {}

  has(name: string): boolean {
    return this.places.has(name);
  }

  /** `fixed` places are kept until loosen(). `fresh`: nothing has been painted there yet. */
  take(name: string, fixed = false): { cell: number; fresh: boolean } {
    const known = this.places.get(name);
    if (known) {
      this.places.delete(name);
      this.places.set(name, { cell: known.cell, fixed: known.fixed || fixed });
      return { cell: known.cell, fresh: false };
    }
    let cell = this.places.size;
    if (cell >= this.size) {
      const all = [...this.places];
      const [old, place] = all.find(([, p]) => !p.fixed) ?? all[0]!;
      cell = place.cell;
      this.places.delete(old);
    }
    this.places.set(name, { cell, fixed });
    return { cell, fresh: true };
  }

  loosen(): void {
    for (const p of this.places.values()) p.fixed = false;
  }

  names(): [name: string, cell: number][] {
    return [...this.places].map(([name, p]) => [name, p.cell]);
  }
}

/** A card back somebody has made: its name and the picture as a data URL. */
export interface Cover {
  id: string;
  data: string;
}

/** Pictures that have been decoded once. A round begins every few minutes, always with the same ones. */
const decoded = new Map<string, Promise<HTMLImageElement | null>>();
export function loadCover({ id, data }: Cover): Promise<HTMLImageElement | null> {
  const known = decoded.get(id);
  if (known) return known;
  const image = new Image();
  image.src = data;
  const done = image.decode().then(
    () => image,
    () => null,
  );
  decoded.set(id, done);
  return done;
}

/**
 * The cards of players who chose another deck than the one who is looking, and the backs players have made. The big sheet
 * holds a whole deck; this one is filled card by card, as they come to the table.
 */
export class GuestSheet {
  private readonly shelf = new Shelf(GUEST_COLS * GUEST_ROWS);
  private readonly art = new Map<string, (c: Ctx) => void>();
  private stamp: CanvasTexture | null = null;
  private width = 256;
  private symbols = false;
  private round = 0;

  constructor(private readonly renderer: WebGLRenderer) {}

  /** The size of one card, and whether the signs of the suits are on it. Whatever is there already is painted again. */
  async setup(width: number, symbols: boolean, anew = false): Promise<void> {
    const resized = anew || width !== this.width;
    if (!resized && symbols === this.symbols) return;
    this.symbols = symbols;
    this.width = width;
    if (resized) this.drop();
    const mine = ++this.round;
    let since = performance.now();
    for (const [name, cell] of this.shelf.names()) {
      if (performance.now() - since > 7) {
        await new Promise((go) => setTimeout(go));
        if (mine !== this.round) return;
        since = performance.now();
      }
      this.paint(name, cell);
    }
  }

  face(face: number, skin: SkinId): number {
    return this.place(`${skin} ${face}`, (c) => drawFace(c, face, skin, this.symbols));
  }

  back(back: BackId): number {
    return this.place(`back ${back}`, (c) => drawBack(c, back), true);
  }

  hasCover(id: string): boolean {
    return this.shelf.has(id);
  }
  /** Without an image only for a back that is here already. */
  cover(id: string, image?: HTMLImageElement): number {
    return this.place(id, image && ((c) => drawCover(c, image)), true);
  }
  /** A new table: backs that nobody holds any more may go. */
  loosen(): void {
    this.shelf.loosen();
  }

  private place(name: string, draw?: (c: Ctx) => void, fixed = false): number {
    const { cell, fresh } = this.shelf.take(name, fixed);
    if (!fresh || !draw) return cell;
    this.art.set(name, draw);
    for (const old of this.art.keys()) if (!this.shelf.has(old)) this.art.delete(old);
    this.paint(name, cell);
    return cell;
  }

  private drop(): void {
    cardUniforms.uGuests.value?.dispose();
    cardUniforms.uGuests.value = null;
    this.stamp = null;
  }

  /** An empty sheet. It is made while a card is on its way to the table, so the graphics card only gives it room: nothing is sent there yet. */
  private sheet(): CanvasTexture {
    const height = (this.width * DH) / DW;
    const tex = atlasTexture({ width: this.width * GUEST_COLS, height: height * GUEST_ROWS } as HTMLCanvasElement, Math.min(4, this.renderer.capabilities.getMaxAnisotropy()));
    tex.source.dataReady = false;
    this.renderer.initTexture(tex);
    return tex;
  }

  private paint(name: string, cell: number): void {
    const draw = this.art.get(name);
    if (!draw) return;
    const [w, h] = [this.width, (this.width * DH) / DW];
    const sheet = (cardUniforms.uGuests.value ??= this.sheet());
    if (!this.stamp) {
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [w, h];
      this.stamp = new CanvasTexture(canvas);
    }
    const c = (this.stamp.image as HTMLCanvasElement).getContext('2d')!;
    c.save();
    c.clearRect(0, 0, w, h);
    c.scale(w / DW, h / DH);
    draw(c);
    c.restore();
    const row = Math.floor(cell / GUEST_COLS);
    this.renderer.copyTextureToTexture(this.stamp, sheet, null, new Vector2((cell % GUEST_COLS) * w, (GUEST_ROWS - 1 - row) * h));
  }
}
