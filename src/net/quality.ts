/** What the Wi-Fi sign shows. */
export type Signal = 'strong' | 'weak' | 'poor' | 'connecting' | 'offline';

/** An answer this late, in milliseconds, means the line is probably down, even if nobody has said so yet. */
export const OVERDUE = 5000;
/** Rising above the first number loses a bar, and only falling under the second brings it back. */
const WEAK = [280, 220] as const;
const POOR = [700, 550] as const;

/** Round trips to the host, smoothed so that one slow answer does not move the sign. */
export class Meter {
  /** Smoothed round trip in milliseconds, or null before the first answer. */
  rtt: number | null = null;
  /** Time of the oldest question nobody has answered yet. */
  private asked: number | null = null;
  private bars: 'strong' | 'weak' | 'poor' = 'strong';

  sent(now: number): void {
    this.asked ??= now;
  }

  heard(now: number): void {
    if (this.asked === null) return;
    const ms = Math.max(0, now - this.asked);
    this.asked = null;
    this.rtt = this.rtt === null ? ms : this.rtt * 0.7 + ms * 0.3;
    const over = ([up, down]: readonly [number, number], was: boolean): boolean => this.rtt! > (was ? down : up);
    this.bars = over(POOR, this.bars === 'poor') ? 'poor' : over(WEAK, this.bars !== 'strong') ? 'weak' : 'strong';
  }

  /** The bars right now, or null while the line is silent. */
  at(now: number): 'strong' | 'weak' | 'poor' | null {
    if (this.rtt === null || (this.asked !== null && now - this.asked > OVERDUE)) return null;
    return this.bars;
  }
}

export interface Line {
  /** none: a table on this device only, where there is no connection to speak of. */
  role: 'none' | 'host' | 'guest';
  /** What the browser says about the internet. */
  online: boolean;
  /** A room is being opened, joined or joined again. */
  joining: boolean;
}

export function signalOf(line: Line, meter: Meter, now: number): Signal | null {
  if (line.role === 'none') return null;
  const lost: Signal = line.online ? 'connecting' : 'offline';
  if (line.joining) return lost;
  if (line.role === 'host') return line.online ? 'strong' : 'offline';
  // On a home network the table can be reached without any internet, so an answer counts for more than the browser's word.
  return meter.at(now) ?? lost;
}
