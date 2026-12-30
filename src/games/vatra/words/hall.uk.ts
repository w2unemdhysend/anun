import type { PathId } from '../classes/paths';
import type { ItemId } from '../items/items';
import type { Affix } from '../enemies/champions';
import type { FoeKind } from '../realm/types';
import type { Knob, PresetId } from '../config/sandbox';
import type { Fate } from '../link/party';
import type { AffixId, ModuleId, Rarity } from '../maps/waystones';
import type { SealId } from '../modes/seals';
import type { ClassId } from '../player/classes';
import type { Element } from '../player/weave';
import type { BiomeId } from '../world/plan';
import { thingsUk } from './items.uk';
import { modesUk } from './modes.uk';

type Pair = readonly [name: string, text: string];
/** What can happen between elements and blows, and is called out over the fight. */
export type Call = 'burst' | 'broken' | 'slick' | 'cascade' | 'steam' | 'blaze' | 'cross';
/** The words of the 3D game: the sanctuary, the altar, the dungeons. The long night has its own in ./uk.ts. */
export interface Hall {
  title: string;
  loading: string;
  broken: string;
  menu: { solo: string; host: string; join: string; eject: string; back: string };
  /** What every button does, in the order: blow, heavy blow, special, gift. */
  classes: Record<ClassId, { name: string; skills: readonly [Pair, Pair, Pair, Pair] }>;
  paths: Record<PathId, Pair>;
  elements: Record<Element, string>;
  biomes: Record<BiomeId, string>;
  foes: Record<Exclude<FoeKind, 'dummy'>, string>;
  affixes: Record<Affix, string>;
  calls: Record<Call, string>;
  /** `{0}` is a number of percent out of the rules. */
  relics: Record<ItemId, Pair>;
  altar: {
    title: string;
    modules: Record<ModuleId, Pair>;
    seals: Record<SealId, Pair>;
    sealed: string;
    stones: string;
    tier: (n: number) => string;
    rarity: Record<Rarity, string>;
    /** `{0}` is a number of percent out of the rules. */
    affixes: Record<AffixId, string>;
    calm: string;
    gain: (n: number) => string;
    seed: string;
    ash: string;
    forge: string;
    carve: string;
    light: string;
    out: string;
    night: string;
    alone: string;
    guest: string;
    sandbox: string;
    presets: Record<PresetId, string>;
    knobs: Record<Knob, string>;
    glass: string;
  };
  hud: {
    solo: string;
    coop: string;
    opening: string;
    altar: string;
    be: (name: string) => string;
    lives: (n: number) => string;
    dps: string;
    catch: string;
    pause: string;
    use: string;
    heal: string;
    swift: string;
    jump: string;
    roll: string;
    sprint: string;
    camera: string;
    find: (master: string) => string;
    gift: string;
    auto: (on: boolean) => string;
    keeper: string;
    elite: string;
    stagger: string;
    curse: string;
    cursed: (s: number) => string;
    lifted: string;
    faded: string;
    way: string;
    risen: string;
    walks: (path: string) => string;
    primes: string;
    sets: string;
    back: string;
    going: (s: number) => string;
    level: (n: number) => string;
    down: string;
    away: string;
    weave: string;
    map: string;
  };
  pause: { title: string; on: string; friends: string; home: string; sure: string; leave: string; runs: string; keys: string; options: string };
  keys: readonly Pair[];
  thumbs: readonly Pair[];
  way: { title: string; text: string; take: string; now: string; later: string };
  settings: { music: string; sfx: string; shake: string; numbers: string; auto: string; comfort: string; language: string; moves: string; smooth: string; sway: string; bob: string; lag: string; steps: string; seen: string; reset: string };
  room: {
    name: string;
    code: string;
    join: string;
    joining: string;
    open: string;
    opening: string;
    copy: string;
    copied: string;
    free: string;
    host: string;
    way: { direct: string; relayed: string; lost: string };
    leave: string;
    close: string;
  };
  end: { won: (master: string) => string; lost: string; time: string; level: string; kills: string; damage: string; ash: string; stones: string; go: string; wait: string };
  trouble: Record<Exclude<Fate, 'night'>, string>;
}

export const uk: Hall = {
  title: 'ВАТРА',
  loading: 'Завантаження',
  broken: 'Не вдалося завантажити гру.',
  menu: { solo: 'Увійти до святилища', host: 'Відкрити для друзів', join: 'Увійти за кодом', eject: 'Вийняти картридж', back: 'Назад' },
  classes: {
    warrior: { name: 'Воїн', skills: [['Змах молотом', 'Б’є всіх перед тобою.'], ['Удар щитом', 'Далеко відкидає ворогів. Вони кровоточать.'], ['Розлам землі', 'Земля розходиться вперед і горить.'], ['Залізна шкіра', 'Шість секунд ти терпиш менше шкоди і б’єш сильніше. Росте від ударів, твоїх і чужих.']] },
    warlock: { name: 'Чаклун', skills: [['Вогняні черепи', 'Самі знаходять ворога.'], ['Смоляна калюжа', 'Вороги в ній сповільнюються і вкриваються олією.'], ['Вогонь душ', 'Б’є всіх довкола тебе.'], ['Повернення душ', 'Дванадцять черепів летять до ворогів. Росте від убитих.']] },
    ranger: { name: 'Слідопит', skills: [['Постріл', 'Стріла пробиває кількох ворогів.'], ['Морозний залп', 'Сім холодних стріл. Тебе відкидає назад.'], ['Наскрізний постріл', 'Проходить крізь усіх на одній лінії.'], ['Потрійні стріли', 'П’ять секунд із лука летить по три стріли. Росте від влучань, а чужий удар забирає частину.']] },
    cleric: { name: 'Клірик', skills: [['Ланцюг світла', 'Б’є ворога і перескакує на сусідніх.'], ['Ланцюги суду', 'Притягують ворогів і лишають на них мітку.'], ['Освячений стовп', 'Світло падає згори. Друзі поруч отримують щит.'], ['Свята земля', 'Лікує друзів, б’є ворогів і лишає коло світла. Росте сама.']] },
    gravimancer: { name: 'Гравімант', skills: [['Кам’яна куля', 'Важка, збиває ворогів з ніг.'], ['Кидок', 'Хапає ворога і жбурляє його куди цілишся.'], ['Колодязь тяжіння', 'Стягує ворогів докупи і мітить їх.'], ['Застигле поле', 'Ворожі снаряди в ньому майже спиняються.']] },
    reaper: { name: 'Кривавий жнець', skills: [['Змах косою', 'Швидкий і широкий.'], ['Ривок', 'Пролітаєш крізь ворогів, і вони кровоточать.'], ['Коло косою', 'Крутишся і б’єш усіх довкола.'], ['Плата кров’ю', 'Віддаєш трохи здоров’я і б’єш усіх довкола. Кожен зачеплений ворог повертає частину.']] },
    weaver: { name: 'Чароткач', skills: [['Промінь', 'Світить, доки тримаєш кнопку. Його стихія та, якої вплетено найбільше.'], ['Хвиля', 'Відкидає ворогів, а в повітрі ще й тебе. Бере вплетені стихії.'], ['Міна', 'Чекає на ворога. Бере вплетені стихії.'], ['Усе навсібіч', 'Вплетені стихії б’ють довкола тебе.']] },
    artificer: { name: 'Механік', skills: [['Латунна куля', 'Летить прямо і трохи штовхає тебе назад.'], ['Пружинна міна', 'Підкидає ворогів і обливає їх олією.'], ['Кінетична гармата', 'Б’є крізь усіх на одній лінії. Віддача кидає тебе назад.'], ['Вартовий', 'Ставить латунного стрільця, їх може бути три. Росте від убитих.']] },
  },
  paths: {
    titan: ['Титан', 'Удар об стіну болить ворогам удвічі більше, а від стіни йде хвиля.'],
    forgemaster: ['Коваль', 'Перекид лишає по собі вогонь. Довкола тебе літають три ковадла.'],
    infernalist: ['Пекельник', 'Дар вмикає вогняну подобу: ти б’єш сильніше і палиш усіх довкола, але згоряє й твоє здоров’я.'],
    plagueweaver: ['Сіяч мору', 'Олія, мітки, холод і кров з убитого ворога переходять на тих, хто поруч.'],
    deadeye: ['Гостроокий', 'Стріли відскакують від стін, дерев і скель.'],
    windrunner: ['Вітробіг', 'Можеш стрибнути ще раз у повітрі. Що швидше рухаєшся, то сильніше б’єш.'],
    inquisitor: ['Інквізитор', 'Замість ланцюга в тебе промінь світла. Він палить ворогів і лікує друзів.'],
    zealot: ['Ревнитель крові', 'Береш на себе частину шкоди друзів. Коли її назбирається досить, довкола тебе б’є хвиля.'],
    archon: ['Архонт', 'Поруч стоїть двійник і світить своїм променем. Де два промені схрещені, усе вибухає.'],
    cryoarchitect: ['Кригобуд', 'Міна з морозом стає крижаною стіною. Кинь у неї ворога або розбий її.'],
    swarm: ['Роєвод', 'На вартових діють усі твої реліквії.'],
    striker: ['Громобій', 'У повітрі кожен твій постріл критичний, а віддача несе тебе далі.'],
    singularity: ['Володар тяжіння', 'Колодязь збиває ворогів у грудку, а потім жбурляє її куди цілишся.'],
    chronoblade: ['Клинок часу', 'Снаряди зупиняються в полі та летять назад у ворогів.'],
    whirl: ['Багряний вихор', 'Коло косою триває довше і втягує ворогів. За нього платиш здоров’ям.'],
    collector: ['Збирач душ', 'З кожним убитим коса сягає далі й відкидає сильніше.'],
  },
  elements: { fire: 'Вогонь', water: 'Вода', frost: 'Мороз', storm: 'Блискавка', force: 'Сила' },
  biomes: {
    crypts: 'Забуті склепи', catacombs: 'Попелясті катакомби', nave: 'Багряна нава', foundry: 'Годинникова ливарня',
    pinewood: 'Старий бір', jungle: 'Дрімучі джунглі', ashwood: 'Шарлатовий ліс', fungal: 'Грибні глибини',
    citadel: 'Вибілена цитадель', canals: 'Затоплене місто', astral: 'Зоряні мости',
    coast: 'Берег чорного піску', dunes: 'Червоні дюни', glacier: 'Вічний льодовик',
  },
  foes: {
    bones: 'Кістяк', husk: 'Трухляк', crawler: 'Стрибун безодні', stalker: 'Болотяник', archer: 'Кістяний лучник', mara: 'Мара', sentinel: 'Кам’яний вартовий', knight: 'Чорний лицар',
    morok: 'Морок', warden: 'Доглядач кісток', colossus: 'Попелястий колос', grove: 'Пралісовий велет', herald: 'Провісник глибин', regent: 'Годинниковий намісник',
    hound: 'Жарогон', bat: 'Шкірокрил', spider: 'Блідий прядун', puff: 'Порхавник', wisp: 'Блудний вогник', lancer: 'Кістяний списник', drowned: 'Потопельник', censer: 'Кадильник',
    thorn: 'Терновик', glass: 'Скалковик', scarab: 'Панцерник', dancer: 'Серпокрут', ogre: 'Каменяр', stag: 'Рогатий ловчий', serpent: 'Полоз', ringer: 'Дзвонар',
  },
  affixes: { vampiric: 'П’є кров', molten: 'Лишає вогонь', arcane: 'Б’є сплесками', repulsor: 'Відбиває снаряди' },
  calls: { burst: 'Детонація', broken: 'Оглушено', slick: 'Крига', cascade: 'Струм у воді', steam: 'Пара', blaze: 'Пожежа', cross: 'Сингулярність' },
  relics: thingsUk.relics,
  altar: {
    title: 'Вівтар',
    modules: modesUk.modules,
    seals: modesUk.seals,
    sealed: modesUk.sealed,
    stones: 'Шляхові камені',
    tier: (n) => `Ярус ${n}`,
    rarity: { plain: 'Простий камінь', marked: 'Мічений камінь', rare: 'Рідкісний камінь' },
    affixes: {
      many: 'Мерців більше на {0}%',
      swift: 'Мерці швидші на {0}%',
      stout: 'Мерці міцніші на {0}%',
      fierce: 'Удари мерців сильніші на {0}%',
      masters: 'Більше ватажків',
      frozen: 'Крига на підлозі',
      thorned: 'Більше шипів у підлозі',
      oily: 'Більше бочок з олією',
      dark: 'Світла менше на {0}%',
      thirst: 'Фляги лікують слабше на {0}%',
    },
    calm: 'Без ускладнень',
    gain: (n) => `Здобичі більше на ${n}%`,
    seed: 'Зерно',
    ash: 'Попіл',
    forge: 'Перекувати',
    carve: 'Витесати камінь першого ярусу',
    light: 'Запалити портали',
    out: 'Загасити портали',
    night: 'Почати ніч',
    alone: 'Довга ніч має власні кімнати. Почни її наодинці, а друзів поклич звідти.',
    guest: 'Камінь обирає власник кімнати.',
    sandbox: 'Правила забігу',
    presets: { standard: 'Звичайні', chaos: 'Хаос стихій', loop: 'Гонитва', glass: 'Скляна гармата' },
    knobs: { gravity: 'Тяжіння', knock: 'Відкидання', pace: 'Темп гри', drops: 'Здобич' },
    glass: 'Твоя шкода більша у 2,5 раза, а здоров’я менше у 2,5 раза.',
  },
  hud: {
    solo: 'СОЛО',
    coop: 'КООП',
    opening: 'Відкриваємо кімнату',
    altar: 'Вівтар',
    be: (name) => `Обрати: ${name}`,
    lives: (n) => `Порталів лишилося: ${n}`,
    dps: 'шкоди за секунду',
    catch: 'Клацни, щоб повертати камеру мишею',
    pause: 'Пауза',
    use: 'Взаємодія',
    heal: 'Фляга здоров’я',
    swift: 'Фляга швидкості',
    jump: 'Стрибок',
    roll: 'Перекид',
    sprint: 'Біг',
    camera: 'Камера',
    find: (master) => `Знайди, де чекає ${master}`,
    gift: 'Дар класу',
    auto: (on) => (on ? 'Автоатаку ввімкнено' : 'Автоатаку вимкнено'),
    keeper: 'Страж шляху',
    elite: 'Ватажок',
    stagger: 'Оглушення',
    curse: 'Розбудити прокляття',
    cursed: (s) => `Протримайся ${s} с`,
    lifted: 'Прокляття знято, відкривай скриню',
    faded: 'Прокляття згасло',
    way: 'Обрати шлях',
    risen: 'З’явився камінь двох шляхів',
    walks: (path) => `Твій шлях: ${path}`,
    primes: 'Лишає заряд',
    sets: 'Підриває заряди',
    back: 'Портал додому відкрито',
    going: (s) => `Вирушаємо за ${s}`,
    level: (n) => `Рівень ${n}`,
    down: 'Тебе повалено',
    away: 'Зв’язок обірвався. Повертаємося до кімнати',
    weave: 'Вплетені стихії',
    map: 'Карта',
  },
  pause: { title: 'Пауза', on: 'Продовжити', friends: 'Друзі', home: 'До святилища', sure: 'Точно піти?', leave: 'До меню', runs: 'Гра з друзями не спиняється.', keys: 'Керування', options: 'Налаштування' },
  keys: [
    ['WASD', 'ходити'],
    ['Миша', 'цілитися'],
    ['Ліва кнопка', 'удар'],
    ['G', 'бити автоматично'],
    ['Права кнопка', 'важкий удар'],
    ['Q', 'особливе вміння'],
    ['Пробіл', 'перекид'],
    ['F', 'стрибок'],
    ['Shift', 'бігти'],
    ['C', 'дар класу'],
    ['1 чи R', 'фляга здоров’я'],
    ['2 чи T', 'фляга швидкості'],
    ['1 – 5', 'стихії, якщо ти Чароткач'],
    ['E', 'відкрити, купити, увімкнути'],
    ['B', 'реліквії й картки'],
    ['1 – 3', 'обрати картку'],
    ['V', 'камера згори чи з-за плеча'],
    ['X', 'інше плече'],
    ['Esc', 'пауза'],
  ],
  thumbs: [
    ['Лівий палець', 'ходити, а далі від центра бігти'],
    ['Правий палець', 'цілитися і бити, а з-за плеча повертати камеру'],
  ],
  way: { title: 'Два шляхи', text: 'Обери один. Він лишиться з тобою до кінця забігу.', take: 'Обрати', now: 'Обрано', later: 'Пізніше' },
  settings: { music: 'Музика', sfx: 'Звукові ефекти', shake: 'Трясіння камери', numbers: 'Числа шкоди', auto: 'Бити автоматично', comfort: 'Комфорт для очей', language: 'Мова', moves: 'Рухи й камера', smooth: 'Плавність рухів', sway: 'Розгойдування тіла', bob: 'Хитання камери', lag: 'Плавність камери', steps: 'Гучність кроків', seen: 'Видимість ворогів', reset: 'Як було' },
  room: {
    name: 'Твоє ім’я',
    code: 'Код кімнати',
    join: 'Увійти',
    joining: 'Заходимо до святилища',
    open: 'Відкрити для друзів',
    opening: 'Відкриваємо кімнату',
    copy: 'Копіювати запрошення',
    copied: 'Скопійовано',
    free: 'Вільно',
    host: 'Власник кімнати',
    way: { direct: 'Пряме з’єднання', relayed: 'З’єднання через посередника', lost: 'Немає зв’язку' },
    leave: 'Вийти з кімнати',
    close: 'Закрити',
  },
  end: { won: (master) => `${master} упав`, lost: 'Портали згасли', time: 'Час', level: 'Рівень', kills: 'Мерців', damage: 'Шкода', ash: 'Попіл', stones: 'Камені', go: 'До святилища', wait: 'Додому поведе власник кімнати.' },
  trouble: {
    notFound: 'Кімнати з таким кодом немає. Перевір код або попроси нове запрошення.',
    network: 'Не вдалося з’єднатися. Перевір інтернет і спробуй ще раз.',
    unsupported: 'Цей браузер не вміє з’єднуватися з іншими. Наодинці грати можна.',
    full: 'У святилищі вже четверо.',
    version: 'У вас різні версії гри. Оновіть сторінку обоє.',
    elsewhere: 'Ти вже в цій кімнаті з іншої вкладки.',
    hostLeft: 'Власник закрив кімнату.',
  },
};
