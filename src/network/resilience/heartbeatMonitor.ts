import type { Signal } from '../../net/quality';

/** strong and weak: the peer answers. reconnecting: not right now. offline: silent for so long that others may act on it. */
export type PeerState = 'strong' | 'weak' | 'reconnecting' | 'offline';

export interface PeerHealth {
  state: PeerState;
  /** Smoothed round trip, or null before the first answer. */
  rttMs: number | null;
  /** How far answers usually are from that round trip. */
  jitterMs: number;
  /** The slow end of weak, for signs with one bar more. */
  poor: boolean;
}

export interface HealthChange {
  peer: string;
  was: PeerState;
  state: PeerState;
}

/** Rising above the first number of a pair loses a level, and only falling under the second brings it back. */
type Border = readonly [up: number, down: number];

/** The same numbers as src/net/quality.ts and SILENCE in src/net/host.ts, so that every part of the game agrees. */
export const HEARTBEAT = {
  /** An answer this late means the line is probably down. */
  overdueMs: 5000,
  /** Silence after which a peer counts as gone. */
  offlineMs: 14_000,
  weak: [280, 220] as Border,
  poor: [700, 550] as Border,
  jitter: [120, 80] as Border,
};

interface Peer {
  asked: { id: number; at: number }[];
  /** The last sign of life. */
  last: number;
  closed: boolean;
  /** Was lost, and has not answered in time since. Late answers alone never bring a peer back, or the sign would blink. */
  shaky: boolean;
  rtt: number | null;
  jitter: number;
  wobbly: boolean;
  level: 'strong' | 'weak' | 'poor';
  told: PeerState;
}

/**
 * Listens to the pulse of any number of peers. It sends nothing and sets no timers: the caller pings every few
 * seconds and calls check() about once a second. Give it a clock that cannot be set back, like performance.now.
 */
export class HeartbeatMonitor {
  private readonly peers = new Map<string, Peer>();
  private readonly limits: typeof HEARTBEAT;
  private ids = 0;
  private checked: number;

  constructor(
    private readonly now: () => number,
    limits: Partial<typeof HEARTBEAT> = {},
  ) {
    this.limits = { ...HEARTBEAT, ...limits };
    this.checked = now();
  }

  /** A new line to a peer. Starts from nothing, because the new line may take another route. */
  add(peer: string): void {
    const told = this.peers.get(peer)?.told ?? 'reconnecting';
    this.peers.set(peer, { asked: [], last: this.now(), closed: false, shaky: true, rtt: null, jitter: 0, wobbly: false, level: 'strong', told });
  }

  remove(peer: string): void {
    this.peers.delete(peer);
  }

  /** Call when a ping goes out. The number may travel with it, so that the answer can be matched exactly. */
  ping(peer: string): number {
    const id = ++this.ids;
    this.peers.get(peer)?.asked.push({ id, at: this.now() });
    return id;
  }

  /** Older tabs answer without a number. Channels keep their order, so that is the answer to the oldest question. */
  pong(peer: string, id?: number): void {
    const p = this.peers.get(peer);
    const i = id === undefined ? 0 : (p?.asked.findIndex((q) => q.id === id) ?? -1);
    const question = p?.asked[i];
    if (!p || !question) return;
    p.asked.splice(0, i + 1);
    p.last = this.now();
    const ms = Math.max(0, p.last - question.at);
    p.shaky = ms > this.limits.overdueMs;
    p.jitter += (Math.abs(ms - (p.rtt ?? ms)) - p.jitter) / 4;
    p.rtt = p.rtt === null ? ms : p.rtt * 0.7 + ms * 0.3;
    const over = (value: number, [up, down]: Border, was: boolean): boolean => value > (was ? down : up);
    p.wobbly = over(p.jitter, this.limits.jitter, p.wobbly);
    p.level = over(p.rtt, this.limits.poor, p.level === 'poor') ? 'poor' : over(p.rtt, this.limits.weak, p.level !== 'strong') ? 'weak' : 'strong';
  }

  /** Any other message. It proves that the peer is there, but says nothing about speed. */
  heard(peer: string): void {
    const p = this.peers.get(peer);
    if (!p || p.closed) return;
    if (this.quiet(p) > this.limits.overdueMs) p.shaky = true;
    p.last = this.now();
  }

  /** The channel reported its own end. add() opens the next one. */
  closed(peer: string): void {
    const p = this.peers.get(peer);
    if (p) p.closed = true;
  }

  health(peer: string): PeerHealth | null {
    const p = this.peers.get(peer);
    return p ? { state: this.stateOf(p), rttMs: p.rtt === null ? null : Math.round(p.rtt), jitterMs: Math.round(p.jitter), poor: p.level === 'poor' } : null;
  }

  /** What has changed since the last call. */
  check(): HealthChange[] {
    const now = this.now();
    // No checks for this long means that this device slept. Nobody else can be blamed for that silence.
    const slept = now - this.checked > this.limits.overdueMs;
    this.checked = now;
    const changes: HealthChange[] = [];
    for (const [peer, p] of this.peers) {
      if (slept) Object.assign(p, { asked: [], last: now, shaky: true });
      const state = this.stateOf(p);
      if (state !== p.told) changes.push({ peer, was: p.told, state });
      p.told = state;
    }
    return changes;
  }

  /** How long a peer has owed a sign of life. */
  private quiet(p: Peer): number {
    if (p.closed) return this.now() - p.last;
    return p.asked.length ? this.now() - Math.max(p.asked[0]!.at, p.last) : 0;
  }

  private stateOf(p: Peer): PeerState {
    const quiet = this.quiet(p);
    if (quiet > this.limits.offlineMs) return 'offline';
    if (p.closed || p.shaky || quiet > this.limits.overdueMs) return 'reconnecting';
    return p.level === 'strong' && !p.wobbly ? 'strong' : 'weak';
  }
}

const SIGNAL = { strong: 'strong', weak: 'weak', reconnecting: 'connecting', offline: 'offline' } satisfies Record<PeerState, Signal>;

/** The Wi-Fi sign of src/net/quality.ts. It has one bar more, which `poor` fills in. */
export const toSignal = (h: Pick<PeerHealth, 'state' | 'poor'>): Signal => (h.state === 'weak' && h.poor ? 'poor' : SIGNAL[h.state]);
