import { useEffect, useState } from 'preact/hooks';
import { calm } from '../../../../app/settings';

const out = (k: number): number => 1 - (1 - k) ** 3;

/** A number that runs to where it belongs. It stands still in Eye-Comfort, and never waits for a tab that nobody looks at. */
export function useCount(to: number, { from = 0, ms = 700, wait = 0, go = true }: { from?: number; ms?: number; wait?: number; go?: boolean } = {}): number {
  const [now, setNow] = useState(calm.peek() && go ? to : from);
  useEffect(() => {
    if (!go) return setNow(from);
    if (calm.peek()) return setNow(to);
    const start = performance.now() + wait;
    let raf = 0;
    const end = setTimeout(() => {
      cancelAnimationFrame(raf);
      setNow(to);
    }, wait + ms);
    const frame = (t: number): void => {
      setNow(from + (to - from) * out(Math.min(1, Math.max(0, (t - start) / ms))));
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(end);
    };
  }, [to, from, ms, wait, go]);
  return now;
}
