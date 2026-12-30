import { Replica, Sender } from '../sim/wire';
import { World } from '../sim/world';
import type { Makers } from './side';

/** The real rules. */
export const rules: Makers = {
  night: (o) => {
    const world = new World(o);
    return { world, post: () => new Sender(world) };
  },
  copy: (seat) => new Replica(seat),
};
