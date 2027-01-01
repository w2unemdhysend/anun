import { signal, type Signal } from '@preact/signals';
import { idbShelf } from '../../../app/idb';
import { credit, progress } from '../../../app/profile';
import { textStore } from '../../../app/storage';
import { FREEING, keep, put, putEmber, salvage, salvageOf, socket, sorted, strip, swapRings, unsocket, wear, wornBy, type Order, type Stash } from '../equipment/stash';
import { lookOf, packLook } from '../equipment/look';
import { cleanGear, isEmber } from '../equipment/roll';
import type { EmberId, GearRarity, GearSlot, Loot, Worn } from '../equipment/types';
import type { ClassId } from '../player/classes';
import { load, type Satchel } from '../maps/satchel';
import { buy, dayOf, ledgerOf, merge, setOpen, type Ledger, type PassiveId } from './forge';
import { bringHome, cleanHaul, type Fresh, type Haul } from './haul';
import { rewardsDue, rewardStep } from './rewards';
import { packLedger, unpackLedger, Vault } from './store';

const vault = new Vault(textStore('localStorage'), idbShelf('adun-vatra'));

/** The record of the player. Read it with `.value`, change it only through the functions below. */
export const ledger = signal<Ledger>(ledgerOf(null, load()));
/** false until it has been read from disk. Before that there is only the satchel in it. */
export const ready = signal(false);
/** The same for whoever has to wait for it. */
export const read = new Promise<void>((go) => void ready.subscribe((on) => on && go()));

let bag: Signal<Satchel> | null = null;

/** Everything new goes this way: into the picture, onto the shelf, into the satchel of the altar and to the profile of ADUN.io. */
function set(next: Ledger): void {
  const due = rewardsDue(next);
  const l = !next.open && due.length ? { ...next, won: [...next.won, ...due] } : next;
  if (l !== vault.ledger) vault.keep(l);
  ledger.value = vault.ledger;
  if (bag && bag.peek() !== l.bag) bag.value = l.bag;
  // The profile counts for itself what it has given already, so this may be said as often as one likes.
  const step = rewardStep(l);
  if (step > progress.peek().stats.vatra) credit({ peak: { vatra: step } });
}
vault.onchange = (l) => void (ledger.value = l);

/** Called once by the page while it is on the screen, with the satchel it works with. Gives back what stops it. */
export function attendForge(satchel: Signal<Satchel>): () => void {
  bag = satchel;
  const leave = (): void => vault.leave();
  addEventListener('pagehide', leave);
  if (ready.peek()) set({ ...vault.ledger, bag: satchel.peek() });
  else
    void vault.open().then((l) => {
      ready.value = true;
      set(l);
    });
  let first = true;
  const stop = satchel.subscribe((now) => {
    // The first call comes at once and says nothing new.
    if (first) return void (first = false);
    if (now === ledger.peek().bag) return;
    vault.tuck(now);
    if (ready.peek()) set(vault.ledger);
  });
  return () => {
    stop();
    removeEventListener('pagehide', leave);
    if (bag === satchel) bag = null;
    void vault.flush();
  };
}

/** false when there is not enough ash, or no level above. */
export function buyPassive(id: PassiveId): boolean {
  const was = ledger.peek();
  const next = buy(was, id);
  if (next === was) return false;
  set(next);
  void vault.flush();
  return true;
}
export const unlockAll = (on: boolean): void => set(setOpen(ledger.peek(), on));

/* ------------------------------------------------------------ gear */

/** Every button of the bag goes this way. false: nothing has come of it. */
function gears(next: Stash, ash = 0): boolean {
  const was = ledger.peek();
  if (next === was.gear || was.bag.ash + ash < 0) return false;
  set({ ...was, gear: next, bag: ash ? { ...was.bag, ash: was.bag.ash + ash } : was.bag });
  return true;
}
const gear = (): Stash => ledger.peek().gear;
/** Out of the bag onto the hero of a class. Without a place it goes where it fits best. */
export const wearGear = (cls: ClassId, id: number, slot?: GearSlot): boolean => gears(wear(gear(), cls, id, slot));
export const stripGear = (cls: ClassId, slot: GearSlot): boolean => gears(strip(gear(), cls, slot));
export const turnRings = (cls: ClassId): boolean => gears(swapRings(gear(), cls));
/** Sets a stone into a thing, wherever that is. One that was there breaks. */
export const setEmber = (id: number, hole: number, ember: EmberId): boolean => gears(socket(gear(), id, hole, ember));
/** Takes it out whole, for FREEING ash. */
export const freeEmber = (id: number, hole: number): boolean => gears(unsocket(gear(), id, hole), -FREEING);
/** Breaks things up. Gives back the ash that came of it, 0 for nothing. */
export function salvageGear(ids: readonly number[]): number {
  const { stash, ash } = salvage(gear(), ids);
  return gears(stash, ash) ? ash : 0;
}
export const salvageAll = (rarity: GearRarity): number => salvageGear(salvageOf(gear(), rarity));
export const sortGear = (by: Order): boolean => gears(sorted(gear(), by));
export const keepGear = (id: number, on: boolean): boolean => gears(keep(gear(), id, on));
/** Something was picked up in a run. It is kept at once, whatever comes of the run. */
export function takeLoot(what: Loot['what']): boolean {
  if (!('gear' in what)) return isEmber(what.ember) && gears(putEmber(gear(), what.ember));
  // Whoever leads may play another version, or something of their own.
  const g = cleanGear(what.gear);
  return !!g && gears(put(gear(), g));
}
/** What the hero of a class wears, and the short word for how that looks: for link/party.ts. */
export function clothesOf(cls: ClassId): { dress: string; worn: Worn } {
  const worn = wornBy(gear(), cls);
  return Object.keys(worn).length ? { dress: packLook(lookOf(worn, cls)), worn } : { dress: '', worn };
}

/** A run is over, whichever way. What comes back is new and belongs on the page at the end. */
export function takeHome(haul: Haul): Fresh[] {
  const { ledger: next, news } = bringHome(ledger.peek(), cleanHaul(haul));
  set(next);
  // A run also ends when somebody closes the page, and then there is no time for the shelf.
  vault.leave();
  return news;
}

/* ------------------------------------------------------------ files */

export const exportForge = (): { name: string; blob: Blob } => ({ name: `VATRA ${dayOf()}.adun`, blob: new Blob([packLedger(ledger.peek())], { type: 'application/json' }) });
/** What is in a file. Throws a BundleError with a reason. Nothing changes until `takeForge`. */
export const readForge = (text: string): Ledger => unpackLedger(text);
export async function takeForge(theirs: Ledger, how: 'merge' | 'replace'): Promise<void> {
  if (how === 'merge') {
    set(merge(ledger.peek(), theirs));
    return vault.flush();
  }
  await vault.replace(theirs);
  set(vault.ledger);
}
