/**
 * Which state of the match something belongs to. The version grows by at least one with every change and never falls.
 * A new host starts a new term, so its first word already beats everything the old one ever said.
 */
export interface Stamp {
  term: number;
  version: number;
}

/** Above zero when a is the newer one. */
export const compareStamps = (a: Stamp, b: Stamp): number => a.term - b.term || a.version - b.version;

/* ------------------------------------------------------------ what changed */

type Key = string | number;
/** One change at one place: a new value, a key that is gone, or a stretch of a list replaced by other items. */
export type Op = { at: Key[]; set: unknown } | { at: Key[]; del: true } | { at: Key[]; from: number; cut: number; put: unknown[] };
export type Patch = Op[];

type Dict = Record<string, unknown>;
const isDict = (v: unknown): v is Dict => typeof v === 'object' && v !== null && !Array.isArray(v);
const size = (v: unknown): number => JSON.stringify(v).length;
/** A copy as the other side will see it: what JSON cannot carry is gone. */
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** The same text for the same value, whatever order its keys were added in. */
const canonical = (v: unknown): string =>
  JSON.stringify(v, (_, x: unknown) => (isDict(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));

/** FNV-1a. It finds copies that drifted apart by accident and is no protection against anybody. */
function checksum(v: unknown): number {
  let h = 0x811c9dc5;
  for (const c of canonical(v)) h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193);
  return h >>> 0;
}

/** The changes that lead from a to b. Both have to be plain JSON. */
export function diff(a: unknown, b: unknown, at: Key[] = []): Patch {
  const whole: Patch = [{ at, set: b }];
  let ops: Patch;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length === b.length) ops = b.flatMap((v, i) => diff(a[i], v, [...at, i]));
    else {
      const same = (i: number, j: number): boolean => canonical(a[i]) === canonical(b[j]);
      const short = Math.min(a.length, b.length);
      let head = 0;
      while (head < short && same(head, head)) head++;
      let tail = 0;
      while (tail < short - head && same(a.length - 1 - tail, b.length - 1 - tail)) tail++;
      ops = [{ at, from: head, cut: a.length - head - tail, put: b.slice(head, b.length - tail) }];
    }
  } else if (isDict(a) && isDict(b)) {
    ops = [
      ...Object.keys(a).flatMap((k): Patch => (Object.hasOwn(b, k) ? [] : [{ at: [...at, k], del: true }])),
      ...Object.entries(b).flatMap(([k, v]): Patch => (Object.hasOwn(a, k) ? diff(a[k], v, [...at, k]) : [{ at: [...at, k], set: v }])),
    ];
  } else return a === b ? [] : whole;
  // Many small changes can be longer than the thing itself.
  return ops.length && size(ops) > size(whole) ? whole : ops;
}

/** Returns a changed copy. Throws when the patch does not fit. */
export function applyPatch(base: unknown, patch: Patch): unknown {
  const root = { '': copy(base) };
  for (const op of patch) {
    const path: Key[] = ['', ...op.at];
    // An own key by that name would be harmless, but assigning it changes what the object is.
    if (path.includes('__proto__')) throw new Error('bad patch');
    let spot: unknown = root;
    const enter = (key: Key): void => {
      if (typeof spot !== 'object' || spot === null || !Object.hasOwn(spot, key)) throw new Error('bad patch');
      spot = (spot as Dict)[key];
    };
    if ('put' in op) {
      path.forEach(enter);
      if (!Array.isArray(spot)) throw new Error('bad patch');
      spot.splice(op.from, op.cut, ...op.put);
      continue;
    }
    const last = path.pop()!;
    path.forEach(enter);
    if (typeof spot !== 'object' || spot === null) throw new Error('bad patch');
    if ('del' in op) delete (spot as Dict)[last];
    else (spot as Dict)[last] = op.set;
  }
  return root[''];
}

/* ------------------------------------------------------------ the two ends */

/** One of these answers a returning peer completely. `from` is the version that a delta builds on. */
export type SyncMessage<V> = { t: 'full'; stamp: Stamp; state: V } | { t: 'delta'; stamp: Stamp; from: number; patch: Patch; sum: number };

/** How many versions back a peer can be and still catch up with a delta. */
const KEEP = 24;
/** A reloaded host can be behind its guests by a few moves. More than this is a made-up number. */
const LEAP = 1000;

/** The host's end. It only ever handles views, which are already cut down to what each seat may know. */
export class SnapshotHost<V> {
  private readonly history = new Map<string, { stamp: Stamp; view: V }[]>();
  private now: Stamp;

  /** Continues from this stamp: the next publish() is one version later. */
  constructor(
    start: Stamp = { term: 0, version: 0 },
    private readonly keep = KEEP,
  ) {
    this.now = { ...start };
  }

  get stamp(): Stamp {
    return { ...this.now };
  }

  /** After every change, with the view of every seat, also of those who are away. Returns what to send to each. */
  publish(views: ReadonlyMap<string, V>): Map<string, SyncMessage<V>> {
    this.now = { term: this.now.term, version: this.now.version + 1 };
    const out = new Map<string, SyncMessage<V>>();
    for (const [seat, view] of views) {
      const before = this.history.get(seat)?.at(-1);
      this.push(seat, copy(view));
      out.set(seat, this.message(seat, before));
    }
    return out;
  }

  /** The one answer to a peer who says what it has. null for a seat that has no view yet. */
  catchUp(seat: string, have: Stamp | null): SyncMessage<V> | null {
    const last = this.history.get(seat)?.at(-1);
    if (!last) return null;
    if (have && have.term === this.now.term && have.version > this.now.version && have.version - this.now.version <= LEAP) {
      // This host reloaded from an older save, and the guest has seen numbers that are about to be used again.
      this.now = { term: this.now.term, version: have.version + 1 };
    }
    if (compareStamps(last.stamp, this.now) < 0) this.push(seat, last.view);
    return this.message(seat, have ? this.history.get(seat)!.find((h) => compareStamps(h.stamp, have) === 0) : undefined);
  }

  private push(seat: string, view: V): void {
    const list = this.history.get(seat) ?? [];
    list.push({ stamp: this.now, view });
    this.history.set(seat, list.slice(-this.keep));
  }

  private message(seat: string, base: { stamp: Stamp; view: V } | undefined): SyncMessage<V> {
    const { stamp, view } = this.history.get(seat)!.at(-1)!;
    const full: SyncMessage<V> = { t: 'full', stamp, state: view };
    if (!base) return full;
    const delta: SyncMessage<V> = { t: 'delta', stamp, from: base.stamp.version, patch: diff(base.view, view), sum: checksum(view) };
    return size(delta) < size(full) ? delta : full;
  }
}

export type Taken<V> =
  | { kind: 'applied'; state: V }
  /** Older than what is on screen, or the same. Nothing to do. */
  | { kind: 'stale' }
  /** Something is missing. Tell the host `have`, and catchUp() answers with everything at once. */
  | { kind: 'gap'; have: Stamp | null };

/** The guest's end. Send its `stamp` along with every hello. */
export class SnapshotGuest<V> {
  state: V | null = null;
  private at: Stamp | null = null;
  /** The copy turned out to be wrong. Only a whole view can repair it. */
  private broken = false;

  get stamp(): Stamp | null {
    return this.broken || !this.at ? null : { ...this.at };
  }

  take(m: SyncMessage<V>): Taken<V> {
    const ahead = this.at ? compareStamps(m.stamp, this.at) : 1;
    if (ahead < 0 || (ahead === 0 && !(this.broken && m.t === 'full'))) return { kind: 'stale' };
    if (m.t === 'full') return this.accept(m.stamp, m.state);
    if (this.broken || !this.at || m.stamp.term !== this.at.term || m.from !== this.at.version) return { kind: 'gap', have: this.stamp };
    try {
      const next = applyPatch(this.state, m.patch) as V;
      if (checksum(next) === m.sum) return this.accept(m.stamp, next);
    } catch {
      // A patch that does not fit means the same as a wrong sum.
    }
    this.broken = true;
    return { kind: 'gap', have: null };
  }

  private accept(stamp: Stamp, state: V): Taken<V> {
    this.at = { ...stamp };
    this.state = state;
    this.broken = false;
    return { kind: 'applied', state };
  }
}
