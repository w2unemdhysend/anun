import type { Ledger } from './forge';

/** What VATRA gives for the profile of ANUN.io. One step is one tier of the medal `vatra`, and everything else hangs on that medal. */
export interface Reward {
  id: 'walker' | 'breaker' | 'sovereign';
  /** One of them is enough. 0: this way does not lead there. */
  tier: number;
  drift: number;
  loop: number;
}
export const REWARDS: readonly Reward[] = [
  { id: 'walker', tier: 3, drift: 0, loop: 0 },
  { id: 'breaker', tier: 5, drift: 6, loop: 0 },
  { id: 'sovereign', tier: 10, drift: 0, loop: 2 },
];
export type RewardId = Reward['id'];
export const REWARD_IDS: readonly RewardId[] = REWARDS.map((r) => r.id);

type Bests = Pick<Ledger, 'tier' | 'drift' | 'loop'>;
const reached = (l: Bests, r: Reward): boolean => (['tier', 'drift', 'loop'] as const).some((k) => r[k] > 0 && l[k] >= r[k]);
/** 0..3. A higher step brings the lower ones with it. */
export const rewardStep = (l: Bests): number => REWARDS.reduce((n, r, i) => (reached(l, r) ? i + 1 : n), 0);
/** Those nobody has been told about yet. */
export const rewardsDue = (l: Ledger): RewardId[] => REWARD_IDS.slice(0, rewardStep(l)).filter((id) => !l.won.includes(id));
