import type { FoeKind } from '../types';
import { beasts } from './beasts';
import type { Habit } from './common';
import { creeps } from './creeps';
import { dead } from './dead';
import { giants } from './giants';

/** What each kind does in its own way. Whoever is not in here is in realm/minds.ts. */
export const HABITS: { readonly [K in FoeKind]?: Habit } = { ...beasts, ...creeps, ...dead, ...giants };
