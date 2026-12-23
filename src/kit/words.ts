import type { SceneId } from './scenes';

/** Captions of the kit. They stay out of the game's dictionary, which every player downloads. */
interface Words {
  title: string;
  lead: string;
  done: string;
  save: string;
  dark: string;
  light: string;
  colors: string;
  type: string;
  shape: string;
  icons: string;
  signal: string;
  controls: string;
  rules: string;
  cards: string;
  suits: string;
  art: string;
  screens: string;
  progress(done: number, all: number): string;
  scenes: Record<SceneId, string>;
}

const en: Words = {
  title: 'ANUN.io interface kit',
  lead: 'Every screen and component in both themes, as plain layers for Figma. Import this page once the counter is gone.',
  done: 'Everything is ready to import',
  save: 'Save as one HTML file',
  dark: 'Dark',
  light: 'Light',
  colors: 'Colours',
  type: 'Type',
  shape: 'Corners and edges',
  icons: 'Icons',
  signal: 'Connection states',
  controls: 'Buttons and controls',
  rules: 'House rules',
  cards: 'Cards',
  suits: 'Suit signs',
  art: 'Cartridges, avatars and frames',
  screens: 'Screens',
  progress: (done, all) => `Taking screens apart: ${done} of ${all}`,
  scenes: {
    hub: 'Hub, cartridge shelf',
    menu: 'ANUN main menu',
    online: 'Play with friends',
    lobby: 'Lobby and rule cards',
    game: 'Match with the 3D table',
    stickers: 'Match, sticker picker open',
    design: 'MyDesign',
    profile: 'Profile',
    medals: 'Profile, medals',
    settings: 'Settings',
    pack: 'Bluemoji pack',
    linking: 'Connecting',
    lost: 'Connection lost',
    'spy-menu': 'SpyGrid main menu',
    'spy-lobby': 'SpyGrid lobby',
    'spy-game': 'SpyGrid match',
  },
};

const uk: Words = {
  title: 'Інтерфейс ANUN.io',
  lead: 'Усі екрани й елементи в обох темах, розкладені на прості шари для Figma. Імпортуй сторінку, коли лічильник зникне.',
  done: 'Усе готове до імпорту',
  save: 'Зберегти одним HTML-файлом',
  dark: 'Темна',
  light: 'Світла',
  colors: 'Кольори',
  type: 'Шрифти',
  shape: 'Кути й ребра',
  icons: 'Іконки',
  signal: 'Стани з’єднання',
  controls: 'Кнопки й перемикачі',
  rules: 'Домашні правила',
  cards: 'Карти',
  suits: 'Знаки мастей',
  art: 'Картриджі, аватари й рамки',
  screens: 'Екрани',
  progress: (done, all) => `Розкладаю екрани: ${done} з ${all}`,
  scenes: {
    hub: 'Хаб, полиця картриджів',
    menu: 'Головне меню ANUN',
    online: 'Гра з друзями',
    lobby: 'Лобі й картки правил',
    game: 'Партія за 3D-столом',
    stickers: 'Партія, відкриті наліпки',
    design: 'MyDesign',
    profile: 'Профіль',
    medals: 'Профіль, медалі',
    settings: 'Налаштування',
    pack: 'Набір Bluemoji',
    linking: 'З’єднання',
    lost: 'Зв’язок утрачено',
    'spy-menu': 'Головне меню SpyGrid',
    'spy-lobby': 'Лобі SpyGrid',
    'spy-game': 'Партія SpyGrid',
  },
};

export const WORDS = { en, uk };
