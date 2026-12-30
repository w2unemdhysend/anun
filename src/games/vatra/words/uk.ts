import type { Trouble } from '../net/session';
import type { ClassId, FoeId, GiftId } from '../types';

/** `{0}` and so on in the texts of the gifts are the numbers from ../ui/numbers.ts. */
export interface Words {
  title: string;
  /** Between whole numbers and tenths. */
  point: string;
  loading: string;
  broken: string;
  menu: { solo: string; friends: string; hero: string; how: string; settings: string; eject: string; back: string };
  classes: Record<ClassId, { name: string; weapon: string; skill: string; does: string }>;
  bars: { hp: string; speed: string; reach: string };
  how: { lines: readonly [string, string, string]; keys: readonly (readonly [key: string, what: string])[]; touch: readonly (readonly [key: string, what: string])[] };
  settings: { music: string; sfx: string; shake: string; comfort: string; language: string };
  room: {
    name: string;
    open: string;
    opening: string;
    code: string;
    join: string;
    joining: string;
    copy: string;
    copied: string;
    free: string;
    ready: string;
    unready: string;
    waiting: string;
    start: string;
    host: string;
    way: { direct: string; relayed: string; lost: string };
    leave: string;
  };
  hud: { level: (n: number) => string; solo: string; coop: string; skill: string; skillKey: string; pause: string; fire: string };
  foes: Record<FoeId, string>;
  notes: { down: (name: string) => string; dawn: string; away: string };
  choice: { level: (n: number) => string; brazier: string; fresh: string; pips: (level: number, max: number) => string; waiting: (names: string) => string; left: (s: number) => string };
  pause: { title: string; on: string; go: string; running: string; end: string; sure: string };
  end: { won: string; lost: string; time: string; level: string; kills: string; damage: string; record: string; again: string; menu: string; wait: string };
  trouble: Record<Trouble, string>;
  gifts: Record<GiftId, readonly [name: string, text: string]>;
}

export const uk: Words = {
  title: 'ВАТРА',
  point: ',',
  loading: 'Завантаження',
  broken: 'Не вдалося завантажити гру.',
  menu: { solo: 'Наодинці', friends: 'З друзями', hero: 'Герой', how: 'Як грати', settings: 'Налаштування', eject: 'До святилища', back: 'Назад' },
  classes: {
    warrior: { name: 'Воїн', weapon: 'Молот б’є широкою дугою, кожен третій удар іде в землю.', skill: 'Удар у землю', does: 'Відкидає і приголомшує всіх у радіусі 5 метрів.' },
    warlock: { name: 'Чаклун', weapon: 'Вогняні кулі кружляють довкола, вогняні стріли летять у найближчих мерців.', skill: 'Вогняне коло', does: 'Вогонь розходиться на 7 метрів і горить 3 секунди.' },
    ranger: { name: 'Слідопит', weapon: 'Стріли летять віялом і пробивають кількох мерців.', skill: 'Злива стріл', does: '24 стріли навсібіч.' },
    cleric: { name: 'Клірик', weapon: 'Аура палить мерців і лікує друзів.', skill: 'Благословення', does: 'Лікує друзів у радіусі 8 метрів, дає їм щит і піднімає полеглих.' },
  },
  bars: { hp: 'Здоров’я', speed: 'Швидкість', reach: 'Дальність' },
  how: {
    lines: [
      'Зброя б’є сама. Ходи, цілься і вчасно вживай уміння.',
      'Душі дають рівень і живлять ватру. У темряві вони дорожчі, але мерці там сильніші.',
      'О 20:00 прийде Морок. Доки жаровні в кутах не горять, поранити його важко.',
    ],
    keys: [
      ['WASD', 'ходити'],
      ['Миша', 'цілитися'],
      ['Пробіл', 'уміння'],
      ['Esc', 'пауза'],
    ],
    touch: [
      ['Лівий палець', 'ходити'],
      ['Правий палець', 'цілитися'],
    ],
  },
  settings: { music: 'Музика', sfx: 'Звукові ефекти', shake: 'Трясіння екрана', comfort: 'Комфорт для очей', language: 'Мова' },
  room: {
    name: 'Твоє ім’я',
    open: 'Відкрити кімнату',
    opening: 'Відкриваємо кімнату',
    code: 'Код кімнати',
    join: 'Увійти',
    joining: 'Заходимо в кімнату',
    copy: 'Копіювати запрошення',
    copied: 'Скопійовано',
    free: 'Вільно',
    ready: 'Готово',
    unready: 'Ще не готово',
    waiting: 'Не всі готові',
    start: 'Почати',
    host: 'Власник кімнати',
    way: { direct: 'Пряме з’єднання', relayed: 'З’єднання через посередника', lost: 'Немає зв’язку' },
    leave: 'Вийти з кімнати',
  },
  hud: { level: (n) => `РІВ. ${n}`, solo: 'СОЛО', coop: 'КООП P2P', skill: 'Уміння', skillKey: 'Пробіл', pause: 'Пауза', fire: 'Ватра' },
  foes: { bones: 'Кістяк', crawler: 'Повзун', archer: 'Лучник', mara: 'Мара', knight: 'Лицар', morok: 'Морок' },
  notes: { down: (name) => `${name} на землі`, dawn: 'Морок прийшов', away: 'Зв’язок обірвався. Повертаємося до кімнати' },
  choice: { level: (n) => `Рівень ${n}`, brazier: 'Жаровня горить', fresh: 'Новий', pips: (level, max) => `рівень ${level} з ${max}`, waiting: (names) => `Ще обирають: ${names}`, left: (s) => `${s} с` },
  pause: { title: 'Пауза', on: 'Продовжити', go: 'Закрити', running: 'Ніч триває. Спинити її може власник кімнати.', end: 'Завершити ніч', sure: 'Точно завершити?' },
  end: { won: 'Світанок', lost: 'Ватра згасла', time: 'Час', level: 'Рівень', kills: 'Мерців', damage: 'Шкода', record: 'Найкраща ніч', again: 'Ще раз', menu: 'До меню', wait: 'Наступну ніч почне власник кімнати.' },
  trouble: {
    notFound: 'Кімнати з таким кодом немає. Перевір код або попроси нове запрошення.',
    network: 'Не вдалося з’єднатися. Перевір інтернет і спробуй ще раз.',
    full: 'У кімнаті вже четверо.',
    hostLeft: 'Власник закрив кімнату.',
    running: 'Там уже триває ніч. Спробуй після неї.',
    unsupported: 'Цей браузер не вміє з’єднуватися з іншими. Наодинці грати можна.',
    version: 'У вас різні версії гри. Оновіть сторінку обоє.',
  },
  gifts: {
    might: ['Сила', 'Шкода {0}'],
    haste: ['Шал', 'Швидкість атаки {0}'],
    swift: ['Прудкість', 'Швидкість ходьби {0}'],
    crit: ['Влучність', 'Шанс на критичний удар {0}'],
    cruelty: ['Жорстокість', 'Критичний удар {0}, шанс на нього {1}'],
    vigor: ['Снага', 'Здоров’я {0}'],
    mend: ['Загоєння', 'Лікує на {0} за секунду'],
    reach: ['Розмах', 'Розмір атак і вмінь {0}'],
    pull: ['Поклик', 'Притягує душі в радіусі {0} м'],
    guard: ['Броня', 'Отримана шкода {0}'],
    wisdom: ['Мудрість', 'Досвід із душ {0}'],
    breath: ['Подих', 'Відновлення вміння {0}'],
    lantern: ['Ліхтар', 'Твоє світло {0}, час горіння ватри {1}'],
    sparks: ['Іскри', 'Іскор: {0}. Кожна б’є на {1}'],
    bell: ['Дзвін', 'Раз на {0} с відкидає мерців у радіусі {1} м, шкода {2}'],
    wisps: ['Вогники', 'Вогників довкола: {0}. Кожен б’є на {1}'],
    trail: ['Вогняний слід', 'Земля за тобою палить на {0} за секунду'],
    rime: ['Паморозь', 'Сповільнює мерців у радіусі {0} м на {1}'],
    sweep: ['Широкий замах', 'Дуга молота {0}, шкода {1}'],
    quake: ['Землетрус', 'Третій удар: шкода {0}, приголомшує на {1} с'],
    molten: ['Розпечений молот', 'Підпалює на {1} с, {0} шкоди за секунду'],
    bulwark: ['Мур', 'Отримана шкода {0}. Раз на {1} с відкидає натовп'],
    orbs: ['Вогняні кулі', 'Куль довкола: {0}, їхня шкода {1}'],
    bolts: ['Вогняні стріли', 'Стріл за раз: {0}'],
    blast: ['Вибух', 'Розмір вибуху {0}, шкода {1}'],
    pyre: ['Вогнище', 'Підпалені мерці, гинучи, вибухають: {0} шкоди'],
    volley: ['Залп', 'Стріл за раз: {0}'],
    pierce: ['Пробивання', 'Стріла вражає мерців: {0}, шкода {1}'],
    barbs: ['Зазублені стріли', 'Стріли сповільнюють на {0}, шкода {1}'],
    hawk: ['Яструбине око', 'Що далі ціль, то більша шкода: до {0}'],
    halo: ['Сяйво', 'Розмір аури {0}, шкода {1}'],
    smite: ['Кара', 'Світло б’є найміцнішого мерця в аурі на {0}'],
    mercy: ['Милосердя', 'Аура лікує на {0} за секунду, благословення на {1}'],
    vow: ['Обітниця', 'Піднімаєш друзів швидше: {0}. Щит в аурі: {1}'],
  },
};
