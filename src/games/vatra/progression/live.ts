import { signal, type Signal } from '@preact/signals';
import { idbShelf } from '../../../app/idb';
import { credit, progress } from '../../../app/profile';
import { textStore } from '../../../app/storage';
import { load, type Satchel } from '../maps/satchel';
import { buy, dayOf, ledgerOf, merge, setOpen, type Ledger, type PassiveId } from './forge';
import { bringHome, cleanHaul, type Fresh, type Haul } from './haul';
import { rewardsDue, rewardStep } from './rewards';
import { packLedger, unpackLedger, Vault } from './store';

const vault = new Vault(textStore('localStorage'), idbShelf('anun-vatra'));

/** The record of the player. Read it with `.value`, change it only through the functions below. */
export const ledger = signal<Ledger>(ledgerOf(null, load()));
/** false until it has been read from disk. Before that there is only the satchel in it. */
export const ready = signal(false);

let bag: Signal<Satchel> | null = null;

/** Everything new goes this way: into the picture, onto the shelf, into the satchel of the altar and to the profile of ANUN.io. */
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

/** A run is over, whichever way. What comes back is new and belongs on the page at the end. */
export function takeHome(haul: Haul): Fresh[] {
  const { ledger: next, news } = bringHome(ledger.peek(), cleanHaul(haul));
  set(next);
  // A run also ends when somebody closes the page, and then there is no time for the shelf.
  vault.leave();
  return news;
}

/* ------------------------------------------------------------ files */

export const exportForge = (): { name: string; blob: Blob } => ({ name: `VATRA ${dayOf()}.anun`, blob: new Blob([packLedger(ledger.peek())], { type: 'application/json' }) });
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
