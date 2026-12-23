import type { Seating } from '../types';
import { shuffled, teamsOf } from './deal';
import { hasKey, isCaptain, teamOf, type GameState, type Role, type Rules } from './engine';

const teams = (rules: Rules): number[] => Array.from({ length: teamsOf(rules.mode) }, (_, i) => i);

/** Any number of people on any team, odd or uneven. A team only needs one captain and at least one agent. */
export const seating: Seating<GameState, Rules> = {
  places: (rules) => [...teams(rules).flatMap((t) => [{ role: `c${t}`, single: true, spare: `a${t}` }, { role: `a${t}` }]), { role: 'watch', idle: true }],
  missing: (rules, roles) => teams(rules).flatMap((t) => [`c${t}`, `a${t}`].filter((r) => !roles.includes(r))),
  arrange(rules, how, roles, random) {
    const out = [...roles];
    const sides = teams(rules).map((): number[] => []);
    const free: number[] = [];
    roles.forEach((role, i) => {
      if (role === 'watch') return;
      const team = how === 'balance' ? teamOf(role) : null;
      if (team !== null && sides[team]) sides[team].push(i);
      else free.push(i);
    });
    const smallest = (): number[] => sides.reduce((a, b) => (b.length < a.length ? b : a));
    for (const i of shuffled(free, random)) smallest().push(i);
    // Balancing moves as few people as possible, and captains last of all.
    for (;;) {
      const big = sides.reduce((a, b) => (b.length > a.length ? b : a));
      if (big.length - smallest().length < 2) break;
      const agents = big.filter((i) => !isCaptain(roles[i]));
      const moved = agents[agents.length - 1] ?? big[big.length - 1]!;
      smallest().push(...big.splice(big.indexOf(moved), 1));
    }
    sides.forEach((side, t) => {
      const captain = how === 'balance' ? (side.find((i) => roles[i] === `c${t}`) ?? side[0]) : side[0];
      for (const i of side) out[i] = `${i === captain ? 'c' : 'a'}${t}` as Role;
    });
    return out;
  },
  roles: (s) => s.players,
  secret: hasKey,
};
