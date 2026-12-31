import { ClampToEdgeWrapping, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, SRGBColorSpace, Texture, type BufferGeometry, type WebGLRenderer } from 'three';
import files from 'virtual:vatra-textures';
import { kindsIn } from '../art/assetManifest';
import type { BiomeId } from '../world/plan';
import { LOOKS, SLOTS, type Drawn, type Skin, type Slot } from '../stage/looks';
import { isSheet, sheetsOf } from '../stage/sheetPlan';
import { dot, found, leaves, Painter, type Maps } from '../stage/pictures';
import { Packer } from './packing';
import type { Grade } from './tiers';

/** Slots that are seen only here and there get by with half the size. */
const MINOR: ReadonlySet<Slot> = new Set(['dressed', 'bark', 'growth', 'roof']);
/** Where a land has no picture of its own for something, it takes the next one. */
const INSTEAD: Partial<Record<Slot, Slot>> = { earth: 'floor', floor2: 'roof', roof: 'floor2', front: 'wall', bark: 'growth', growth: 'rock', rock: 'wall', leaves: 'wall' };

export const BASE = import.meta.env.BASE_URL;

/** Which maps of a ready set hold colours. Everything else is a number and may not be bent by the card. */
export const COLOURED: ReadonlySet<string> = new Set(['albedo', 'emissive']);

export interface Skinned {
  maps: Maps | null;
  skin: Skin;
}

/** All pictures: fetched, drawn, kept, and given back when no place needs them any more. */
export class Store {
  private readonly made = new Set<{ dispose(): void }>();
  private readonly jobs = new Map<string, Promise<unknown>>();
  private readonly sets = new Map<string, Maps>();
  /** Pictures of a land that no other land has: drawn ones, and those of a pack. */
  private readonly own = new Map<string, { maps: Maps; drawn?: boolean; dispose(): void }>();
  /** Ready sets only the slots of lands ask for, and what they take up. They go when no land needs them. */
  private readonly lent = new Map<string, { dispose(): void } | null>();
  /** How many places stand on each land just now. */
  private readonly used = new Map<BiomeId, number>();
  private readonly stacks = new WeakMap<Texture, Texture>();
  private packer: Packer | null = null;
  gone = false;

  constructor(
    private readonly renderer: WebGLRenderer,
    private grade: Grade,
    private quad: BufferGeometry,
    private times: Record<string, number>,
    /** Waits until it is one's turn to give the card so many bytes: while people play, one after the other. */
    private turn: (bytes: number) => Promise<void> = () => Promise.resolve(),
  ) {}

  /** Whether everything that lies here would come out the same for another grade. */
  suits(g: Grade): boolean {
    const was = this.grade;
    return was.tex === g.tex && was.detail === g.detail && was.fine === g.fine && was.small === g.small;
  }
  /** Another stage goes on with all of it. */
  hand(grade: Grade, quad: BufferGeometry, times: Record<string, number>, turn: (bytes: number) => Promise<void>): void {
    [this.grade, this.quad, this.times, this.turn] = [grade, quad, times, turn];
    this.packer?.dispose();
    this.packer = null;
  }

  once<T>(name: string, job: () => Promise<T>): Promise<T> {
    let run = this.jobs.get(name) as Promise<T> | undefined;
    if (!run) {
      run = job();
      this.jobs.set(name, run);
      // Whatever failed is asked for again the next time.
      run.catch(() => this.jobs.delete(name));
    }
    return run;
  }
  private get sharp(): number {
    return Math.min(this.grade.sharp, this.renderer.capabilities.getMaxAnisotropy());
  }
  private get packs(): Packer {
    const p = (this.packer ??= new Packer(this.renderer, this.quad, this.sharp));
    p.sharp = this.sharp;
    return p;
  }
  /** Everything that lies here, whether somebody reads it just now or not. */
  *pictures(): Generator<Texture> {
    for (const m of this.made) {
      if ((m as Texture).isTexture) yield m as Texture;
      else yield* (m as { textures?: Texture[] }).textures ?? [];
    }
    for (const { maps } of this.own.values()) for (const t of Object.values(maps)) if ((t as Texture | undefined)?.isTexture) yield t as Texture;
  }
  /** upright: the lower edge of the picture is at v = 0, so that up in the picture is up on a wall. Without it v counts downwards, as models have it. */
  async picture(url: string, colour: boolean, o: { size?: number; share?: number; wrap?: boolean; clear?: boolean; raw?: boolean; upright?: boolean } = {}): Promise<Texture> {
    const reply = await fetch(url);
    if (!reply.ok) throw new Error(`${url}: ${reply.status}`);
    let image = await createImageBitmap(await reply.blob(), { premultiplyAlpha: o.clear ? 'premultiply' : 'none', colorSpaceConversion: 'none', ...(o.upright ? { imageOrientation: 'flipY' as const } : {}), ...(o.size ? { resizeWidth: o.size, resizeQuality: 'high' as const } : {}) });
    if (o.share && o.share < 1) {
      const whole = image;
      image = await createImageBitmap(whole, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeWidth: Math.round(whole.width * o.share), resizeHeight: Math.round(whole.height * o.share), resizeQuality: 'high' });
      whole.close();
    }
    const map = new Texture(image);
    map.flipY = false;
    map.colorSpace = colour ? SRGBColorSpace : NoColorSpace;
    // What is only read once to be put together with others needs no smaller versions.
    map.generateMipmaps = !o.raw;
    map.minFilter = o.raw ? LinearFilter : LinearMipmapLinearFilter;
    map.magFilter = LinearFilter;
    map.wrapS = map.wrapT = o.wrap ? RepeatWrapping : ClampToEdgeWrapping;
    map.anisotropy = o.wrap ? this.sharp : 1;
    map.needsUpdate = true;
    this.made.add(map);
    // With its smaller versions it is a third more.
    await this.turn(image.width * image.height * (o.raw ? 4 : 5.3));
    if (!this.gone) this.renderer.initTexture(map);
    // Its size is still asked for when the picture itself is closed.
    map.userData = { size: image.width, high: image.height };
    image.close();
    return map;
  }

  /** A set of ready pictures. When they do not come, the shader draws blocks by itself. */
  set(name: string, lent = false): Promise<Maps | null> {
    if (!lent) this.lent.delete(name);
    else if (!this.jobs.has(`set:${name}`)) this.lent.set(name, null);
    return this.once(`set:${name}`, async () => {
      const { tex, detail } = this.grade;
      const at = (f: string) => `${BASE}textures/vatra/${f}`;
      const files = kindsIn(name, detail);
      if (!files?.albedo) throw new Error(`${name} is not there`);
      const maps = isSheet(name) ? await this.sheet(name, files, at) : name === 'decals' ? { uC: await this.picture(at(files.albedo), true, { clear: true, ...(tex < 1024 ? { size: tex * 2 } : {}) }) } : await this.put(files, at, { wrap: true, ...(tex < 1024 ? { size: tex } : {}) });
      this.sets.set(name, maps);
      const own = [...this.made].filter((m) => m === maps.uC || m === maps.uE || (m as { textures?: Texture[] }).textures?.[0] === maps.uC);
      if (this.lent.has(name)) this.lent.set(name, { dispose: () => own.forEach((m) => (m.dispose(), this.made.delete(m))) });
      return maps;
    }).catch(() => null);
  }
  /** Eight pictures side by side: they do not repeat, and the edge of a cloth is where its colours end. Only the best tier has all of them. */
  private async sheet(name: string, files: Partial<Record<Kind, string>>, at: (f: string) => string): Promise<Maps> {
    const { tex, deep } = this.grade;
    const share = deep ? 1 : tex > 512 ? 0.75 : tex > 256 ? 0.5 : 0.25;
    return this.put(files, at, { sheet: name === 'banners' ? 'cut' : 'whole', share });
  }
  /** Fetches the files of a surface and puts them into the two pictures the shader reads. */
  private async put(files: Partial<Record<Kind, string>>, at: (f: string) => string, o: { size?: number; wrap?: boolean; sheet?: 'cut' | 'whole'; share?: number }): Promise<Maps> {
    const got = Object.fromEntries(await Promise.all(Object.entries(files).map(async ([k, f]) => [k, await this.picture(at(f), COLOURED.has(k), { ...o, upright: o.wrap || !!o.sheet, raw: k !== 'emissive' && !!files.normal })] as const))) as Partial<Record<Kind, Texture>>;
    const { size, high = size } = got.albedo!.userData as { size: number; high?: number };
    await this.turn(size * high * 8);
    if (!got.normal || this.gone) return { uC: got.albedo!, ...(o.sheet && got.emissive ? { uE: got.emissive } : {}) };
    const packer = this.packs;
    const [white, rough] = [dot(255, 255, 255), dot(200, 200, 200)];
    const own = packer.pack({ uC: got.albedo!, uN: got.normal, uR: got.roughness ?? rough, uO: got.ao ?? white, uM: got.metallic ?? null, uH: got.height ?? null }, (got.albedo!.userData as { size: number }).size, o.sheet && { high: (got.albedo!.userData as { high: number }).high, cut: o.sheet === 'cut' });
    for (const k of ['albedo', 'normal', 'roughness', 'ao', 'metallic', 'height'] as const) if (got[k]) {
      got[k].dispose();
      this.made.delete(got[k]);
    }
    white.dispose();
    rough.dispose();
    this.made.add(own);
    return { uC: own.textures[0]!, uN: own.textures[1]!, ...(got.emissive ? { uE: got.emissive } : {}) };
  }
  /** Pictures of one size as the sheets of a single one, for shaders that read too many. The single ones are given back. */
  stack(maps: readonly Texture[]): Texture {
    let all = this.stacks.get(maps[0]!);
    if (!all) {
      const own = this.packs.stack(maps, (maps[0]!.userData as { size?: number }).size ?? 1024);
      this.made.add(own);
      this.stacks.set(maps[0]!, (all = own.texture));
      for (const m of maps) if (this.made.delete(m)) m.dispose();
    }
    return all;
  }
  /** One of the sets that are here already. */
  ready(name: string): Maps | null {
    return this.sets.get(name) ?? null;
  }

  /** Every picture the lands need: from a pack, from the sets that lie ready, or drawn here and now. */
  skins(lands: readonly BiomeId[]): Promise<unknown>[] {
    const { tex, detail } = this.grade;
    const size = (slot: Slot): number => (MINOR.has(slot) ? Math.max(256, tex / 2) : tex);
    for (const [key, old] of this.own) {
      const land = key.slice(0, key.indexOf(':')) as BiomeId;
      if (lands.includes(land) || this.used.get(land)) continue;
      old.dispose();
      this.own.delete(key);
    }
    const needed = new Set([...lands, ...[...this.used].filter(([, n]) => n).map(([l]) => l)].flatMap((l) => Object.values(LOOKS[l].skins).map((k) => k.set).concat(sheetsOf(l))));
    for (const [name, own] of this.lent) {
      if (!own || needed.has(name)) continue;
      own.dispose();
      this.lent.delete(name);
      this.sets.delete(name);
      this.jobs.delete(`set:${name}`);
    }
    const jobs: Promise<unknown>[] = [...new Set(lands.flatMap(sheetsOf))].map((name) => this.set(name, true));
    const paint: { key: string; d: Drawn; metres: number; size: number }[] = [];
    for (const land of lands)
      for (const slot of SLOTS) {
        const skin = LOOKS[land].skins[slot];
        const key = `${land}:${slot}`;
        const pack = found(files, land, slot);
        if ((!skin && !pack) || this.own.has(key)) continue;
        if (pack) jobs.push(this.pack(key, pack, size(slot), slot === 'leaves'));
        else if (slot === 'leaves') {
          if (!LOOKS[land].flora) continue;
          const from = performance.now();
          const map = leaves(LOOKS[land].flora!, detail > 1 ? 1024 : 512, this.sharp);
          this.own.set(key, { maps: { uC: map }, dispose: () => map.dispose() });
          this.times.leaves = (this.times.leaves ?? 0) + performance.now() - from;
        } else if (typeof skin!.set === 'string') {
          const { plain, metres } = skin!;
          // When a scan does not come, the land draws what it had before.
          jobs.push(this.set(skin!.set, true).then((maps) => (maps || !plain || this.gone ? undefined : this.draw([{ key, d: plain, metres, size: size(slot) }]))));
        }
        else paint.push({ key, d: skin!.set, metres: skin!.metres, size: size(slot) });
      }
    if (paint.length) jobs.push(this.draw(paint));
    return jobs;
  }
  private async pack(key: string, f: NonNullable<ReturnType<typeof found>>, size: number, clear: boolean): Promise<void> {
    const deep = this.grade.detail > 1 && !clear;
    const before = new Set(this.made);
    const maps = await this.put(deep && f.normal ? f : { albedo: f.albedo }, (name) => `${BASE}textures/vatra/${name}`, { wrap: !clear, size });
    // These belong to one land only.
    const own = [...this.made].filter((m) => !before.has(m) && (m === maps.uC || (m as { textures?: Texture[] }).textures?.[0] === maps.uC));
    for (const m of own) this.made.delete(m);
    this.own.set(key, { maps, dispose: () => own.forEach((m) => m.dispose()) });
  }
  private async draw(list: readonly { key: string; d: Drawn; metres: number; size: number }[]): Promise<void> {
    const from = performance.now();
    const painter = new Painter(this.renderer, this.quad, this.grade.detail > 1, this.sharp);
    await painter.mix(list.map((q) => q.d));
    this.times.recipes = performance.now() - from;
    for (const q of list) {
      await this.turn(q.size * q.size * 8);
      if (this.gone) break;
      const { maps, own } = painter.draw(q.d, q.metres, q.size);
      this.own.set(q.key, { maps, drawn: true, dispose: () => own.dispose() });
    }
    painter.dispose();
    this.times.painting = performance.now() - from - this.times.recipes;
  }

  /** The picture of a surface, or of the next best one. */
  skin(land: BiomeId, slot: Slot): Skinned | null {
    for (let q: Slot | undefined = slot, n = 0; q && n < 4; q = INSTEAD[q], n++) {
      const skin = LOOKS[land].skins[q];
      if (!skin) continue;
      const own = this.own.get(`${land}:${q}`);
      if (own) return { maps: own.maps, skin: own.drawn && skin.plain ? { ...skin, set: skin.plain, tint: [1, 1, 1] } : skin };
      return { maps: typeof skin.set === 'string' ? this.ready(skin.set) : null, skin };
    }
    return null;
  }

  /** While a place stands, nobody takes the pictures of its lands away. */
  hold(lands: readonly BiomeId[], by: 1 | -1): void {
    for (const l of lands) this.used.set(l, (this.used.get(l) ?? 0) + by);
  }

  dispose(): void {
    this.gone = true;
    for (const q of this.own.values()) q.dispose();
    for (const m of this.made) m.dispose();
    this.packer?.dispose();
    this.own.clear();
    this.lent.clear();
    this.made.clear();
  }
}

export type Kind = 'albedo' | 'normal' | 'roughness' | 'ao' | 'height' | 'metallic' | 'emissive';
/** What lies there, by name only: nothing of it is fetched by this. */
const FILES: ReadonlySet<string> = new Set(Object.keys(import.meta.glob('/public/textures/vatra/*/*.webp')).map((f) => f.slice('/public/textures/vatra/'.length, -5)));
/** Which files of a ready set a tier reads. The smaller ones know only its colours. */
export function kindsOf(name: string, detail: number): Partial<Record<Kind, string>> {
  const all: Kind[] = detail > 1 ? ['albedo', 'normal', 'roughness', 'ao', 'height', 'metallic', 'emissive'] : ['albedo', 'emissive'];
  return Object.fromEntries(all.filter((k) => k === 'albedo' || FILES.has(`${name}/${k}`)).map((k) => [k, k]));
}
