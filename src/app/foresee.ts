import type { Design } from '../profile/design';
import { live } from './live';
import { shown } from './profile';

/** Milliseconds somebody has to stay on a tile before it looks as if they mean it. */
const DWELL = 120;
let dwelling: ReturnType<typeof setTimeout> | undefined;

/** For a button that changes the arena. It is set up as soon as somebody seems to want it, so a click finds it ready. */
export const foresee = (design: Partial<Design>) => {
  const now = (): void => {
    clearTimeout(dwelling);
    const { theme, world } = { ...shown.peek(), ...design };
    live.arena?.foresee(theme, world);
  };
  return {
    onPointerEnter: (): void => {
      clearTimeout(dwelling);
      dwelling = setTimeout(now, DWELL);
    },
    onPointerLeave: (): void => clearTimeout(dwelling),
    onPointerDown: now,
  };
};
