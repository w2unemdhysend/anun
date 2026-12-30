import type { Goal, Sign } from '../modes/course';
import type { HazardId } from '../modes/hazards';
import type { ModuleId, WayKind } from '../modes/modules';
import type { SealId } from '../modes/seals';

type Pair = readonly [name: string, text: string];
/** The words of the modules, the seals and the ways out. `{0}` is a number out of the rules. */
export interface Modes {
  modules: Record<ModuleId, Pair>;
  /** What to do right now. */
  goals: Record<Goal, string>;
  /** One line when something begins. `{0}` is its number: of the wave, of the portals. */
  signs: Record<Sign, string>;
  hazards: Record<HazardId, Pair>;
  ways: Record<WayKind, Pair>;
  seals: Record<SealId, Pair>;
  sealed: string;
  /** Beside numbers that change. */
  wave: (n: number) => string;
  charge: string;
  segment: (n: number) => string;
  gate: (n: number) => string;
  next: string;
  left: string;
  inside: (n: number, of: number) => string;
  call: string;
  begin: string;
  /** The page at the end. */
  sum: { home: string; lost: string; left: string; half: string; loop: (n: number) => string; segments: (n: number) => string; lands: (n: number, of: number) => string; wave: (n: number) => string; masters: (n: number) => string };
}

/** 1 хвиля, 2 хвилі, 5 хвиль. */
const many = (n: number, one: string, few: string, lots: string): string => {
  const [a, b] = [n % 10, n % 100];
  return `${n} ${a === 1 && b !== 11 ? one : a > 1 && a < 5 && (b < 12 || b > 14) ? few : lots}`;
};

export const modesUk: Modes = {
  modules: {
    expedition: ['Похід', 'Знайди володаря цієї землі. Коли він упаде, відкриються два портали: додому або далі, де важче й багатше.'],
    drift: ['Дорога без кінця', 'Землі йдуть одна за одною. Кожну третю стереже володар, а за ним стоїть маяк, від якого можна піти додому.'],
    arena: ['Арена порталів', 'Увімкни пристрій посередині й стій у його колі, доки набереться заряд. На половині прийде володар.'],
    gauntlet: ['Облога', 'Хвиля за хвилею в одному місці. Кожні п’ять хвиль змінюється пастка під ногами й запалюється маяк додому.'],
    masters: ['Володарі', 'Володар за володарем, кожен у своїй землі. Перед кожним є тиха кімната, де можна щось купити.'],
    night: ['Довга ніч', 'Перша гра, вигляд згори. Протримайся до ранку.'],
  },
  goals: {
    seek: 'Знайди володаря',
    reach: 'Дійди до кінця цієї землі',
    master: 'Здолай володаря',
    call: 'Увімкни пристрій посередині',
    hold: 'Стій у колі',
    wave: 'Протримайся',
    pause: 'Перепочинок',
    cross: 'Зайдіть у тунель усі разом',
    leave: 'Портали відкриті',
  },
  signs: {
    called: 'Пристрій працює. Мерці йдуть на світло',
    half: 'Заряд наполовину. Володар уже тут',
    charged: 'Заряд повний',
    wave: 'Хвиля {0}',
    cleared: 'Хвилю відбито',
    hazard: 'Земля під ногами змінилася',
    master: 'Володар уже тут',
    beacon: 'Маяк горить. Від нього можна піти додому',
    ways: 'Портали відкриті',
    cross: 'Каміння засипало вхід',
    land: 'Попереду інша земля',
    evolved: 'Мерці стали сильніші',
    dark: 'Світло згасає',
  },
  hazards: {
    spikes: ['Шипи', 'Вилазять із підлоги. Бочки й мерців ранять теж.'],
    steam: ['Пара', 'Б’є з решіток і підкидає вгору.'],
    ice: ['Крига', 'На ній ковзають усі.'],
    oil: ['Олія', 'Спалахує від першої іскри.'],
    fire: ['Вогонь', 'Спалахує поруч із тобою. Знак на землі показує, де саме.'],
    low: ['Мала вага', 'Стрибки вищі, удари відкидають далі.'],
  },
  ways: {
    home: ['Золотий портал', 'Додому з усією здобиччю'],
    on: ['Синій портал', 'Далі'],
    loop: ['Багряний портал', 'В іншу землю з усім, що є. Там важче й багатше'],
    beacon: ['Маяк', 'Додому з усією здобиччю'],
  },
  seals: {
    chaos: ['Хаос', 'Удари й вибухи ранять і друзів. Вогонь пече того, хто його підпалив.'],
    glass: ['Скло', 'Удари сильніші в {0} разів. Здоров’я лишається {1}%.'],
    command: ['Вибір', 'Зі скрині береш річ, яку хочеш.'],
    swarms: ['Зграї', 'Мерців удвічі більше, здоров’я в кожного вдвічі менше.'],
    evolution: ['Спадок', 'Кожні {0} хвилини мерці знаходять річ, яка робить їх сильнішими.'],
  },
  sealed: 'Печатки',
  wave: (n) => `Хвиля ${n}`,
  charge: 'Заряд',
  segment: (n) => `Земля ${n}`,
  gate: (n) => (n ? `До володаря ${many(n, 'земля', 'землі', 'земель')}` : 'Тут чекає володар'),
  next: 'Далі буде',
  left: 'Лишилося мерців',
  inside: (n, of) => `У колі ${n} з ${of}`,
  call: 'Увімкнути',
  begin: 'Почати хвилю',
  sum: {
    home: 'Усе знайдене вдома',
    lost: 'Усі полягли',
    left: 'Забіг покинуто',
    half: 'Половина попелу й кращі камені лишилися там.',
    loop: (n) => `Багряних порталів пройдено: ${n}`,
    segments: (n) => `Пройдено ${many(n, 'землю', 'землі', 'земель')}`,
    lands: (n, of) => `Побачено земель: ${n} з ${of}`,
    wave: (n) => `Відбито ${many(n, 'хвилю', 'хвилі', 'хвиль')}`,
    masters: (n) => `Здолано ${many(n, 'володаря', 'володарів', 'володарів')}`,
  },
};
