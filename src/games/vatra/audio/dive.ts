/** Above everything one can hear: the filter is open. */
export const CLEAR = 20000;
/** Shuts a filter for a moment, as if the ears were under water, and opens it slowly again. `soft`: it only gets a little duller. */
export function dive(f: BiquadFilterNode, now: number, soft: boolean): void {
  const q = f.frequency;
  q.cancelScheduledValues(now);
  q.setValueAtTime(Math.max(200, q.value), now);
  q.exponentialRampToValueAtTime(soft ? 2600 : 420, now + (soft ? 0.5 : 0.22));
  q.setValueAtTime(soft ? 2600 : 420, now + (soft ? 0.6 : 0.55));
  q.exponentialRampToValueAtTime(CLEAR, now + 2.2);
}
