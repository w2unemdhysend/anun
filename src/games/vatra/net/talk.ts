import { isPicture } from '../../../profile/bundle';
import { isAvatar } from '../../../profile/cosmetics';
import { BOONS, CHARMS, CLASSES, CRAFTS, type ClassId, type GiftId, type Limits } from '../types';

/**
 * What the host and the guests of a room say to each other. Whatever comes in is read by readGuest and readHost
 * first: they give back exactly what they know, or null, so nothing behind them has to be afraid of a message.
 */

/** Raise it whenever messages or the rules change, so that nobody plays with an old version. */
export const VERSION = 1;
export const PLAYERS = 4;
const MAX_NAME = 16;
/** Less than this and the night would be empty, whatever a device says about itself. */
const FEWEST = 40;
const MOST = 2000;
/** The longest text a packet may arrive in. */
const MAX_TEXT = 8000;
/** Nothing in the vault is farther away than that. */
const FAR = 200;

export interface Member {
  /** Everybody may know it. The token of a player stays between that player and the host. */
  id: string;
  seat: number;
  name: string;
  avatar: string;
  cls: ClassId;
  ready: boolean;
  host: boolean;
  /** false: the line is down. In a match the hero waits for its player. */
  here: boolean;
  way: 'self' | 'direct' | 'relayed';
}

export interface Room {
  members: Member[];
  playing: boolean;
  paused: boolean;
}

/** elsewhere: the same player has come in from another tab. */
export type Refusal = 'full' | 'running' | 'version' | 'elsewhere';

export interface Hello {
  t: 'hello';
  v: number;
  token: string;
  name: string;
  avatar: string;
  cls: ClassId;
  limits: Limits;
  /** This browser has the quick way. */
  quick: boolean;
}

export type FromGuest =
  | Hello
  | { t: 'pick'; cls: ClassId }
  | { t: 'ready'; on: boolean }
  /** The gift goes along: a late answer must not take something from the next choice. */
  | { t: 'take'; index: number; gift: GiftId }
  /** A Walk as text, where there is no quick way. */
  | { t: 'walk'; b: string }
  /** "I am still here", when there was nothing else to say. The host says it too. */
  | { t: 'ping' }
  | { t: 'bye' };

export type FromHost =
  | { t: 'welcome'; id: string; quick: boolean }
  | { t: 'refused'; why: Refusal }
  | { t: 'room'; room: Room }
  /** A picture somebody has made. It goes out once, and the room only says "img". */
  | { t: 'face'; id: string; data: string }
  | { t: 'start'; round: number; room: Room; whole: unknown }
  /** What the rules have to tell. `sure` can be null. `quick` is only in use where there is no quick way. */
  | { t: 'news'; round: number; sure: unknown; quick: string[] }
  | { t: 'ping' }
  | { t: 'bye' };

/* ------------------------------------------------------------ reading */

type Raw = Record<string, unknown>;
const isRaw = (v: unknown): v is Raw => typeof v === 'object' && v !== null;
const isOne = <T extends string>(v: unknown, all: readonly T[]): v is T => (all as readonly unknown[]).includes(v);
const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;
const isRound = (v: unknown): v is number => Number.isInteger(v);
const isIndex = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < PLAYERS;
const GIFTS: readonly GiftId[] = [...BOONS, ...CHARMS, ...Object.values(CRAFTS).flat()];

export const isClass = (v: unknown): v is ClassId => isOne(v, CLASSES);

export function cleanName(raw: unknown): string {
  const seen = (typeof raw === 'string' ? raw : '').slice(0, 200).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, '');
  // By whole characters: half an emoji is a black box.
  return [...seen.trim()].slice(0, MAX_NAME).join('').trim() || 'Player';
}
export const cleanAvatar = (raw: unknown): string => (isAvatar(raw) || isPicture(raw) ? raw : 'p0');

const share = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(MOST, Math.max(FEWEST, v))) : FEWEST);
export const cleanLimits = (raw: unknown): Limits => {
  const { foes, souls } = isRaw(raw) ? raw : {};
  return { foes: share(foes), souls: share(souls) };
};

function readHello(m: Raw): Hello | null {
  if (!isText(m.token, 100) || !isClass(m.cls)) return null;
  return { t: 'hello', v: VERSION, token: m.token, name: cleanName(m.name), avatar: cleanAvatar(m.avatar), cls: m.cls, limits: cleanLimits(m.limits), quick: m.quick === true };
}

/** `old`: a hello from another version. Whatever else it says may mean something different there. */
export function readGuest(m: unknown): FromGuest | { t: 'old' } | null {
  if (!isRaw(m)) return null;
  switch (m.t) {
    case 'hello':
      return m.v === VERSION ? readHello(m) : { t: 'old' };
    case 'pick':
      return isClass(m.cls) ? { t: 'pick', cls: m.cls } : null;
    case 'ready':
      return typeof m.on === 'boolean' ? { t: 'ready', on: m.on } : null;
    case 'take':
      return isIndex(m.index) && isOne(m.gift, GIFTS) ? { t: 'take', index: m.index, gift: m.gift } : null;
    case 'walk':
      return isText(m.b, MAX_TEXT) ? { t: 'walk', b: m.b } : null;
    case 'ping':
    case 'bye':
      return { t: m.t };
    default:
      return null;
  }
}

function readMember(m: unknown): Member | null {
  if (!isRaw(m) || !isText(m.id, 40) || !isIndex(m.seat) || !isClass(m.cls)) return null;
  return {
    id: m.id,
    seat: m.seat,
    name: cleanName(m.name),
    avatar: m.avatar === 'img' ? 'img' : cleanAvatar(m.avatar),
    cls: m.cls,
    ready: m.ready === true,
    host: m.host === true,
    here: m.here === true,
    way: isOne(m.way, ['self', 'direct', 'relayed'] as const) ? m.way : 'direct',
  };
}

function readRoom(m: unknown): Room | null {
  if (!isRaw(m) || !Array.isArray(m.members) || m.members.length > PLAYERS) return null;
  const members = m.members.map(readMember);
  return members.every((x) => x !== null) ? { members, playing: m.playing === true, paused: m.paused === true } : null;
}

export function readHost(m: unknown): FromHost | null {
  if (!isRaw(m)) return null;
  switch (m.t) {
    case 'welcome':
      return isText(m.id, 40) ? { t: 'welcome', id: m.id, quick: m.quick === true } : null;
    case 'refused':
      return isOne(m.why, ['full', 'running', 'version', 'elsewhere'] as const) ? { t: 'refused', why: m.why } : null;
    case 'room': {
      const room = readRoom(m.room);
      return room && { t: 'room', room };
    }
    case 'face':
      return isText(m.id, 40) && isPicture(m.data) ? { t: 'face', id: m.id, data: m.data } : null;
    case 'start': {
      const room = readRoom(m.room);
      return room && isRound(m.round) ? { t: 'start', round: m.round, room, whole: m.whole } : null;
    }
    case 'news':
      return isRound(m.round) && Array.isArray(m.quick) ? { t: 'news', round: m.round, sure: m.sure ?? null, quick: m.quick.filter((b) => isText(b, MAX_TEXT)) } : null;
    case 'ping':
    case 'bye':
      return { t: m.t };
    default:
      return null;
  }
}

/* ------------------------------------------------------------ small packets */

/** Where a guest is and what the player does there. It goes out twenty times a second, and only the newest one counts. */
export interface Walk {
  /** Which match of the room it belongs to. */
  round: number;
  n: number;
  x: number;
  z: number;
  face: number;
  moving: boolean;
  aim: number | null;
  act: boolean;
  /** How often the key of the skill has been pressed. A short press can fall between two packets, or get lost with one. */
  taps: number;
}

const WALK_SIZE = 24;
const MOVING = 1;
const ACT = 2;
const AIM = 4;

export function packWalk(w: Walk): ArrayBuffer {
  const v = new DataView(new ArrayBuffer(WALK_SIZE));
  v.setUint8(0, w.round);
  v.setUint8(1, (w.moving ? MOVING : 0) | (w.act ? ACT : 0) | (w.aim === null ? 0 : AIM));
  v.setUint8(2, w.taps);
  v.setUint32(4, w.n);
  [w.x, w.z, w.face, w.aim ?? 0].forEach((f, i) => v.setFloat32(8 + i * 4, f));
  return v.buffer;
}

export function readWalk(bytes: ArrayBuffer): Walk | null {
  if (bytes.byteLength !== WALK_SIZE) return null;
  const v = new DataView(bytes);
  const [x, z, face, aim] = [8, 12, 16, 20].map((at) => v.getFloat32(at)) as [number, number, number, number];
  if (![x, z, face, aim].every((f) => Math.abs(f) < FAR)) return null;
  const flags = v.getUint8(1);
  return { round: v.getUint8(0), n: v.getUint32(4), x, z, face, moving: !!(flags & MOVING), aim: flags & AIM ? aim : null, act: !!(flags & ACT), taps: v.getUint8(2) };
}

/** Puts the number of the match in front of a packet of the rules: one from the last match may still be on its way. */
export function sealed(round: number, bytes: ArrayBuffer): ArrayBuffer {
  const out = new Uint8Array(bytes.byteLength + 1);
  out[0] = round;
  out.set(new Uint8Array(bytes), 1);
  return out.buffer;
}
export const unsealed = (round: number, packet: ArrayBuffer): ArrayBuffer | null => (packet.byteLength > 1 && new Uint8Array(packet)[0] === (round & 255) ? packet.slice(1) : null);

/** The backup path turns everything into JSON, so bytes travel there as text. */
export const toText = (bytes: ArrayBuffer): string => btoa(Array.from(new Uint8Array(bytes), (b) => String.fromCharCode(b)).join(''));
export function fromText(text: string): ArrayBuffer | null {
  if (text.length > MAX_TEXT) return null;
  try {
    return Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer;
  } catch {
    return null;
  }
}
