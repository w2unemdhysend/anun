import type { ComponentChildren } from 'preact';
import type { PathId } from '../classes/paths';
import type { ItemId } from '../items/items';
import type { ClassId } from '../player/classes';
import type { Slot } from '../player/moves';
import { ALL } from '../ui/icons';

/** The same family as in ../ui/icons.tsx: solid shapes on a grid of 24, each with a cut in it. */
type Art = string | ComponentChildren;
const turned = (d: string, angles: readonly number[]) => (
  <>
    {angles.map((a) => (
      <path key={a} d={d} transform={`rotate(${a} 12 12)`} />
    ))}
  </>
);

const CLASS: Record<ClassId, Art> = {
  warrior: ALL['class warrior']!,
  warlock: ALL['class warlock']!,
  ranger: ALL['class ranger']!,
  // A censer on its chain.
  cleric: 'M11 .8H13V3.500L18.500 8.500H5.500L11 3.500zM4.500 10.300H19.500L17 18L12 22.800 7 18zM12 11.800L9.500 15 12 18.700 14.500 15z',
  weaver: 'M12 1L16.500 8.500H7.500zM5.300 12.500L10.500 21.500H.8zM18.700 12.500L23.200 21.500H13.500zM12 10.500L14.500 14 12 17.500 9.500 14z',
  artificer: (
    <>
      {turned('M10 .8H14V5.500H10z', [0, 45, 90, 135, 180, 225, 270, 315])}
      <path fill-rule="evenodd" d="M12 4.500A7.500 7.500 0 1 0 12 19.500 7.500 7.500 0 1 0 12 4.500zM12 8.500L15.500 12 12 15.500 8.500 12z" />
    </>
  ),
  gravimancer: 'M12 7L17 12 12 17 7 12zM12 .8L15 5H9zM23.200 12L19 15V9zM12 23.200L9 19H15zM.8 12L5 9V15zM19.500 2.500L20.500 6.500 16.500 5.500zM19.500 21.500L16.500 18.500 20.500 17.500zM4.500 21.500L3.500 17.500 7.500 18.500zM4.500 2.500L7.500 5.500 3.500 6.500z',
  reaper: 'M2.500 4C10 .5 19 2.500 22.500 11.500 17 7.500 13 6.800 10.300 7.800L18.300 21.500 15.300 23.200 7.300 9.300 2.500 11z',
};

const DROP = 'M12 .8L19.500 11.500V17L15.500 22.500H8.500L4.500 17V11.500zM7.800 13.500V16.500L10 19.500H12.800L10.500 16.500V13.500z';
const flask = (cut: string) => `M8.500 1H15.500V4.200H14V8.500L20.500 14V20L17 23H7L3.500 20V14L10 8.500V4.200H8.500z${cut}`;
const SIGNS = {
  camera: 'M12 4.500C17 4.500 21 8 23.200 12 21 16 17 19.500 12 19.500S3 16 .8 12C3 8 7 4.500 12 4.500zM12 7.800L7.800 12 12 16.200 16.200 12z',
  shoulder: 'M.8 12L8 5V9.700H16V5L23.200 12 16 19V14.300H8V19z',
  jump: 'M12 1.500L20 10.500H15V17H9V10.500H4zM3 19H21V22H3z',
  roll: 'M11 3A9.500 9.500 0 1 0 21 12.500H17.500A6 6 0 1 1 11 6.500V10.200L18 4.800 11 .3z',
  hand: 'M9 1.500H12.500V10H20V17L17 22.500H9L3.500 15 6 12.500 9 15z',
  ash: 'M12 6L15 11 19 12.500 22.500 20.500H1.500L5 12.500 9 11zM12 10.500L10 14 12 17 14 14zM6 3.500L7.500 5.500 6 7.500 4.500 5.500zM17 1.500L19 4.500 17 7.500 15 4.500z',
  stone: 'M6 1.500H18L21.500 7V17L18 22.500H6L2.500 17V7zM12 5.500L7.500 12 12 18.500 16.500 12zM12 9L14 12 12 15 10 12z',
  lock: 'M7 10V6.500L9.500 2.500H14.500L17 6.500V10H20V22H4V10zM10 10H14V7.500L13 5.500H11L10 7.500zM11 14V18.500H13V14z',
  forge: 'M2 4H15L20.500 7.500V10H15V12H10.500V22.500H6.500V12H2z',
  health: flask('M12 20.700L7.600 16.200V13.800L9.500 12.200H10.700L12 13.600 13.300 12.200H14.500L16.400 13.800V16.200z'),
  speed: flask('M12.800 10.500L8.500 16.500H11.300L10.500 21 15.500 14.800H12.500z'),
  portal: 'M12 1L20.500 5V19L12 23 3.500 19V5zM12 5L7.500 7.500V16.500L12 19 16.500 16.500V7.500zM12 8.500L14.500 12 12 15.500 9.500 12z',
  friends: 'M8 2.500L11.500 6V9L8 12.500 4.500 9V6zM16 2.500L19.500 6V9L16 12.500 12.500 9V6zM1.500 21.500V17L5 13.800H11V21.500zM13 21.500V13.800H19L22.500 17V21.500z',
  fire: 'M12.500 .8L17 7 19.500 5.500 21.500 14 17.500 21 12 23.200 6.500 21 2.500 14 6 7.500 8.500 10zM12.300 11L8.500 16 12 20.500 15.500 16z',
  frost: ALL.rime!,
  water: DROP,
  force: (
    <>
      <path d="M12 8.800L15.200 12 12 15.200 8.800 12z" />
      {turned('M12 .8L18.500 7H14.500L12 4.600 9.500 7H5.500z', [0, 90, 180, 270])}
    </>
  ),
  ways: 'M11 23.200V13.200L4.700 8.300V11.500H1.500V2.500H10.500V5.700H7.300L12 9.500 16.700 5.700H13.500V2.500H22.500V11.500H19.300V8.300L13 13.200V23.200z',
  shrine: 'M12 .8L16 5.500 17 17.800H7L8 5.500zM12 6.300L10.300 10 12 13.700 13.700 10zM4 19.300H20V23.200H4z',
  storm: 'M14.500 .8L4 13.500H10.500L8 23.200 20 9.500H13.500L17.500 .8z',
  expedition: 'M2.500 22.500V9L7 2.500H17L21.500 9V22.500H16.500V11L14.500 7.500H9.500L7.500 11V22.500zM9.500 22.500V14H14.500V22.500z',
  arena: 'M12 1L23 8V16L12 23 1 16V8zM12 4.800L4.500 9.500V14.500L12 19.200 19.500 14.500V9.500zM12 8L16 12 12 16 8 12z',
  night: 'M14.500 1.500L8 4.500 4.500 11 6.500 18 13 22.500 20.500 21 14.500 17 11.500 12 12 6z',
  masters: ALL.crown!,
  drift: ALL.trail!,
  gauntlet: ALL.bulwark!,
  chaos: ALL.blast!,
  glass: ALL.barbs!,
  command: ALL.might!,
  swarms: ALL.skull!,
  evolution: ALL.vigor!,
  knob: 'M2 5H9V3H12V5H22V7.500H12V9.500H9V7.500H2zM2 11H14V9H17V11H22V13.500H17V15.500H14V13.500H2zM2 17H6V15H9V17H22V19.500H9V21.500H6V19.500H2z',
} as const satisfies Record<string, Art>;
export type Mark = keyof typeof SIGNS;

/** What is drawn only for skills, paths and relics. */
const oil = 'M12 .8L16.500 8V11L14.500 13.500H9.500L7.500 11V8zM4 15.500H20L23.200 19 20 22.500H4L.8 19zM6.200 17.800L5 19 6.200 20.200H11V17.800z';
const orb = 'M12 1.500A10.500 10.500 0 1 0 12 22.500 10.500 10.500 0 1 0 12 1.500zM12 5A7 7 0 0 0 5 12H8.200A3.800 3.800 0 0 1 12 8.200z';
const well = (
  <>
    <path d="M12 9.500L14.500 12 12 14.500 9.500 12z" />
    {turned('M12 8.300L8.700 4.300H10.900V.8H13.100V4.300H15.300z', [0, 60, 120, 180, 240, 300])}
  </>
);
const spin = turned('M12 .8C18.500 .8 23 5.500 23.200 12L19 9.600C17.800 6.500 15.300 4.800 12 4.800L9.800 2.800z', [0, 120, 240]);
const wand = 'M1 19.500L13.500 7 17 10.500 4.500 23zM17.500 .8L19 5 23.200 6.500 19 8 17.500 12.200 16 8 11.800 6.500 16 5z';
const trap = 'M12 1.500L15.500 6.200H13.500V9.200H10.500V6.200H8.500zM3 10.500H21L23.200 14.500V17H.8V14.500zM7 12.700L6 14.800H18L17 12.700zM4 18.500H20V22.500H4z';
const rail = 'M.8 10.500H16.800L14 6.500H18.300L23.200 12 18.300 17.500H14L16.800 13.500H.8zM2 6H11.500V8.300H2zM2 15.700H11.500V18H2z';
const gun = 'M4.500 12.500V9.500L8 5H14.500L17 7H23V10.200H18.500V12.500zM8.500 7.800V10.200H12.500V7.800zM2.500 14H20.500V17H2.500zM5.500 18.500H17.500L20.500 22.500H2.500z';
const horn = 'M.8 8.500H8.500L16.500 3.500V20.500L8.500 15.500H.8zM3 10.700V13.300H7.800V10.700zM18.500 9.800H21.500L23.200 12 21.500 14.200H18.500z';
const comesOff = 'M.8 3.500H4.700L12 14.500 16.500 7.500H13.500V4.300H22.500V13.300H19.300V10.300L12 21zM2 21.300H8V23.200H2zM16 21.300H22V23.200H16z';
const twins = 'M8 1.500L11 5 8 8.500 5 5zM3.500 22.500L2.500 12.500 5 10H11L13.500 12.500 12.500 22.500zM16.700 3L19.300 6 16.700 9 14.200 6zM15.300 10.500H19.300L21.700 13 20.700 21H14.500z';
const bricks = 'M1.500 3.500H11V8.500H1.500zM13 3.500H22.500V8.500H13zM1.500 10.500H6V15.500H1.500zM8 10.500H16V15.500H8zM18 10.500H22.500V15.500H18zM1.500 17.500H11V22.500H1.500zM13 17.500H22.500V22.500H13z';
const fang = 'M4.500 1.500H19.500L17.500 10.500 12 23.200 6.500 10.500zM8.500 4.500L9.800 10 12 15.500V4.500z';
const weight = 'M9.500 1.500H14.500L16 5 14.500 7.500H17L21.500 22.500H2.500L7 7.500H9.500L8 5zM11 3.500L10.300 5 11.300 6.300H12.700L13.700 5 13 3.500zM9.500 10.500L7.500 19.500H10L11.500 10.500z';

export type Button = Slot | 'gift';
/** What each skill and the gift look like on their plates. */
const SKILLS: Record<ClassId, Record<Button, Art>> = {
  warrior: { primary: ALL.might!, heavy: ALL.bulwark!, special: ALL.quake!, gift: ALL.guard! },
  warlock: { primary: ALL.skull!, heavy: oil, special: ALL.pyre!, gift: ALL.wisps! },
  ranger: { primary: ALL.hawk!, heavy: ALL.volley!, special: ALL.pierce!, gift: ALL.barbs! },
  cleric: { primary: ALL.halo!, heavy: ALL.vow!, special: ALL.smite!, gift: 'M12 .8L19.500 11V17L15.500 22.500H8.500L4.500 17V11zM12 9.500L8.500 14.500 12 19.500 15.500 14.500zM12 12.700L13.300 14.500 12 16.300 10.700 14.500z' },
  weaver: { primary: wand, heavy: ALL.blast!, special: trap, gift: ALL.sparks! },
  artificer: { primary: horn, heavy: trap, special: rail, gift: gun },
  gravimancer: { primary: orb, heavy: ALL.haste!, special: well, gift: ALL.breath! },
  reaper: { primary: ALL.sweep!, heavy: ALL.cruelty!, special: spin, gift: DROP },
};
const WAYS: Record<PathId, Art> = {
  titan: ALL.quake!, forgemaster: SIGNS.forge, infernalist: SIGNS.fire, plagueweaver: ALL.wisps!,
  deadeye: comesOff, windrunner: SIGNS.jump, inquisitor: ALL.halo!, zealot: ALL.vigor!,
  archon: twins, cryoarchitect: bricks, swarm: gun, striker: SIGNS.storm,
  singularity: well, chronoblade: ALL.breath!, whirl: spin, collector: ALL.skull!,
};
const FOUND: Partial<Record<ItemId, Art>> = { whetstone: ALL.cruelty!, spurs: ALL.haste!, oakheart: ALL.vigor!, cinder: ALL.ember!, rime: ALL.rime!, thunderstone: SIGNS.storm, fang, sinker: weight };

const Draw = ({ art, label }: { art: Art; label?: string }) => (
  <svg class="va-icon" viewBox="0 0 24 24" fill="currentColor" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : 'true'}>
    {typeof art === 'string' ? <path fill-rule="evenodd" d={art} /> : art}
  </svg>
);
export const Icon = ({ id, label }: { id: Mark; label?: string }) => <Draw art={SIGNS[id]} label={label} />;
export const Own = ({ cls }: { cls: ClassId }) => <Draw art={CLASS[cls]} />;
export const Skill = ({ cls, slot }: { cls: ClassId; slot: Button }) => <Draw art={SKILLS[cls][slot]} />;
export const PathIcon = ({ id }: { id: PathId }) => <Draw art={WAYS[id]} />;
export const RelicIcon = ({ id, label }: { id: ItemId; label?: string }) => <Draw art={FOUND[id] ?? weight} label={label} />;
