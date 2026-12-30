import { isHaven } from '../hideout/haven';
import { CLASSES, type ClassId } from '../player/classes';
import { LETTER } from '../realm/kinds';
import type { FoeKind } from '../realm/types';
import { BiomeRegistry, keepersOf } from '../world/biomes/registry';
import type { DecorKind, Place } from '../world/plan';

/** What stands around and has a picture of its own. Everything else that stands around is made by the land itself. */
export const FIGURED: ReadonlySet<DecorKind> = new Set<DecorKind>(['altar', 'pedestal', 'pyre', 'shrine']);
/** The most of each that are drawn at once. Room is made for them once and then kept from place to place, so it never depends on the place one happens to begin with. */
const CROWD: Partial<Record<FoeKind, number>> = { bones: 110, crawler: 80, archer: 48, husk: 60, stalker: 60, mara: 24, sentinel: 20, knight: 20,
  hound: 48, bat: 40, spider: 40, puff: 40, wisp: 40, lancer: 48, drowned: 24, censer: 16, thorn: 32, glass: 24, scarab: 24, dancer: 32, ogre: 10, stag: 10, serpent: 10, ringer: 8 };
export const roomFor = (kind: FoeKind): number => CROWD[kind] ?? 3;
const THINGS = { urns: 60, decor: 24, barrel: 34, vent: 24, spikes: 72, chest: 20, pedestal: 20, anvil: 16, altar: 12 } as const;

export interface Extra {
  name: string;
  most: number;
  stone?: boolean;
  /** The place can be shown without it. */
  may?: boolean;
}
/** Who and what has to be here before a place can be shown, and how many of each at once. */
export function crew(p: Place, classes: readonly ClassId[]): Extra[] {
  const out = new Map<string, Extra>();
  const need = (name: string, most: number, o: Partial<Extra> = {}) => {
    const key = o.stone ? `${name}!` : name;
    out.set(key, { name, most: Math.max(most, out.get(key)?.most ?? 0), ...o });
  };
  // Only heroes have to be here. A place without one of its tombs is still a place.
  for (const c of classes) {
    need(c, c === 'weaver' ? 8 : 4);
    need(`${c}-arm`, c === 'weaver' ? 8 : 4, { may: true });
  }
  for (const name of new Set(p.decor.filter((d) => FIGURED.has(d.kind)).map((d) => d.kind))) need(name, THINGS.decor, { may: true });
  for (const name of new Set(p.urns.map((u) => u.look))) need(name, THINGS.urns, { may: true });
  if (p.barrels.length) need('barrel', THINGS.barrel, { may: true });
  if (p.pads.some((v) => v.look !== 'cap')) need('vent', THINGS.vent, { may: true });
  // Where waves come, the ground may turn into spikes.
  if (p.spikes.length || p.device) need('spikes', THINGS.spikes, { may: true });

  const land = BiomeRegistry[p.biome];
  const dead = new Set<FoeKind>();
  const add = (letters: Iterable<string>) => {
    for (const l of letters) if (LETTER[l]) dead.add(LETTER[l]);
  };
  for (const q of p.packs) add(q.kinds);
  // A curse, a master and a wave call whoever lives in this land.
  if (p.shrine || p.boss || p.device) for (const pack of land.crowd) add(pack);
  if (p.boss || p.device) dead.add(land.boss);
  if (p.keeper || p.device || p.packs.length) for (const k of keepersOf(p.biome)) dead.add(k);
  for (const kind of dead) need(kind, roomFor(kind), { may: true });

  if (p.packs.length || p.boss || p.device) {
    const sold = (kind: string): boolean => p.fixtures.some((f) => f.kind === kind);
    need('chest', THINGS.chest, { may: true });
    // The stone with the two ways, and whatever is laid out to choose from.
    need('pedestal', THINGS.pedestal, { may: true });
    if (sold('printer')) need('anvil', THINGS.anvil, { may: true });
    if (sold('scrapper')) need('altar', THINGS.altar, { may: true });
  }
  if (classes.includes('artificer')) need('guard', 12, { may: true });
  if (classes.includes('artificer') || classes.includes('weaver')) need('snare', 24, { may: true });
  if (classes.includes('warrior')) need('anvil', THINGS.anvil, { may: true });
  if (isHaven(p)) {
    need('dummy', 6, { may: true });
    // That of the forge, and those that fly around a smith.
    need('anvil', 13, { may: true });
    for (const c of CLASSES) {
      need(c, 1, { stone: true });
      need(`${c}-arm`, 1, { stone: true, may: true });
    }
  }
  return [...out.values()];
}
