import type { ChaosCard, DriftEvent } from '../realm/types';
import type { WeatherId } from '../world/weather';

type Pair = readonly [name: string, text: string];
/** The weather, the Deck of Chaos and what happens on the road. `{0}` is a number out of the rules, see ./world.ts. */
export interface World {
  weathers: Record<WeatherId, Pair>;
  /** The same names as on the cards of ANUN. */
  cards: Record<ChaosCard, Pair>;
  events: Record<DriftEvent, { name: string; begins: string; won: string; lost: string }>;
  /** While somebody stands at the beacon. */
  holds: string;
  /** Over a card that is still face down. */
  next: string;
  altar: {
    weather: string;
    free: Pair;
    deck: Pair;
    sparks: (n: number) => string;
    lay: (n: number) => string;
    take: string;
    /** When there are too few. */
    poor: string;
  };
}

export const worldUk: World = {
  weathers: {
    clear: ['Ясний вечір', 'З неба нічого не падає.'],
    storm: ['Гроза', 'Дощ мочить усіх, хто просто неба. По мокрих блискавка б’є на {0}% сильніше, мороз на {1}%, а вогонь під дощем слабший на {2}%. Блискавки влучають і в мерців, і в героїв. Перед ударом на землі світиться знак.'],
    ash: ['Попіл', 'Рідкісні речі трапляються на {3}% частіше. Тінь і порожнеча б’ють на {4}% сильніше. Мерці помічають тебе лише зблизька.'],
  },
  cards: {
    plus: ['+2', 'Приходить ватажок, а за ним ще один. Рідкісні речі трапляються частіше.'],
    reverse: ['Реверс', 'Ти майже нічого не важиш. Стрибай вище, падай повільніше.'],
    skip: ['Пропуск', 'Усі вміння готові просто зараз і відновлюються вдвічі швидше.'],
    wild: ['Дика', 'Довкола падають вогонь, лід, вода й блискавки. Сходь зі знаків на землі.'],
  },
  events: {
    runner: { name: 'Злодій із мішком', begins: 'Неподалік привид із мішком золота. Влучай у нього, доки не втік', won: 'Злодія спіймано. Мішок твій', lost: 'Злодій утік' },
    beacon: { name: 'Грозовий маяк', begins: 'Угорі стоїть згаслий маяк. Піднімися до нього й протримайся поруч', won: 'Маяк горить. Небо яснішає', lost: 'Маяк згас' },
  },
  holds: 'Стій біля маяка',
  next: 'Наступна карта',
  altar: {
    weather: 'Погода',
    free: ['Як випаде', 'У кожної землі своя погода.'],
    deck: ['Колода хаосу', 'Що {5} секунд перевертається карта й діє {6} секунд.'],
    sparks: (n) => `Іскри столу: ${n}`,
    lay: (n) => `Поклади іскри: ${n}`,
    take: 'Забери іскри',
    poor: 'Іскри столу дають за матчі в інших іграх ANUN.io, найбільше за ANUN.',
  },
};
