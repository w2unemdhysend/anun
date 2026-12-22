/**
 * Transport boundary. The game only ever talks to these interfaces, so replacing PeerJS
 * with Trystero, WebSockets or anything else means writing one new NetworkAdapter.
 */
export interface Link {
  send(data: unknown): void;
  onData(cb: (data: unknown) => void): void;
  onClose(cb: () => void): void;
  close(): void;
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

/** Invite links always use a query parameter, so static hosts never need rewrite rules. */
export function inviteUrl(code: string): string {
  const url = new URL(location.href);
  url.hash = '';
  const net = url.searchParams.get('net');
  url.search = '';
  url.searchParams.set('room', code);
  if (net) url.searchParams.set('net', net);
  return url.toString();
}
