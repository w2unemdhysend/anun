import { computed } from '@preact/signals';
import { lang } from '../../../app/settings';
import type { ClassId } from '../player/classes';
import type { HazardId } from '../progression/codex';
import type { PassiveId } from '../progression/forge';
import type { RewardId } from '../progression/rewards';
import type { BiomeId } from '../world/plan';
import { en } from './forge.en';
import { uk } from './forge.uk';

type Pair = readonly [name: string, text: string];

/** The words of the relic forge, the codex and the rewards. Names of lands, foes and classes stand in words/hall. */
export interface ForgeWords {
  title: string;
  text: string;
  /** What each passive does. The number is the one of `givesOf(id, level)`. */
  passives: Record<PassiveId, readonly [name: string, text: (n: number) => string]>;
  buy: string;
  top: string;
  now: string;
  next: string;
  short: string;
  open: { title: string; text: string; on: string; off: string };
  codex: {
    title: string;
    found: (n: number) => string;
    closed: string;
    lives: string;
    hazards: string;
    master: string;
    first: string;
    runs: string;
    foes: string;
    masters: string;
    best: string;
    tier: string;
    none: string;
    items: string;
  };
  lands: Record<BiomeId, string>;
  hazards: Record<HazardId, Pair>;
  bests: { tier: string; loop: string; drift: string };
  mastery: { title: string; steps: readonly [string, string, string]; how: readonly [string, string, string] };
  /** The title somebody of a class has at the last step. */
  masteries: Record<ClassId, string>;
  rewards: Record<RewardId, Pair>;
  reward: { title: string; where: string; won: string };
  /** Lines of the page at the end of a run. */
  news: {
    title: string;
    reward: (name: string) => string;
    atlas: string;
    tier: (n: number) => string;
    loop: (n: number) => string;
    drift: (n: number) => string;
    mastery: (cls: string, step: string) => string;
    land: (name: string) => string;
    master: (name: string) => string;
    time: (land: string, time: string) => string;
    item: (name: string) => string;
  };
  file: {
    title: string;
    text: string;
    out: string;
    into: string;
    found: string;
    lands: (n: number) => string;
    levels: (n: number) => string;
    merge: string;
    mergeText: string;
    replace: string;
    replaceText: string;
    cancel: string;
    done: string;
    foreign: string;
    damaged: string;
    newer: string;
  };
}

export { en, uk };
export const forgeWords = computed<ForgeWords>(() => (lang.value === 'uk' ? uk : en));
