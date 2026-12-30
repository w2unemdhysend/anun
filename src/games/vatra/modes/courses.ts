import type { Realm } from '../realm/realm';
import { Arena } from './arena';
import { Course } from './course';
import { Drift } from './drift';
import { Expedition } from './expedition';
import { Gauntlet } from './gauntlet';
import { Masters } from './masters';

/** What decides about the goal in this place. Without a ground of its own a module is a dungeon like any other. */
export function courseOf(r: Realm): Course {
  if (r.mode !== 'depths') return new Course(r);
  const { module } = r.run;
  if (module === 'drift') return new Drift(r);
  if (module === 'masters') return new Masters(r);
  if (r.place.device) return module === 'gauntlet' ? new Gauntlet(r) : new Arena(r);
  return new Expedition(r);
}
