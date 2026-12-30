import { omen } from '../../enemies/omens';
import { throwAt, timeOf } from '../../physics/flight';
import { floorAt, openAt, vaultAt } from '../../world/ground';
import { FOES, type Blow } from '../kinds';
import { apart, arrives, circle, fan, looks, plain, vanish, type Habit } from './common';

/* Those of stone, wood and glass. */

/** Seconds between two rocks. */
const ROCKS = 4.5;
const ogre: Habit = {
  turns: [0.4, 0.6],
  picks(r, f, h, d) {
    const [club, rock, stamp] = FOES.ogre.blows as [Blow, Blow, Blow];
    const near = r.heroes.filter((o) => !o.down && apart(o, f) < stamp.near).length;
    if (d < stamp.near && Math.abs(h.y - f.y) < 1.2 && f.k <= 0 && (near > 1 || r.rnd() < 0.3)) {
      f.k = 5;
      return 2;
    }
    if (d < stamp.near) f.k = Math.max(f.k, 0.5);
    if (d < club.near + f.r + h.r - 0.4) return 0;
    if (f.q > 0 || d < 6 || d > rock.near || !looks(r, f, h)) return -1;
    f.q = ROCKS + r.rnd() * 2;
    return 1;
  },
  falls(r, f, h, b) {
    if (b.does !== 'lob') return false;
    // Where the hero will be, if they go on like that for a little while.
    const from = { x: f.x + Math.cos(f.yaw) * 0.3, y: Math.min(f.y + f.h + 0.75, vaultAt(r.place, f.x, f.z) - 0.7), z: f.z + Math.sin(f.yaw) * 0.3 };
    const [x, z] = [h.x + h.vx * 0.45, h.z + h.vz * 0.45];
    const y = floorAt(r.place, x, z);
    const to = Number.isFinite(y) && openAt(r.place, x, y + 0.8, z, 0.2) ? { x, y, z } : { x: h.x, y: h.safe.y, z: h.z };
    // As high as the vault lets it.
    const over = Math.max(0.35, Math.min(1.2 + apart(from, to) * 0.13, Math.min(vaultAt(r.place, f.x, f.z), vaultAt(r.place, to.x, to.z)) - Math.max(from.y, to.y) - 0.8));
    const long = timeOf(from, to, r.g, over);
    r.shoot({ by: -1, look: 'rock', ...from, ...throwAt(from, to, r.g, over), r: 0.45, dmg: 0, push: 0, up: 0, pierce: 0, blast: 0, fall: 1, life: long + 0.4, brew: null, home: -1, heavy: true, bounce: 0, ail: null, det: false });
    omen(r, to, { r: b.reach, long, dmg: f.dmg * b.dmg, push: b.push, up: b.up, hue: 'force', by: -1 });
    return true;
  },
  waits: (r) => r.rnd() * 0.5,
};

/** Seconds between two roots, how long they hold, and how much of the harm the way there does. */
const ROOTS = 3.6;
const thorn: Habit = {
  picks(r, f, h, d) {
    const [claw, roots] = FOES.thorn.blows as [Blow, Blow];
    if (d < claw.near + f.r + h.r - 0.4) return 0;
    if (f.q > 0 || d < 3 || d > roots.near || !plain(r.place, f.x, f.y, f.z, h.x, h.z)) return -1;
    f.q = ROOTS + r.rnd() * 1.5;
    return 1;
  },
  falls(r, f, _h, b) {
    if (b.does !== 'roots') return false;
    const [dx, dz] = [f.tx - f.x, f.tz - f.z];
    const d = Math.min(b.near + 1, Math.hypot(dx, dz) || 1);
    f.yaw = Math.atan2(dz, dx);
    const to = { x: f.x + Math.cos(f.yaw) * d, z: f.z + Math.sin(f.yaw) * d };
    const y = floorAt(r.place, to.x, to.z);
    omen(r, f, { shape: 'line', r: d, half: b.half, yaw: f.yaw, long: 0.12, fast: b.fast!, dmg: f.dmg * b.dmg * 0.45, push: 60, up: 220, hue: 'spore', by: f.id });
    omen(r, { ...to, y: Number.isFinite(y) ? y : f.y }, { r: b.reach, long: 0.4 + d / b.fast!, dmg: f.dmg * b.dmg, push: 0, up: 0, hue: 'spore', leaves: 'root', by: -1 });
    return true;
  },
  waits: (r) => 0.2 + r.rnd() * 0.5,
};

/** Seconds until it can be somewhere else again. */
const STEPS = 3.2;
const FAN = 0.62;
/** What flies out of it when a heavy blow breaks it. */
const SPLINTERS = 2;
const glass: Habit = {
  turns: [1.4, 2],
  picks(r, f, h, d) {
    // First to another place, then the splinters. From near it only wants to be away.
    if ((f.n === 0 || d < 3.4) && f.q <= 0 && d < 20) {
      const to = vanish(r, f, h, 7, 10.5, 1);
      if (to < 0) f.n = 1;
      return to;
    }
    return d < FOES.glass.blows[0]!.near && f.n > 0 && looks(r, f, h) ? 0 : -1;
  },
  goes: (r, f, h, d) => d < 12 && looks(r, f, h) && circle(r, f, h, d, 8.5, f.speed * 0.6),
  falls(r, f, h, b) {
    if (b.does === 'blink') {
      arrives(f, h, STEPS);
      f.n = 1;
      return true;
    }
    f.n = 0;
    fan(r, f, h, b, 'glass', 15, FAN, 1.5);
    return true;
  },
  waits: (r) => r.rnd() * 0.35,
  dies(r, f, by, o) {
    // Frost holds it together.
    const h = by ?? r.hero(f.target);
    if (!o.heavy || f.ail.chilled > 0 || !h) return;
    for (let i = 0; i < SPLINTERS; i++) {
      const a = Math.atan2(h.z - f.z, h.x - f.x) + (i ? 1 : -1) * 1.1;
      r.shoot({ by: -1, look: 'glass', x: f.x + Math.cos(a) * 0.4, y: f.y + 1.3, z: f.z + Math.sin(a) * 0.4, vx: Math.cos(a) * 8, vy: 0.5, vz: Math.sin(a) * 8, r: 0.16, dmg: f.dmg * 0.5, push: 40, up: 0, pierce: 0, blast: 0, fall: 0, life: 2.4, brew: null, home: h.id, heavy: false, bounce: 0, ail: null, det: false });
    }
  },
};
export const giants = { ogre, thorn, glass };
