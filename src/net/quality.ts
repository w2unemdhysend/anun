import { toSignal, type PeerHealth } from '../network/resilience/heartbeatMonitor';

/** What the Wi-Fi sign shows. */
export type Signal = 'strong' | 'weak' | 'poor' | 'connecting' | 'offline';

export interface Line {
  /** none: a table on this device only, where there is no connection to speak of. */
  role: 'none' | 'host' | 'guest';
  /** What the browser says about the internet. */
  online: boolean;
  /** A room is being opened, joined or joined again. */
  joining: boolean;
}

/** `health` is a guest's line to the host, or null while there is none. */
export function signalOf(line: Line, health: PeerHealth | null): Signal | null {
  if (line.role === 'none') return null;
  const lost: Signal = line.online ? 'connecting' : 'offline';
  if (line.joining) return lost;
  if (line.role === 'host') return line.online ? 'strong' : 'offline';
  // On a home network the table can be reached without any internet, so an answer counts for more than the browser's word.
  return health && (health.state === 'strong' || health.state === 'weak') ? toSignal(health) : lost;
}
