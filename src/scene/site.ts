import { Group, type Color, type Texture, type Vector2 } from 'three';
import type { WorldId } from '../profile/design';
import { Diorama } from './diorama';
import type { Oval } from './furniture';
import type { ThemeId } from './palette';
import { Rain } from './rain';
import { Scenery } from './scenery';
import { scrap } from './scrap';
import type { Top } from './surface';
import type { ArtId, SetId } from './synth';
import { World } from './worlds';

/** What every arena shares with the table: its size, the size of the picture and the colour in play. */
export interface Common {
  extent: { value: unknown };
  res: { value: Vector2 };
  tint: { value: Color };
}

/**
 * One arena with everything that belongs to it alone. It hangs on a root of its own, so it can be put together out of sight,
 * step onto the stage in a single frame, and wait behind it for the player to come back.
 */
export class Site {
  readonly root = new Group();
  readonly diorama = new Diorama(this.root);
  readonly scenery = new Scenery(this.root);
  readonly air: World;
  readonly rain: Rain;
  top: Top | null = null;
  /** What its metal and glass reflect. */
  room: { key: string; map: Texture } | null = null;
  /** The size of the table it was built for. */
  built: Oval = { x: 6, z: 4 };
  /** Pictures it cannot do without. */
  needs: { sets: readonly SetId[]; art: readonly ArtId[] } = { sets: [], art: [] };
  /** Nothing about it has to be waited for any more. */
  ready = false;
  seen = false;
  work: Promise<void> | null = null;

  constructor(
    readonly key: string,
    readonly theme: ThemeId,
    readonly world: WorldId,
    common: Common,
  ) {
    this.air = new World(this.root, common.extent);
    this.rain = new Rain(this.root, common.extent, common.res, common.tint);
  }

  setRoom(room: Site['room']): void {
    const old = this.room?.map;
    if (old) scrap(() => old.dispose());
    this.room = room;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const part of [this.diorama, this.scenery, this.air, this.rain]) part.dispose();
    const old = this.top?.material;
    if (old) scrap(() => old.dispose());
    this.top = null;
    this.setRoom(null);
    this.ready = false;
  }
}

interface Kept {
  readonly key: string;
  /** It has been on stage. */
  seen?: boolean;
  dispose: () => void;
}

/** The arenas that were seen or asked for last. */
export class Sites<T extends Kept = Site> {
  private readonly kept = new Map<string, T>();

  /** Whoever is asked for has been seen last. */
  get(key: string): T | undefined {
    const site = this.kept.get(key);
    if (site) this.add(site);
    return site;
  }

  has(site: T): boolean {
    return this.kept.get(site.key) === site;
  }

  add(site: T): void {
    this.kept.delete(site.key);
    this.kept.set(site.key, site);
  }

  get all(): T[] {
    return [...this.kept.values()];
  }

  /**
   * Lets go of arenas until `most` are left: first of those that were only prepared, then of those seen longest ago. Those
   * that are `held` stay in any case.
   */
  trim(most: number, held: readonly (T | null | undefined)[]): void {
    for (const site of this.all.sort((a, b) => Number(!!a.seen) - Number(!!b.seen))) {
      if (this.kept.size <= most) return;
      if (!held.includes(site)) this.drop(site);
    }
  }

  drop(site: T): void {
    if (!this.has(site)) return;
    this.kept.delete(site.key);
    site.dispose();
  }
}
