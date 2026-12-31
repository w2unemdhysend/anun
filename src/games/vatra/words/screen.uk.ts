import type { Grade } from '../items/items';
import type { ModuleId } from '../maps/waystones';
import type { Weight } from '../player/weight';

/** What stands on the screen in a run, on the altar, in the book and on the page at the end. */
export interface Screen {
  run: {
    /** The board in the sanctuary: what lies in the altar. */
    laid: string;
    lit: string;
    unlit: string;
    /** Beside the flame: how hard the dead are now. */
    heat: string;
    times: (n: string) => string;
    loop: (n: number) => string;
    step: (n: number) => string;
    of: (n: number, all: number) => string;
    starts: (s: number) => string;
    trap: string;
    fold: (n: number) => string;
    whole: string;
    lives: string;
  };
  /** Small signs that stand in the world. */
  marks: { device: string; way: string; waits: (n: number, all: number) => string; metres: (n: number) => string };
  /** In front of a chest or anything else that sells. */
  stand: { open: string; odds: (often: string, rare: string) => string; only: (grade: string) => string; shop: string; one: string; have: (n: number) => string; choice: string; free: string };
  /** In the middle of a fight, one word each: at somebody who is broken, at a chain, at the bag. */
  fight: { finish: string; duo: string; chain: string; lower: string; flow: string; life: string; better: string; bag: string; gauge: string; weight: Record<Weight, string>; metres: (n: number) => string; runner: string; beacon: string };
  choice: { move: string; take: string; once: string; thumbs: string; more: (n: number) => string; grade: Record<Grade, string>; safe: string };
  note: { found: string; by: (name: string) => string; foes: string; card: (name: string) => string };
  down: { title: string; raised: string; waits: string; alone: (s: number) => string; nobody: string; begs: string; press: string; helps: string; coming: string; back: string; stand: string };
  bag: { title: string; items: string; none: string; cards: string; noCards: string; shards: string; foes: string; seals: string; many: (n: number) => string };
  altar: { where: string; seals: string; noSeals: string; reads: string; stone: string; forge: string; friends: string; pocket: (n: number) => string; /** What a module is, in a few words. */ short: Record<ModuleId, string> };
  book: { title: string; near: string; later: string; opens: string; sure: string; over: string; keep: string; level: (n: number, top: number) => string; price: (n: number) => string; next: (n: string) => string; ash: (n: number) => string; file: (name: string) => string; tick: string; reached: string; tier: (n: number) => string; more: string; less: string };
  end: { found: (n: number) => string; carried: string; heroes: string; title: string; frame: string; back: string; more: (n: number) => string; none: string };
}

export const screenUk: Screen = {
  run: {
    laid: 'На вівтарі',
    lit: 'Портали горять',
    unlit: 'Портали не запалено',
    heat: 'Сила мерців',
    times: (n) => `×${n}`,
    loop: (n) => `Коло ${n}`,
    step: (n) => `Земля ${n}`,
    of: (n, all) => `${n} з ${all}`,
    starts: (s) => `Почнеться за ${s} с`,
    trap: 'Пастка',
    fold: (n) => `+${n}`,
    whole: 'Реліквії й картки',
    lives: 'Портали, які ще можуть повернути повалених',
  },
  marks: { device: 'Пристрій', way: 'Вихід', waits: (n, all) => `${n} з ${all}`, metres: (n) => `${n} м` },
  stand: {
    open: 'Відкрити',
    odds: (often, rare) => `Найчастіше: ${often}. Буває: ${rare}`,
    only: (grade) => `Ґатунок: ${grade}`,
    shop: 'Купиш одне, і решта прилавків зачиниться',
    one: 'Візьмеш одне, і решта зникне',
    have: (n) => `Уже маєш: ${n}`,
    choice: 'Печатка вибору: обереш реліквію зі списку',
    free: 'Безплатно',
  },
  fight: {
    finish: 'Добити',
    duo: 'Добити разом',
    chain: 'Вхопити ланцюг',
    lower: 'Спустити ланцюг',
    flow: 'Наступний удар буде критичним',
    life: 'Здоров’я',
    better: 'У торбі є щось краще за те, що на тобі',
    bag: 'Реліквії й картки',
    gauge: 'Дар класу',
    weight: { light: 'Л', medium: 'С', heavy: 'В' },
    metres: (n) => `${n} м`,
    runner: 'Привид зі здобиччю',
    beacon: 'Маяк',
  },
  choice: {
    move: 'Гортати',
    take: 'Взяти',
    once: 'Взяти одразу',
    thumbs: 'Торкнися картки',
    more: (n) => `Далі ще виборів: ${n}`,
    grade: { iron: 'Залізо', silver: 'Срібло', gold: 'Золото', ember: 'Жар' },
    safe: 'Поки обираєш, перші секунди тебе ніщо не ранить',
  },
  note: { found: 'Нова реліквія', by: (name) => `Знахідка: ${name}`, foes: 'Мерці знайшли', card: (name) => `${name} бере картку` },
  down: {
    title: 'Тебе повалено',
    raised: 'Тебе піднімають',
    waits: 'Друг може підняти тебе',
    alone: (s) => `За ${s} с тебе поверне портал`,
    nobody: 'Порталів не лишилося. Підняти може тільки друг',
    begs: 'Портал уже повертає тебе',
    press: 'Повернутися зараз',
    helps: 'Стань у коло й тримайся поруч',
    coming: 'Піднімають',
    back: 'Портал повертає тебе',
    stand: 'Допоможи підвестися',
  },
  bag: {
    title: 'Реліквії й картки',
    items: 'Реліквії загону',
    none: 'Реліквій ще немає. Вони лежать у скринях.',
    cards: 'Твої картки',
    noCards: 'Карток ще немає. Одну обираєш із кожним рівнем.',
    shards: 'Уламки',
    foes: 'Реліквії мерців',
    seals: 'Печатки',
    many: (n) => `Усього: ${n}`,
  },
  altar: {
    where: 'Куди йдемо',
    seals: 'Печатки',
    noSeals: 'Без печаток',
    reads: 'Наведи на печатку, щоб прочитати',
    stone: 'Шляховий камінь',
    forge: 'Кузня й кодекс',
    friends: 'Вівтар готує власник кімнати. Тут видно все, що він обирає.',
    pocket: (n) => `Каменів у торбі: ${n}`,
    short: { expedition: 'Одна земля, у кінці її володар', drift: 'Земля за землею, доки вистоїш', arena: 'Протримайся в колі пристрою', gauntlet: 'Хвилі мерців в одному місці', masters: 'Самі лише володарі', night: 'Перша гра, вигляд згори' },
  },
  book: {
    title: 'Кузня й кодекс',
    near: 'Кузня реліквій',
    later: 'Те, що викуєш під час забігу, подіє з наступного.',
    opens: 'Відкрити все й грати далі?',
    sure: 'Так, відкрити',
    over: 'Так, замінити моє',
    keep: 'Ні',
    level: (n, top) => `${n} з ${top}`,
    price: (n) => `Попіл: ${n}`,
    next: (text) => `Далі: ${text}`,
    ash: (n) => `Попелу: ${n}`,
    file: (name) => `Файл збережено: ${name}`,
    tick: 'Є',
    reached: 'Досягнуто',
    tier: (n) => `Ярус ${n}`,
    more: 'Докладніше',
    less: 'До всіх земель',
  },
  end: {
    found: (n) => `Знайдено вперше: ${n}`,
    carried: 'Реліквії забігу',
    heroes: 'Загін',
    title: 'Титул',
    frame: 'Рамка',
    back: 'Сорочка карт',
    more: (n) => `І ще: ${n}`,
    none: 'Реліквій не було',
  },
};
