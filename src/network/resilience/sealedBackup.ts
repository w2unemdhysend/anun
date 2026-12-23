import { compareStamps, type Stamp } from './snapshotSync';

/**
 * Where the full table comes from when the host is gone.
 *
 * Only the host knows all hands, and each guest is sent no more than its own seat may see. So the host hands out the
 * whole table in advance, encrypted with a fresh key, and splits that key between a few guests (Shamir's scheme).
 * One guest alone holds noise. When the host dies, more than half of them give their parts to the one who takes over.
 *
 * What this does and does not promise: a curious guest cannot read the hands during the match, not even with the
 * developer tools open. Enough guests who work together on purpose can. Whoever becomes the host sees everything,
 * exactly like every host before, and somebody with a changed game could push forward while the host is away.
 */
export interface BackupPiece {
  stamp: Stamp;
  /** How many different pieces open it. */
  need: number;
  /** This keeper's part of the key: its number and 32 bytes, in base64. */
  share: string;
  iv: string;
  /** The encrypted table, the same for all keepers. */
  sealed: string;
}

/** More than half, so that two groups can never open the same table without each other. */
export const majority = (keepers: number): number => (keepers ? Math.floor(keepers / 2) + 1 : 0);

type Bytes = Uint8Array<ArrayBuffer>;
const KEY = 32;

function toText(b: Bytes): string {
  let s = '';
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s);
}
const toBytes = (s: string): Bytes => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/* ------------------------------------------------------------ splitting a key: arithmetic in GF(256) */

function times(a: number, b: number): number {
  let r = 0;
  for (; b; b >>= 1) {
    if (b & 1) r ^= a;
    a = (a << 1) ^ (a & 128 ? 0x11b : 0);
  }
  return r;
}
/** a to the power of 254, which is 1 / a here. */
function inverse(a: number): number {
  let r = 1;
  for (let i = 0; i < 254; i++) r = times(r, a);
  return r;
}

/** Every byte of the key is where a random curve crosses zero. `need` points give the curve away, one less gives nothing. */
function split(key: Bytes, count: number, need: number): Bytes[] {
  const curve = crypto.getRandomValues(new Uint8Array(KEY * (need - 1)));
  return Array.from({ length: count }, (_, i) => {
    const x = i + 1;
    const share = new Uint8Array(1 + KEY);
    share[0] = x;
    for (let b = 0; b < KEY; b++) {
      let y = 0;
      for (let c = need - 2; c >= 0; c--) y = times(y, x) ^ curve[c * KEY + b]!;
      share[1 + b] = times(y, x) ^ key[b]!;
    }
    return share;
  });
}

function combine(shares: Bytes[]): Bytes {
  const key = new Uint8Array(KEY);
  for (const s of shares) {
    let weight = 1;
    for (const o of shares) if (o !== s) weight = times(weight, times(o[0]!, inverse(o[0]! ^ s[0]!)));
    for (let b = 0; b < KEY; b++) key[b] = key[b]! ^ times(weight, s[1 + b]!);
  }
  return key;
}

/* ------------------------------------------------------------ sealing */

/** Ties the content to its version, so that an old table cannot be passed off as a newer one. */
const label = (p: Pick<BackupPiece, 'stamp' | 'need'>): Bytes => new TextEncoder().encode(`anun-backup ${p.stamp.term} ${p.stamp.version} ${p.need}`);

/** Call it with every new version of the table, and send each keeper its own piece. `state` has to be plain JSON. */
export async function sealBackup(state: unknown, stamp: Stamp, keepers: readonly string[], need = majority(keepers.length)): Promise<Map<string, BackupPiece>> {
  if (!keepers.length || need < 1 || need > keepers.length) return new Map();
  const raw = crypto.getRandomValues(new Uint8Array(KEY));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
  const params = { name: 'AES-GCM', iv, additionalData: label({ stamp, need }) };
  const sealed = toText(new Uint8Array(await crypto.subtle.encrypt(params, key, new TextEncoder().encode(JSON.stringify(state)))));
  const shares = split(raw, keepers.length, need);
  return new Map(keepers.map((id, i) => [id, { stamp: { ...stamp }, need, share: toText(shares[i]!), iv: toText(iv), sealed }]));
}

/** Pieces of one and the same version. null when there are too few of them, or when any of them is not genuine. */
export async function openBackup<S>(pieces: readonly BackupPiece[]): Promise<S | null> {
  const first = pieces[0];
  if (!first) return null;
  try {
    const shares = new Map(pieces.map((p) => [p.share, toBytes(p.share)]));
    if (shares.size < first.need) return null;
    const raw = combine([...shares.values()].slice(0, first.need));
    const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
    const params = { name: 'AES-GCM', iv: toBytes(first.iv), additionalData: label(first) };
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt(params, key, toBytes(first.sealed)))) as S;
  } catch {
    return null;
  }
}

/**
 * What a keeper holds on to. The newest piece alone is not enough: when the host dies in the middle of sending,
 * some keepers have the last version and others only the one before it.
 */
export function keepPiece(kept: readonly BackupPiece[], piece: BackupPiece, max = 3): BackupPiece[] {
  return [...kept, piece].sort((a, b) => compareStamps(a.stamp, b.stamp)).slice(-max);
}
