import type { ModuleId, WayKind } from '../../modes/modules';
import type { SealId } from '../../modes/seals';
import type { PassiveId } from '../../progression/forge';
import { BOLT, disc, DROP, FLAME, gear, put, ring, SHARD, SKULL, EYES, star, TONGUE } from './shapes';
import type { Art } from './tones';

export const FIXTURES = ['chest', 'casket', 'coffer', 'printer', 'scrapper', 'stall'] as const;
/** Everything else that needs a sign of its own. `key` and `hold` are taken by other families, so these say `keys`. */
export const MARKS = ['souls', 'keys', 'cards', 'satchel', 'codex', 'mastery', 'backup', 'open', 'fallen', 'raise', 'charge', 'device', 'foes', 'time', 'heat', 'land', 'closed', 'none', 'ash', 'spikes', 'steam', 'ice', 'oil', 'fire', 'low'] as const;
export type MarkId = (typeof MARKS)[number];
export type FixtureId = (typeof FIXTURES)[number];

/** The hexagon of a seal: wax with a stamped rim. */
const WAX = 'M24 1L31 4 39 4 43 11 47 18 45 25 46 33 40 38 35 45 27 45 20 47 13 44 6 41 4 33 1 26 4 19 3 11 10 7 15 2Z';
const wax = (tone: string): Art => [`${tone}:${WAX}`, `d~1.4:${disc(24, 24, 16.5)}`];

export const SEAL_ART: Record<SealId, Art> = {
  chaos: [...wax('r'), `e:${star(24, 24, 15, 6, 8)}`, `d:${disc(24, 24, 5)}`, `l:${put(TONGUE, 24, 24, 0.45)}`],
  glass: [...wax('c'), `s:${put(SHARD, 21, 24, 1.15, 14)}`, `l:${put('M-2 -12L-1 0 -6 5 -5 -4Z', 21, 24, 1.15, 14)}`, `s:${put(SHARD, 33, 29, 0.6, -20)}`],
  command: [...wax('g'), 'i:M13 30L15 16 20 23 24 13 28 23 33 16 35 30Z', 'i:M13 32H35V36H13Z', `e:${disc(24, 27, 2.4)}`],
  swarms: [...wax('m'), ...[[24, 17, 0.72], [16, 28, 0.6], [32, 28, 0.6]].flatMap(([x, y, k]) => [`b:${put(SKULL, x!, y!, k)}`, `d:${put(EYES, x!, y!, k)}`])],
  evolution: [...wax('v'), 'b:M24 38C15 34 14 25 19 21C16 16 20 10 27 11C23 14 24 17 28 18C35 20 36 30 30 34C32 29 29 25 25 26C21 27 21 33 24 38Z', `l:${disc(24, 15, 1.6)}`],
};

export const MODULE_ART: Record<ModuleId, Art> = {
  expedition: [
    'i:M4 46V20C4 9 12 2 24 2C36 2 44 9 44 20V46H35V22C35 15 30 11 24 11C18 11 13 15 13 22V46Z',
    'd:M13 46V22C13 15 18 11 24 11C30 11 35 15 35 22V46Z',
    's:M17 46H31L29 40H19ZM19.500 39H28.500L27 34H21Z',
    'd~1.3:M4 20L13 22M44 20L35 22M24 2V11M10 8L17 14M38 8L31 14',
    `e:${put(TONGUE, 24, 25, 0.8)}`,
  ],
  drift: [
    'i:M1 14L12 8 24 12 36 8 47 14V20L36 15 24 19 12 15 1 20Z',
    'g:M17 47L21 24H27L31 47Z',
    'd:M22 44L23 37H25L26 44ZM23 34L23.500 29H24.500L25 34Z',
    'i:M2 47L16 24H20L15 47ZM46 47L32 24H28L33 47Z',
    `e:${put(TONGUE, 24, 7, 0.65)}`,
    `l:${disc(24, 21.500, 1.8)}`,
  ],
  arena: [
    `i:${ring(24, 33, 22, 17)}`,
    `e:${ring(24, 33, 16, 13.5)}`,
    'i:M18 38L20 20H28L30 38Z',
    'g:M16 16H32V21H16ZM15 37H33V42H15Z',
    `v:${put(FLAME, 24, 9, 0.85)}`,
    `l:${put(TONGUE, 24, 11, 0.55)}`,
  ],
  gauntlet: [
    'i:M2 24V14H8V18H13V14H19V18H29V14H35V18H40V14H46V24L43 28V46H5V28Z',
    'd:M17 46V36C17 31 20 29 24 29C28 29 31 31 31 36V46Z',
    's:M2 24V14H8V18H13V14H19V18H29V14H35V18H40V14H46V17H2Z',
    `e:${put(FLAME, 8, 7, 0.55)}${put(FLAME, 40, 7, 0.55)}`,
    'g~2:M19 33V46M24 30V46M29 33V46M17 39H31',
  ],
  masters: [
    'g:M5 20L3 5 14 13 24 1 34 13 45 5 43 20Z',
    `b:${put(SKULL, 24, 30, 1.55)}`,
    `d:${put(EYES, 24, 30, 1.55)}`,
    'g:M5 19H43V25H5Z',
    `e:${put('M0 -4L3 0 0 4 -3 0Z', 24, 13)}${disc(12, 22, 1.7)}${disc(36, 22, 1.7)}`,
    `l:${disc(24, 22, 1.8)}`,
  ],
  night: [
    'c:M30 3C16 6 10 19 16 31C21 41 33 44 43 37C39 47 24 50 13 42C1 33 0 16 11 6C17 1 24 0 30 3Z',
    'l:M30 3C16 6 10 19 16 31C8 22 11 8 30 3Z',
    `e:${put(FLAME, 33, 21, 1)}`,
    'w:M23 32L42 27 43 30 24 35ZM24 27L43 32 42 35 23 30Z',
  ],
};

export const PASSIVE_ART: Record<PassiveId, Art> = {
  heart: [`i:${put('M0 13C-10 6 -14 0 -13 -6 -12 -11 -6 -13 -2 -10 -1 -9 0 -8 0 -6 0 -8 1 -9 2 -10 6 -13 12 -11 13 -6 14 0 10 6 0 13Z', 24, 25, 1.65)}`, 's:M10 12C14 7 20 9 23 14L19 20 11 19Z', 'd~1.5:M24 16L20 24 27 29 23 38M27 29L35 24M20 24L10 27', `s:${disc(12, 24, 1.6)}${disc(36, 18, 1.6)}${disc(31, 34, 1.6)}`, 'e:M24 16L20 24 24 27 23 22Z'],
  flask: ['w:M1 18C14 24 34 24 47 18V27C34 33 14 33 1 27Z', 'g:M34 18H43V30H34ZM37 22V26H40V22Z', 'c:M12 14H22V20C28 23 30 29 29 36C28 42 23 45 17 45C11 45 6 42 5 36C4 29 6 23 12 20Z', 'r:M7 33C12 30 16 35 21 33C24 31 26 32 27 33C27 39 23 43 17 43C11 43 7 39 7 33Z', 'w:M12 9H22L21 15H13Z', 'l:M8 31C8 27 10 24 13 22L13 25C11 26 10 29 10 31Z'],
  brew: ['i:M6 20H42C43 34 36 42 24 42C12 42 5 34 6 20Z', 's:M3 17H45V23H3Z', 'r:M9 17C13 11 18 19 24 14C30 10 35 18 39 17Z', `r:${disc(17, 9, 3)}${disc(27, 6, 4)}${disc(34, 11, 2.2)}`, `l:${disc(26, 5, 1.2)}${disc(16, 8.500, 0.9)}`, 'i:M10 40L6 47H11L14 42ZM38 40L42 47H37L34 42Z', `e:${put(TONGUE, 20, 43, 0.5)}${put(TONGUE, 28, 43, 0.5)}`],
  spark: ['d:M9 26L19 17 32 18 41 28 38 40 24 45 11 40Z', 'i:M9 26L19 17 32 18 41 28 31 30 22 26 15 32Z', 'e:M9 26L15 32 22 26 31 30 41 28 38 40 24 45 11 40Z', 'd:M20 34L25 31 29 36 24 40Z', `e:${put(FLAME, 25, 11, 0.9)}`, `l:${put(TONGUE, 25, 13, 0.55)}`],
  purse: ['w:M14 18C5 24 2 34 6 40C10 46 38 46 42 40C46 34 43 24 34 18Z', 'w:M13 5L19 9 24 4 29 9 35 5 33 15H15Z', 'g:M12.500 14H35.500V19H12.500Z', `c:${put(TONGUE, 24, 32, 1.05)}`, `l:${put(TONGUE, 24, 34, 0.5)}`, 'd~1.3:M15 23C11 29 10 34 11 39M33 23C37 29 38 34 37 39'],
  key: [`g:${ring(16, 14, 13, 6.5)}`, 'g:M22 21L26 17 46 37 42 41Z', 'g:M36 41L41 36 45 40 40 45ZM30 35L35 30 38 33 33 38Z', 'd~1.3:M8 8L11 11M23 6L20 9', `l:${put('M0 -3L3 0 0 3 -3 0Z', 16, 4)}`],
  lens: [`g:${ring(20, 20, 18, 13.5)}`, `c:${disc(20, 20, 13.5)}`, 'b:M13 11H25L27 13V29H13Z', 'd~1.3:M16 16H24M16 20H24M16 24H21', 'w:M30 34L34 30 47 43 43 47Z', 'g:M29 33L33 29 36 32 32 36Z', 'l:M9 17C10 13 13 10 16 9L14 13C12 14.500 11 16 11 18Z'],
  lure: ['i:M6 5H17V26C17 30 20 33 24 33C28 33 31 30 31 26V5H42V26C42 37 34 45 24 45C14 45 6 37 6 26Z', 'r:M6 14H17V26C17 30 20 33 24 33C28 33 31 30 31 26V14H42V26C42 37 34 45 24 45C14 45 6 37 6 26Z', 's:M6 4H17V13H6ZM31 4H42V13H31Z', `e:${star(24, 14, 6, 1.7, 4)}${star(24, 25, 3.4, 1, 4)}`],
  hand: ['w:M4 38L14 30 20 20 26 17 30 20 27 26 36 24 45 26V32L38 34 33 40 24 43 14 43 8 47Z', 'i:M2 36L13 28 18 36 8 47 2 47Z', 'g:M11 29L14 27 20 37 17 39Z', 'd~1.4:M28 27L22 31M36 30L28 33M33 36L27 37', `e:${put('M0 13C-10 6 -14 0 -13 -6 -12 -11 -6 -13 -2 -10 -1 -9 0 -8 0 -6 0 -8 1 -9 2 -10 6 -13 12 -11 13 -6 14 0 10 6 0 13Z', 33, 10, 0.68)}`],
  sieve: ['w:M3 12H45V19L42 24H6L3 19Z', 'g:M3 12H45V15.500H3ZM5 21H43V24H5Z', 'd~1.3:M10 16V21M17 16V21M24 16V21M31 16V21M38 16V21', 'b:M10 12C13 4 20 7 24 3C28 7 35 4 38 12Z', `e:${disc(20, 9, 1.5)}${disc(29, 8, 1.3)}`, `b:${disc(13, 29, 1.6)}${disc(21, 32, 1.6)}${disc(29, 28, 1.6)}${disc(35, 33, 1.6)}${disc(17, 37, 1.3)}${disc(27, 37, 1.3)}`, 'b:M8 47C12 39 20 43 24 40C28 43 36 39 40 47Z'],
};

const box = (wide: number, tone: string, rim: string): Art => {
  const [l, r] = [24 - wide, 24 + wide];
  return [`${tone}:M${l} 22C${l} 12 ${l + 4} 8 ${l + 8} 8H${r - 8}C${r - 4} 8 ${r} 12 ${r} 22Z`, `${tone}:M${l} 24H${r}V42H${l}Z`, `d:M${l} 21.500H${r}V25H${l}Z`, `${rim}:M${l + 3} 8.800L${l + 8} 8V42H${l + 3}ZM${r - 3} 8.800L${r - 8} 8V42H${r - 3}Z`];
};
export const FIXTURE_ART: Record<FixtureId, Art> = {
  chest: [...box(16, 'w', 'i'), 'i:M20 19H28V29H20Z', `d:${disc(24, 24, 1.8)}`],
  casket: [...box(19, 'i', 's'), 's:M19 18H29V31H19Z', `d:${disc(24, 24, 2)}`, 'd:M23 24H25V29H23Z', `l:${disc(9, 30, 1.2)}${disc(39, 30, 1.2)}`],
  coffer: [...box(22, 'i', 'g'), 'g:M2 38H46V43H2ZM5 14H43V17H5Z', `g:${star(24, 24, 9, 6.5, 8)}`, `e:${put(TONGUE, 24, 23.500, 0.55)}`],
  printer: ['i:M4 20H44L41 30H34L36 45H12L14 30H7Z', 's:M4 20H44L43 23.500H5Z', 'e:M13 20C15 13 33 13 35 20Z', 'l:M18 20C20 16.500 28 16.500 30 20Z', 'd:M18 34H30V45H18Z', `e:${put(TONGUE, 24, 40, 0.55)}`, `g:${put(SHARD, 24, 7, 0.55)}`],
  scrapper: [`i:${gear(24, 34, 13, 11, 14, 3)}`, 's:M9 19H39L42 27H6Z', 'i:M9 19H39L40 21.500H8Z', 'w:M22 6H26V20H22ZM22 6H40V10H22Z', `e:${put(SHARD, 11, 9, 0.6, 20)}`, 'd~1.4:M14 23L20 24M28 23L34 24', `b:${disc(8, 44, 1.8)}${disc(40, 44, 1.8)}${disc(4, 40, 1.2)}`],
  stall: ['r:M4 6H44L47 19C45 23 40 23 38.500 19C37 23 31 23 29.500 19C28 23 20 23 18.500 19C17 23 11 23 9.500 19C8 23 3 23 1 19Z', 'b:M12.500 6H19L18.500 19C17 23 11 23 9.500 19ZM29 6H35.500L38.500 19C37 23 31 23 29.500 19Z', 'w:M4 24H8V46H4ZM40 24H44V46H40ZM4 32H44V37H4Z', `g:${put(SHARD, 17, 27, 0.42)}`, `c:${put(DROP, 31, 27, 0.42)}`, `e:${disc(24, 28.500, 2.6)}`],
};

/** Portals and the beacon. Each of them has its own outline, so nobody has to go by the colour. */
export const WAY_ART: Record<WayKind, Art> = {
  home: ['i:M6 46V19L24 3 42 19V46H34V23L24 14 14 23V46Z', 'g:M14 46V23L24 14 34 23V46Z', 'l:M19 46V27L24 22 29 27V46Z', 'g:M24 0L46 19 42 22 24 7 6 22 2 19Z'],
  on: ['i:M6 46V20C6 9 13 3 24 3C35 3 42 9 42 20V46H34V21C34 15 30 11 24 11C18 11 14 15 14 21V46Z', 'c:M14 46V21C14 15 18 11 24 11C30 11 34 15 34 21V46Z', 'l:M24 18L31 28H27V40H21V28H17Z'],
  loop: ['i:M4 24L13 5H35L44 24 35 45H13ZM13 24L18 35H30L35 24 30 14H18Z', 'r:M13 24L18 14H30L35 24 30 35H18Z', 'l~2.6:M29 20C26 16 20 17 19 22C18 28 24 31 28 28M30 15L29.500 20.500 24.500 20'],
  beacon: ['i:M15 24H33L38 46H10Z', 's:M12 20H36V25H12Z', 'd~1.4:M14 32H34M12.500 39H35.500', `e:${put(FLAME, 24, 9.500, 1)}`, `l:${put(TONGUE, 24, 12, 0.6)}`, 'e~2:M8 10L2 7M7 17H1M40 10L46 7M41 17H47'],
};

export const MARK_ART: Record<MarkId, Art> = {
  souls: ['c:M24 2C27 9 38 13 38 27C38 34 34 38 34 42L30 39 27 46 23 40 18 45 17 39 11 41C12 36 9 33 10 26C11 14 22 12 24 2Z', 'l:M24 11C26 16 32 19 32 27C32 31 30 34 28 35C22 37 16 33 16 26C17 19 23 17 24 11Z', 'd:M18.500 26C18.500 22.500 22 22.500 22.500 26C22.500 29.500 18.500 29.500 18.500 26ZM26 26C26 22.500 29.500 22.500 30 26C30 29.500 26 29.500 26 26Z'],
  keys: [`s:${ring(14, 13, 11, 5.5)}`, 's:M19 19L23 15 44 36 40 40Z', 's:M34 39L39 34 44 39 39 44ZM27 32L32 27 35 30 30 35Z', `e:${disc(14, 4.500, 1.6)}`],
  cards: ['i:M6 13L20 7 32 36 18 43Z', 'b:M18 5H40V38H18Z', 'd~1.4:M21 8H37V35H21Z', `e:${put('M0 -9L6 0 0 9 -6 0Z', 29, 21.500)}`, `l:${put('M0 -4L2.500 0 0 4 -2.500 0Z', 29, 21.500)}`],
  satchel: ['w:M5 18H43L46 42H2Z', 'w:M5 18C5 10 43 10 43 18L38 31H10Z', 'd~1.4:M5 18L10 31H38L43 18', 'g:M19 25H29V36H19Z', `d:${disc(24, 31, 1.8)}`, 'w~3:M14 13C14 1 34 1 34 13'],
  codex: ['r:M4 8C11 4 19 5 24 9C29 5 37 4 44 8V42C37 38 29 39 24 43C19 39 11 38 4 42Z', 'b:M8 10C13 8 19 9 22.500 12V38C18 35 13 34.500 8 36ZM40 10C35 8 29 9 25.500 12V38C30 35 35 34.500 40 36Z', 'd~1.2:M11 16C14 15 17 15.500 19.500 17M11 22C14 21 17 21.500 19.500 23M11 28C14 27 17 27.500 19.500 29', 'e:M29 27L33 16 37 27Z', 'l:M33 16L35 21 32 23Z'],
  mastery: ['g:M24 2L43 9V25C43 36 34 43 24 47C14 43 5 36 5 25V9Z', 'i:M24 7L38.500 12V25C38.500 33 32 38.500 24 42C16 38.500 9.500 33 9.500 25V12Z', 'g:M15 18L24 12 33 18V23L24 17 15 23ZM15 26L24 20 33 26V31L24 25 15 31Z', `e:${star(24, 33, 5, 2, 5)}`],
  backup: ['i:M6 14C6 5 42 5 42 14V41C42 46 6 46 6 41Z', 's:M6 14C6 5 42 5 42 14C42 21 6 21 6 14Z', 'd:M12 14C12 9.500 36 9.500 36 14C36 17 12 17 12 14Z', 'g:M6 24C14 29 34 29 42 24V29C34 34 14 34 6 29Z', 'e:M24 30L30 37H26.500V43H21.500V37H18Z'],
  open: ['i:M6 21H42V46H6Z', 's:M6 21H42V25H6Z', 'i~4.6:M13 21V13C13 0 35 0 35 11', `d:${disc(24, 32, 4)}`, 'd:M22 32H26V41H22Z', `e:${star(38, 8, 6, 1.8, 4)}`],
  fallen: [`b:${put(SKULL, 24, 21, 1.7)}`, `d:${put(EYES, 24, 21, 1.7)}`, 'w:M4 38L44 45 43 48 3 41ZM44 38L4 45 5 48 45 41Z'],
  raise: ['w:M10 47V32L15 22 20 24 19 31 27 27 34 28 36 33 29 40 26 47Z', 'g:M8 41H28V47H8Z', 'e:M30 2L42 15H35V24H25V15H18Z', 'l:M30 6L36 13H32V21H28V13H24Z'],
  charge: ['i:M14 3H34V8H14ZM8 8H40V45H8Z', 'd:M12 12H36V41H12Z', 'e:M12 28C18 24 24 31 30 27C33 25 35 26 36 27V41H12Z', `l:${put(BOLT, 24, 26, 0.85)}`],
  device: ['i:M10 45L15 22H33L38 45Z', 's:M12 18H36V24H12Z', `v:${put(FLAME, 24, 11, 0.95)}`, `l:${put(TONGUE, 24, 13, 0.6)}`, 'g:M8 42H40V47H8Z', `e:${disc(24, 33, 3.4)}`],
  foes: [`b:${put(SKULL, 24, 23, 1.95)}`, `d:${put(EYES, 24, 23, 1.95)}`, `e:${disc(16, 22, 1.8)}${disc(32, 22, 1.8)}`],
  time: [`i:${ring(24, 26, 20, 15.5)}`, `d:${disc(24, 26, 15.5)}`, 'g:M20 0H28V6H20ZM38 6L43 10 40 14 35 10Z', 's:M22.500 14H25.500V26L34 31 32.500 34 22.500 28Z', `l:${disc(24, 26, 2.4)}`],
  heat: ['i:M4 46L13 27H35L44 46Z', 'd:M12 43L17 31H31L36 43Z', `e:${put(FLAME, 24, 18, 1.45)}`, `l:${put(TONGUE, 24, 23, 0.85)}`],
  land: ['i:M2 42L15 16 23 30 31 9 46 42Z', 's:M15 16L19 23 14 27 11 24ZM31 9L36 20 30 25 26 22Z', `e:${disc(12, 9, 5)}`, 'd:M2 42H46V46H2Z'],
  closed: ['i:M8 22H40V46H8Z', 's:M8 22H40V26H8Z', 'i~4.6:M14 22V13C14 0 34 0 34 13V22', `g:${disc(24, 32, 4)}`, 'g:M22.500 33H25.500V41H22.500Z'],
  none: ['i:M9 3L24 18 39 3 45 9 30 24 45 39 39 45 24 30 9 45 3 39 18 24 3 9Z', 's:M9 3L24 18 21 21 6 6ZM39 3L42 6 33 15 30 12Z'],
  ash: ['b:M2 43C7 32 15 35 20 27C24 21 29 26 32 30C36 35 42 34 46 43Z', 'i:M8 43C13 37 19 39 24 34C29 38 36 38 41 43Z', `e:${disc(21, 38, 1.8)}${disc(30, 40, 1.8)}${star(24, 13, 7, 2, 4)}${star(36, 20, 4, 1.2, 4)}${star(11, 21, 3.4, 1, 4)}`],
  spikes: ['s:M9 38L13 8 17 38ZM20 38L24 2 28 38ZM31 38L35 8 39 38Z', 'l:M13 8L14 38H9ZM24 2L25 38H20ZM35 8L36 38H31Z', 'i:M3 37H45V45H3Z', `d:${disc(13, 41, 1.6)}${disc(24, 41, 1.6)}${disc(35, 41, 1.6)}`],
  steam: ['c~4:M13 32C7 25 19 20 13 11M24 32C18 23 30 17 24 5M35 32C29 25 41 20 35 11', 'i:M3 35H45V45H3Z', 'd:M8 38H12V42H8ZM16 38H20V42H16ZM24 38H28V42H24ZM32 38H36V42H32Z'],
  ice: ['c:M4 40L13 12 20 26 27 4 36 27 41 17 45 40Z', 'l:M13 12L14 40H4ZM27 4L26 40 20 26Z', 'i:M2 39H46V45H2Z'],
  oil: ['d:M2 38C6 30 14 33 20 30C30 26 44 31 46 38C46 46 4 47 2 38Z', 'v~1.8:M8 38C14 34 22 38 28 35C34 33 39 35 41 38', `i:${put(DROP, 24, 15, 1.2)}`, `l:${put('M-4 4C-4 1 -2 -2 -1 -4L-1 0C-2 2 -2 4 -1.500 6Z', 24, 15, 1.2)}`],
  fire: [`e:${put(FLAME, 24, 23, 1.95)}`, `l:${put(TONGUE, 24, 32, 1.15)}`],
  low: ['i:M12 26L22 20 34 23 37 33 28 41 15 38Z', 's:M12 26L22 20 34 23 26 28Z', 'v~3:M12 14L24 4 36 14M16 19L24 12 32 19'],
};

export const SIGN_ART = {
  ...Object.fromEntries(Object.entries(SEAL_ART).map(([k, a]) => [`seal:${k}`, a])),
  ...Object.fromEntries(Object.entries(MODULE_ART).map(([k, a]) => [`module:${k}`, a])),
  ...Object.fromEntries(Object.entries(PASSIVE_ART).map(([k, a]) => [`passive:${k}`, a])),
  ...Object.fromEntries(Object.entries(FIXTURE_ART).map(([k, a]) => [`fixture:${k}`, a])),
  ...Object.fromEntries(Object.entries(WAY_ART).map(([k, a]) => [`way:${k}`, a])),
  ...Object.fromEntries(Object.entries(MARK_ART).map(([k, a]) => [`mark:${k}`, a])),
} as Record<string, Art>;
