import type { ClassId, Input, Limits } from '../types';
import { pilot, wish } from './pilot';
import { World } from './world';

/** Whole nights played by the pilot, to see whether the numbers in ./data.ts are fair. `npm test` only plays the first minutes. */

export interface Report {
  won: boolean;
  time: number;
  level: number;
  kills: number;
  /** Seconds until Morok fell, or 0 when he never came. */
  morok: number;
  /** By minute: the level, how many of the dead were around, the fire, and the health of the first hero. */
  minutes: { level: number; foes: number; fire: number; hp: number }[];
  gifts: Partial<Record<string, number>>[];
}

export interface Trial {
  seed: number;
  classes: ClassId[];
  limits?: Limits;
  /** Stops here, in seconds. */
  until?: number;
  /** still: nobody moves. deathless: wounds do not count. */
  way?: 'still' | 'deathless';
}

/** Looks around ten times a second, like somebody who is not very quick. */
const LOOKS = 6;

export function night({ seed, classes, limits = { foes: 420, souls: 260 }, until = 1800, way }: Trial): Report {
  const w = new World({ seed, heroes: classes.map((cls, id) => ({ id, cls, name: cls })), limits });
  const inputs: Partial<Record<number, Input>> = {};
  const minutes: Report['minutes'] = [];
  for (let i = 0; w.phase !== 'over' && w.time < until; i++) {
    if (w.choice) for (const h of w.heroes) w.take(h.id, wish(w, h.id));
    if (i % LOOKS === 0 && way !== 'still') for (const h of w.heroes) inputs[h.id] = pilot(w, h.id);
    if (way === 'still') for (const h of w.heroes) inputs[h.id] = { x: 0, z: 0, aim: null, act: true };
    if (way === 'deathless') for (const h of w.heroes) h.hp = h.maxHp;
    w.step(1 / 60, inputs);
    w.deeds();
    if (w.time >= minutes.length * 60) minutes.push({ level: w.level, foes: w.foes.length, fire: w.fire, hp: w.heroes[0].hp / w.heroes[0].maxHp });
  }
  const { won, time, level, kills } = w.outcome ?? { won: false, time: w.time, level: w.level, kills: w.kills };
  return { won, time, level, kills, morok: Math.max(0, time - 1200), minutes, gifts: w.heroes.map((h) => h.gifts) };
}
