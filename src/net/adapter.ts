/**
 * Transport boundary. The game only ever talks to these interfaces, so replacing PeerJS
 * with Trystero, WebSockets or anything else means writing one new NetworkAdapter.
 */
export interface Link {
  /** Set when the messages take the backup path. */
  readonly relayed?: boolean;
  /**
   * A second, quick way next to the first one, for games in which only the latest news counts. It opens when a game
   * asks for it, on both ends. Absent where there is none: then everything has to go through send().
   */
  readonly quick?: Quick;
  send(data: unknown): void;
  onData(cb: (data: unknown) => void): void;
  onClose(cb: () => void): void;
  close(): void;
}

/** Packets may be lost or overtake each other here, but one that is lost never holds up the rest. */
export interface Quick {
  /** Nothing goes out before that, or after the line has closed. */
  readonly open: boolean;
  /** At most about 1100 bytes, or the packet is cut up and gets lost more easily. Left out while the line is full. */
  send(bytes: ArrayBuffer): void;
  onData(cb: (bytes: ArrayBuffer) => void): void;
}

export interface HostPort {
  /** Fires once per guest, when its channel is open. */
  onGuest(cb: (link: Link) => void): void;
  close(): void;
}

export type NetErrorCode = 'taken' | 'notFound' | 'network' | 'unsupported';

export class NetError extends Error {
  constructor(readonly code: NetErrorCode) {
    super(code);
  }
}

export interface NetworkAdapter {
  readonly name: string;
  /** Claims a room code. Rejects with NetError('taken') when somebody already hosts it. */
  host(code: string): Promise<HostPort>;
  /** Connects to the host of a room. Rejects with NetError('notFound') when there is none. */
  join(code: string): Promise<Link>;
}

/** No 0/O, 1/I/L: codes survive being read out loud. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 6;

export function newRoomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}

export const cleanCode = (raw: string): string =>
  raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, CODE_LENGTH);

/**
 * Invites lead to public/join/index.html: a page of its own, so chats show an invite and not just the game.
 * It sends people on to ?room=CODE, which works as a link too.
 */
export function inviteUrl(code: string, page = location.href, base = import.meta.env.BASE_URL): string {
  const url = new URL('join', new URL(base, page));
  const net = new URL(page).searchParams.get('net');
  if (net) url.searchParams.set('net', net);
  url.hash = code;
  return url.toString();
}

/** The room code in what somebody typed or pasted: the code itself or an invite link of either kind. */
export const codeIn = (raw: string): string => cleanCode(/(?:\/join\b[^#\s]*#|[?&]room=)([A-Za-z0-9]+)/.exec(raw)?.[1] ?? raw);

/** An invitation to VATRA. The word in front tells it from the rooms of the card games: join/index.html sends people on to ?vatra=CODE. */
export const vatraUrl = (code: string, page?: string, base?: string): string => inviteUrl(`VATRA-${code}`, page, base);

/** The same as codeIn, for a room of VATRA. */
export const vatraCodeIn = (raw: string): string => cleanCode(/(?:\bVATRA-|[?&]vatra=)([A-Za-z0-9-]*)/i.exec(raw)?.[1] ?? codeIn(raw));
