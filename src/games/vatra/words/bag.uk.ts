import type { Ail } from '../combat/ails';
import type { PageId } from '../ui/inventory/desk';
import { plural } from '../../../i18n/plural';

/** The words of the page of the bag and of the pages beside it. What a thing is called and gives is in ./gear.ts. */
export interface BagWords {
  bar: string;
  pages: Record<PageId, string>;
  tabs: Record<'gear' | 'run', string>;
  numbers: string;
  short: string;
  lot: string;
  bag: string;
  places: string;
  hero: string;
  turn: string;
  level: (n: number) => string;
  weight: { title: string; speed: (n: number) => string; dash: (m: string) => string; kicks: (n: number) => string; reach: (m: string) => string; firm: string };
  resist: (name: string) => string;
  better: string;
  worse: string;
  free: string;
  now: string;
  tucked: string;
  fresh: string;
  ash: string;
  shards: string;
  break: string;
  asks: { one: (name: string, ash: number) => string; all: (n: number, ash: number) => string; rest: string; stones: string; set: string; yes: string; no: string };
  said: Record<'full' | 'kept' | 'worn' | 'hole' | 'poor' | 'none' | 'ember', string>;
  held: (ember: string) => string;
  let: string;
  more: string;
  mark: string;
  shut: string;
  runs: string;
  mates: string;
  own: string;
  bare: string;
  skills: {
    title: string; gift: string; dmg: string; each: string; cool: string; reach: string; wide: string; ail: string; costs: string; shield: string; count: string; push: string;
    second: (s: string) => string; part: (n: number) => string; pushes: Record<'weak' | 'firm' | 'hard', string>; ails: Record<Ail, string>;
    primes: string; sets: string; changed: (path: string) => string; weave: string; weaves: string;
  };
  brews: Record<'fire' | 'water' | 'frost' | 'storm' | 'force' | 'oil' | 'steam' | 'blast' | 'ice' | 'cascade', string>;
  ways: { title: string; text: string; open: string; when: (n: number) => string; choose: string; now: string };
  stones: { title: string; text: string; none: string; here: string };
  home: { title: string; text: string; go: string; keep: string; guest: string; sure: string; yes: string; book: string };
}

export const bagUk: BagWords = {
  bar: 'Сторінки',
  pages: { bag: 'Речі', skills: 'Уміння', ways: 'Два шляхи', stones: 'Шляхові камені', home: 'Святилище' },
  tabs: { gear: 'Спорядження', run: 'Реліквії й картки' },
  numbers: 'Твій герой у числах',
  short: 'Числа',
  lot: 'Реліквії',
  bag: 'Торба',
  places: 'Що на тобі',
  hero: 'Твій герой. Потягни, щоби повернути',
  turn: 'Повернути',
  level: (n) => `Рівень ${n}`,
  weight: { title: 'Вага', speed: (n) => `Швидкість ${n > 0 ? '+' : ''}${n}%`, dash: (m) => `Ривок ${m} м`, kicks: (n) => `Відштовхувань від стін: ${n}`, reach: (m) => `Хапаєшся за край до ${m} м`, firm: 'Легкі удари тебе не збивають' },
  resist: (name) => `Опір: ${name.toLowerCase()}`,
  better: 'Краще',
  worse: 'Гірше',
  free: 'Тут порожньо',
  now: 'Зараз на тобі',
  tucked: 'Прибрано: зброї потрібні обидві руки',
  fresh: 'Нова річ',
  ash: 'Попіл',
  shards: 'Уламки',
  break: 'Розібрати',
  asks: {
    one: (name, ash) => `Розібрати «${name}» на ${ash} попелу?`,
    all: (n, ash) => `Буде ${ash} попелу за ${n} ${plural(n, 'річ', 'речі', 'речей')}.`,
    rest: 'Те, що на тобі, і те, що позначено, залишиться.',
    stones: 'Камені жару з неї повернуться до тебе цілими.',
    set: 'Усі гнізда зайняті. Який камінь розбити?',
    yes: 'Розібрати',
    no: 'Ні',
  },
  said: {
    full: 'Торба повна',
    kept: 'На цій речі позначка, її не розібрати',
    worn: 'Спершу зніми її',
    hole: 'У цій речі немає гнізд',
    poor: 'Замало попелу',
    none: 'Таких речей у торбі немає',
    ember: 'Такого каменя в тебе немає',
  },
  held: (ember) => `${ember}: обери річ для вставки`,
  let: 'Покласти назад',
  more: 'Більше',
  mark: 'Берегти',
  shut: 'Закрити',
  runs: 'Поки дивишся, бій триває',
  mates: 'Що на інших',
  own: 'Назад до своїх речей',
  bare: 'Спорядження лишається від ворогів і лежить у скринях',
  skills: {
    title: 'Уміння',
    gift: 'Дар класу',
    dmg: 'Шкода',
    each: 'за секунду',
    cool: 'Знову готове за',
    reach: 'Відстань',
    wide: 'Довкола місця',
    ail: 'Лишає',
    costs: 'Коштує',
    shield: 'Щит',
    count: 'Пострілів',
    push: 'Поштовх',
    second: (s) => `${s} с`,
    part: (n) => `${n}% здоров’я`,
    pushes: { weak: 'слабкий', firm: 'сильний', hard: 'дуже сильний' },
    ails: { oiled: 'олію', chilled: 'холод', marked: 'мітку', bleeding: 'кровотечу', wet: 'воду' },
    primes: 'Лишає на ворогах заряд. Те, що його підриває, б’є значно сильніше',
    sets: 'Підриває заряди на ворогах',
    changed: (path) => `Інакше, бо твій шлях: ${path}`,
    weave: 'Що можна вплести',
    weaves: 'У наступні чари йдуть три стихії. Ці набори варто знати',
  },
  brews: {
    fire: 'Вороги горять чотири секунди',
    water: 'Вороги мокріють, і блискавка далі перескакує по них',
    frost: 'Сповільнює ворогів і лишає лід',
    storm: 'Перескакує на сусідніх ворогів і оглушує',
    force: 'Далеко відкидає ворогів',
    oil: 'Олія. Сповільнює, а від вогню спалахує',
    steam: 'Гаряча пара довкола',
    blast: 'Окремий вибух',
    ice: 'Велика пляма льоду',
    cascade: 'Мокрі вороги передають блискавку далі',
  },
  ways: {
    title: 'Два шляхи',
    text: 'Кожен клас має два шляхи. Один обираєш посеред забігу, і він із тобою до кінця.',
    open: 'Тут можна спробувати обидва по черзі.',
    when: (n) => `Камінь двох шляхів з’являється на рівні ${n} або щойно впаде перший вартовий землі.`,
    choose: 'Обрати',
    now: 'Твій шлях',
  },
  stones: { title: 'Шляхові камені', text: 'Камінь кладуть у вівтар святилища, і він відкриває портали до своєї землі. У дорозі на камені можна лише подивитися.', none: 'Каменів у тебе немає.', here: 'Ти тут' },
  home: { title: 'Святилище', text: 'Там твій вівтар, кузня реліквій і книга з усім, що тобі вдалося.', go: 'До святилища', keep: 'Спорядження й камені жару залишаться з тобою. Попелу буде половина, шляхових каменів теж половина, слабших. Золотий портал веде додому з усім.', guest: 'Усіх додому веде власник кімнати.', sure: 'Піти з цього забігу?', yes: 'Так, додому', book: 'Кузня й кодекс' },
};
