/** The ways to spend a night down there. Every one has a goal, a beginning and an end. */
export const MODULES = ['expedition', 'drift', 'arena', 'gauntlet', 'masters', 'night'] as const;
export type ModuleId = (typeof MODULES)[number];

/** Whatever comes over a line or out of storage. The dungeon of a stone was called a crypt once. */
export const moduleOf = (raw: unknown): ModuleId => (MODULES.includes(raw as ModuleId) ? (raw as ModuleId) : 'expedition');
export const isModule = (v: unknown): v is ModuleId => MODULES.includes(v as ModuleId);

/** home: everything is safe. on: farther. loop: farther, and harder. beacon: home from the middle of the way. */
export const WAYS = ['home', 'on', 'loop', 'beacon'] as const;
export type WayKind = (typeof WAYS)[number];
/** Those that end a run and keep everything. */
export const banks = (k: WayKind): boolean => k === 'home' || k === 'beacon';
