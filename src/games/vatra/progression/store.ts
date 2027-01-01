import type { FileStore, TextStore } from '../../../profile/storage';
import { BundleError } from '../../../profile/bundle';
import { caught, type Stash } from '../equipment/stash';
import type { Satchel } from '../maps/satchel';
import { forge, ledgerOf, raise, type Ledger } from './forge';

export const KEYS = {
  /** The satchel of maps/satchel.ts. It can be read without waiting, so the first picture is drawn from it. */
  bag: 'adun.vatra.satchel',
  /** On the shelf. */
  ledger: 'ledger',
  /** The same as text: where there is no shelf, and for the moment in which a page is closed. */
  spare: 'adun.vatra.ledger',
};

/** The record of this browser: in IndexedDB, or as text where that is blocked, or only in memory where both are. */
export class Vault {
  ledger: Ledger = forge(null);
  /** Another tab had something that this one did not know. */
  onchange: ((l: Ledger) => void) | null = null;
  private dirty = false;
  /** The stamp of what this tab has last seen on the shelf. */
  private seen = 0;
  /** And the gear in it: what another tab finds must not be lost, and what was broken up here must not come back. */
  private had: Stash = this.ledger.gear;
  private opened = false;
  /** A satchel that came while the shelf was still being read. */
  private early: Satchel | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly text: TextStore | null,
    private readonly files: FileStore,
    private readonly wait = 400,
  ) {}

  private read(key: string): unknown {
    try {
      return JSON.parse(this.text?.getItem(key) ?? 'null');
    } catch {
      return null;
    }
  }
  private write(key: string, value: object | null): void {
    try {
      if (value) this.text?.setItem(key, JSON.stringify(value));
      else this.text?.removeItem(key);
    } catch {
      // A full or blocked store only means that it is forgotten.
    }
  }

  async open(): Promise<Ledger> {
    // Before the first pause, so that nobody has put a fresh satchel over a missing one yet.
    const [bag, spare] = [this.read(KEYS.bag), this.read(KEYS.spare)];
    const kept = await this.files.get(KEYS.ledger).catch(() => null);
    const [a, b] = [kept ? forge(kept) : null, spare ? forge(spare) : null];
    const [newer, older] = a && b ? (b.at >= a.at ? [b, a] : [a, b]) : [a ?? b, null];
    this.ledger = ledgerOf(newer && older ? raise(newer, older) : newer, bag);
    // Where the old satchel was missing, a new one is only the empty beginning, and what the shelf knows is worth more.
    const { early } = this;
    if (early && (bag || !newer)) this.ledger = { ...this.ledger, bag: early };
    this.seen = a?.at ?? 0;
    this.had = a?.gear ?? this.ledger.gear;
    this.opened = true;
    if (!bag) this.write(KEYS.bag, this.ledger.bag);
    if (!a || b || early) {
      this.dirty = true;
      await this.flush();
    }
    return this.ledger;
  }

  /** Takes the next state. What the altar needs is written at once, the rest after a moment. */
  keep(next: Ledger): void {
    this.ledger = { ...next, at: Math.max(Date.now(), this.ledger.at + 1) };
    this.write(KEYS.bag, next.bag);
    this.dirty = true;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), this.wait);
  }
  /** Only ash, stones or settings have changed. */
  tuck(bag: Satchel): void {
    if (!this.opened) {
      this.early = bag;
      this.write(KEYS.bag, bag);
    } else if (bag !== this.ledger.bag) this.keep({ ...this.ledger, bag, tier: this.ledger.open ? this.ledger.tier : Math.max(this.ledger.tier, bag.deep) });
  }

  async flush(): Promise<void> {
    clearTimeout(this.timer);
    if (!this.dirty) return;
    this.dirty = false;
    const mine = this.ledger;
    try {
      const other = await this.files.get(KEYS.ledger);
      let next = mine;
      const theirs = other ? forge(other) : null;
      if (theirs && theirs.at !== this.seen) next = { ...raise(mine, theirs), gear: caught(mine.gear, this.had, theirs.gear) };
      await this.files.put(KEYS.ledger, next);
      this.seen = next.at;
      this.had = next.gear;
      this.write(KEYS.spare, null);
      if (next === mine) return;
      this.ledger = this.ledger === mine ? next : { ...raise(this.ledger, next), gear: caught(this.ledger.gear, mine.gear, next.gear) };
      this.onchange?.(this.ledger);
    } catch {
      this.write(KEYS.spare, this.ledger);
    }
  }

  /** The page goes away. A shelf may not have the time to finish, plain text does. */
  leave(): void {
    if (!this.dirty) return;
    this.write(KEYS.spare, this.ledger);
    void this.flush();
  }

  /** Another record in the place of this one, and nothing of the old one stays. */
  async replace(next: Ledger): Promise<void> {
    this.keep(next);
    clearTimeout(this.timer);
    this.dirty = false;
    try {
      await this.files.put(KEYS.ledger, this.ledger);
      this.seen = this.ledger.at;
      this.had = this.ledger.gear;
      this.write(KEYS.spare, null);
    } catch {
      this.write(KEYS.spare, this.ledger);
    }
  }
}

/* ------------------------------------------------------------ files */

const APP = 'adun.io/vatra';
/** In files from before 2027. */
const FORMER = 'anun.io/vatra';
const VERSION = 1;
/** The record as the text of an .adun file, in the same wrapping as a whole profile. */
export const packLedger = (l: Ledger): string => JSON.stringify({ app: APP, ...l, v: VERSION });

/** Throws a BundleError when the file is not one of these. */
export function unpackLedger(text: string): Ledger {
  let raw: Record<string, unknown> | null;
  try {
    raw = JSON.parse(text) as Record<string, unknown>;
  } catch {
    // A cut-off file still starts with our own mark.
    throw new BundleError(text.includes(APP) || text.includes(FORMER) ? 'damaged' : 'foreign');
  }
  if (!raw || typeof raw !== 'object' || (raw.app !== APP && raw.app !== FORMER)) throw new BundleError('foreign');
  if (typeof raw.v !== 'number' || raw.v > VERSION) throw new BundleError('newer');
  return forge(raw);
}
