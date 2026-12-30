import type { FoeKind } from '../../realm/types';
import { bat } from './bat';
import { censer } from './censer';
import { dancer } from './dancer';
import { drowned } from './drowned';
import { glass } from './glass';
import { hound } from './hound';
import { lancer } from './lancer';
import { ogre } from './ogre';
import { puff } from './puff';
import { ringer } from './ringer';
import { scarab } from './scarab';
import { serpent } from './serpent';
import { spider } from './spider';
import { stag } from './stag';
import { thorn } from './thorn';
import { wisp } from './wisp';
import type { Breed } from './types';

/** Kinds that have a file of their own: body, bearing and how they move. Whoever is not in here is in stage/poses.ts and manners.ts. */
export const BREEDS: { readonly [K in FoeKind]?: Breed } = { hound, bat, spider, puff, wisp, lancer, drowned, censer, thorn, glass, scarab, dancer, ogre, stag, serpent, ringer };
