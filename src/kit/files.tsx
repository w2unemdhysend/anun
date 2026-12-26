import type { ComponentChildren } from 'preact';
import { DRAW2, FACE_WILD, REVERSE, SKIP } from '../games/anun/engine';
import { AnunArt } from '../games/anun/ui/Cartridge';
import { BluffingDiagram, DrawMatchDiagram, ForcePlayDiagram, FormatDiagram, JumpInDiagram, SevenZeroDiagram, StackingDiagram, TimerDiagram } from '../games/anun/ui/ruleArt';
import { MemesArt } from '../games/memes/ui/Cartridge';
import { WordsArt } from '../games/planned';
import { PACK_IDS, type Color } from '../games/spygrid/engine';
import { FriendsArt, SoloArt, SpyArt, SpyLogo } from '../games/spygrid/ui/Cartridge';
import { Emblem, TINTS } from '../games/spygrid/ui/emblems';
import { BlacksArt, CustomArt, ModeArt, PacksArt, SizeArt, TimerArt } from '../games/spygrid/ui/ruleArt';
import { EMBLEM_COUNT, PORTRAIT_COUNT } from '../profile/cosmetics';
import { drawCard, type CardArt } from '../scene/cardArt';
import { INK_WHITE, suitPath, type Ctx } from '../scene/cardInk';
import { BACKS, SKINS, SUITS } from '../scene/palette';
import { Emblem as Badge, Logo } from '../ui/art';
import { Icon, P } from '../ui/icons';
import { Portrait } from '../ui/portraits';
import { standalone } from './markup';
import { SvgPen } from './svgPen';
import { designTokens, figmaMode, readThemes, type Theme } from './tokens';

/** What the figma-export folder consists of. No DOM in here: scripts/figma-export.mjs runs it, the kit page shows it. */

export const SUIT_NAMES = ['red-triangle', 'blue-circle', 'green-square', 'yellow-star'];
const AGENT_NAMES = ['red-triangle', 'blue-ring', 'green-cross', 'neutral-bars', 'black-signal'];

/** Icon names of the page to names a person looks for. */
export const WIFI = { strong: 'wifi', weak: 'wifi-weak', poor: 'wifi-poor', connecting: 'wifi-wait', offline: 'wifi-off' } as const;

/** Every picture of every house rule, by the value it explains. */
export const RULES: Record<string, ComponentChildren> = {
  ...Object.fromEntries((['off', 'same', 'progressive'] as const).map((v) => [`anun-stacking-${v}`, <StackingDiagram v={v} />])),
  ...Object.fromEntries(
    Object.entries({ 'seven-zero': SevenZeroDiagram, 'jump-in': JumpInDiagram, 'draw-to-match': DrawMatchDiagram, 'force-play': ForcePlayDiagram, bluffing: BluffingDiagram }).flatMap(([name, Art]) =>
      [false, true].map((v) => [`anun-${name}-${v ? 'on' : 'off'}`, <Art v={v} />]),
    ),
  ),
  ...Object.fromEntries((['quick', 'blitz', 'classic'] as const).map((v) => [`anun-format-${v}`, <FormatDiagram v={v} />])),
  ...Object.fromEntries(([0, 10, 15, 20, 30] as const).map((v) => [`anun-timer-${v || 'off'}`, <TimerDiagram v={v} />])),
  ...Object.fromEntries(([4, 5, 6] as const).map((v) => [`spygrid-size-${v}`, <SizeArt size={v} />])),
  ...Object.fromEntries((['duel', 'trio', 'coop'] as const).map((v) => [`spygrid-mode-${v}`, <ModeArt mode={v} />])),
  ...Object.fromEntries([1, 2].map((v) => [`spygrid-black-signals-${v}`, <BlacksArt n={v} />])),
  ...Object.fromEntries([0, 60, 90, 120].map((v) => [`spygrid-timer-${v || 'off'}`, <TimerArt s={v} />])),
  ...Object.fromEntries(PACK_IDS.map((v) => [`spygrid-pack-${v}`, <PacksArt packs={[v]} />])),
  'spygrid-own-words': <CustomArt n={20} />,
};

/** Covers of the cartridges and the pictures on the menu cards. The two logos depend on the theme and are apart. */
export const ART: Record<string, ComponentChildren> = {
  'cartridge-anun': <AnunArt />,
  'cartridge-spygrid': <SpyArt />,
  'cartridge-voxrush': <WordsArt />,
  'cartridge-memeforge': <MemesArt />,
  'logo-spygrid': <SpyLogo />,
  'menu-spygrid-solo': <SoloArt />,
  'menu-spygrid-friends': <FriendsArt />,
};

/** Signs on the cards. A deck writes its numerals as text, so one seven stands for all of them. */
const FACES: Record<string, number> = { 'red-7': 7, 'blue-7': 13 + 7, 'green-7': 26 + 7, 'yellow-7': 39 + 7, 'red-skip': SKIP, 'yellow-reverse': 39 + REVERSE, 'blue-draw-2': 13 + DRAW2, wild: FACE_WILD, 'wild-draw-4': FACE_WILD + 1 };
export const CARDS: Record<string, CardArt> = {
  ...Object.fromEntries(SKINS.flatMap((skin) => Object.entries(FACES).map(([name, face]) => [`${skin}-${name}`, { face, skin, symbols: false }]))),
  ...Object.fromEntries(Object.entries(FACES).slice(0, 4).map(([name, face]) => [`prism-${name}-symbols`, { face, skin: 'prism', symbols: true } as const])),
  ...Object.fromEntries(BACKS.map((back) => [`back-${back}`, { back }])),
};
export function cardSvg(art: CardArt, prefix?: string): string {
  const pen = new SvgPen(200, 300, prefix);
  drawCard(pen as unknown as Ctx, art);
  return pen.svg();
}

/** The sign of a suit for players who cannot tell the colours apart, in its colour and as it is printed on a card. */
export function suitSvg(suit: number, printed: boolean): string {
  const pen = new SvgPen(24, 24);
  const c = pen as unknown as Ctx;
  suitPath(c, suit, 12, suit === 0 ? 13 : 12, 9.5);
  c.fillStyle = printed ? INK_WHITE : SUITS[suit]!.base;
  c.lineJoin = 'round';
  c.lineWidth = 2;
  c.strokeStyle = SUITS[suit]!.deep;
  if (printed) c.stroke();
  c.fill();
  return pen.svg();
}

const json = (v: unknown): string => `${JSON.stringify(v, null, 2)}\n`;

/** Path inside figma-export to contents. */
export function kitFiles(css: string): Record<string, string> {
  const themes = readThemes(css);
  const ink = themes.core.get('ink')!;
  const colors = (theme: Theme): Map<string, string> => new Map([...themes.core, ...themes[theme]]);
  const plain = (node: ComponentChildren): string => standalone(node, colors('light'), ink);
  const all = (folder: string, list: Record<string, ComponentChildren>): [string, string][] => Object.entries(list).map(([name, node]) => [`${folder}/${name}.svg`, plain(node)]);
  const both = (name: string, node: ComponentChildren): [string, string][] =>
    (['dark', 'light'] as const).map((theme) => [`${name}-${theme}.svg`, standalone(node, colors(theme), themes[theme].get('text-primary')!)]);
  return Object.fromEntries([
    ['design-tokens.json', json(designTokens(css))],
    ['variables/dark.json', json(figmaMode(css, 'dark'))],
    ['variables/light.json', json(figmaMode(css, 'light'))],
    ...all('icons/ui', Object.fromEntries(Object.keys(P).filter((n) => !n.startsWith('wifi')).map((name) => [name, <Icon name={name} size={24} />]))),
    ...Object.entries(WIFI).flatMap(([state, name]) => both(`icons/wifi/${state}`, <Icon name={name} size={24} />)),
    ...SUIT_NAMES.flatMap((name, suit) => [
      [`icons/suits/${name}.svg`, `${suitSvg(suit, false)}\n`],
      [`icons/suits/${name}-printed.svg`, `${suitSvg(suit, true)}\n`],
    ]),
    ...AGENT_NAMES.map((name, i) => [`icons/suits/spygrid-${name}.svg`, standalone(<Emblem color={i as Color} size={24} />, colors('light'), TINTS[i as Color].base)]),
    ...all('icons/rules', RULES),
    ...all('art', ART),
    ...both('art/logo-anun', <Logo />),
    ...all('art/avatars', Object.fromEntries([...Array(PORTRAIT_COUNT).keys()].map((n) => [`portrait-${n + 1}`, <Portrait n={n} />]))),
    ...all('art/avatars', Object.fromEntries([...Array(EMBLEM_COUNT).keys()].map((n) => [`emblem-${n + 1}`, <Badge n={n} />]))),
    ...Object.entries(CARDS).map(([name, art]) => [`cards/${name}.svg`, `${cardSvg(art)}\n`]),
  ] as [string, string][]);
}
